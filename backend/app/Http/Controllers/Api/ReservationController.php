<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Reservation;
use App\Services\Finance\BreakdownPresenter;
use App\Services\Finance\Channel;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReservationController extends Controller
{
    /**
     * Valida los filtros y arma la consulta común a la lista y a la exportación.
     *
     * @return array{0: \Illuminate\Database\Eloquent\Builder<Reservation>, 1: string, 2: array<string, mixed>}
     */
    private function filtered(Request $request): array
    {
        $data = $request->validate([
            // Sin mes: el mes en curso. "all": todos los meses.
            'month' => ['nullable', 'regex:/^(\d{4}-(0[1-9]|1[0-2])|all)$/'],
            'channel' => ['nullable', Rule::enum(Channel::class)],
            'status' => ['nullable', 'in:counted,all'],
            'review' => ['nullable', 'boolean'],
            'q' => ['nullable', 'string', 'max:64'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $month = $data['month'] ?? now()->format('Y-m');

        $query = Reservation::query();

        if (($data['status'] ?? 'counted') === 'counted') {
            $query->counted();
        }
        if ($month !== 'all') {
            $query->inMonth($month);
        }
        if (! empty($data['channel'])) {
            $query->where('channel', $data['channel']);
        }
        if (! empty($data['review'])) {
            $query->whereNotNull('warnings');
        }
        if (! empty($data['q'])) {
            $query->where('confirmation_code', 'like', '%'.$data['q'].'%');
        }

        return [$query, $month, $data];
    }

    public function index(Request $request): JsonResponse
    {
        [$query, $month, $data] = $this->filtered($request);

        $totals = (clone $query)
            ->selectRaw('COUNT(*) as reservations, COALESCE(SUM(net),0) as net, COALESCE(SUM(gross),0) as gross, COALESCE(SUM(host_fee + payment_fee),0) as fees, COALESCE(SUM(nights),0) as nights')
            ->first();

        $page = $query->with('property:id,name')
            ->orderByDesc('check_in')
            ->orderByDesc('id')
            ->paginate($data['per_page'] ?? 25);

        return response()->json([
            'data' => $page->getCollection()->map(fn (Reservation $r) => $this->present($r))->values(),
            'meta' => [
                'month' => $month,
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'total' => $page->total(),
                'per_page' => $page->perPage(),
            ],
            'totals' => [
                'reservations' => (int) $totals->reservations,
                'nights' => (int) $totals->nights,
                'gross' => number_format((float) $totals->gross, 2, '.', ''),
                'fees' => number_format((float) $totals->fees, 2, '.', ''),
                'net' => number_format((float) $totals->net, 2, '.', ''),
            ],
        ]);
    }

    /**
     * Descarga en CSV (abre bien en Excel) las reservas del filtro actual.
     */
    public function export(Request $request): StreamedResponse
    {
        [$query, $month] = $this->filtered($request);

        $filename = 'reservas-'.($month === 'all' ? 'todas' : $month).'.csv';

        return response()->streamDownload(function () use ($query) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF"); // BOM para que Excel respete los acentos

            fputcsv($out, [
                'Código', 'Canal', 'Estado', 'Propiedad', 'Entrada', 'Salida', 'Noches', 'Moneda',
                'Importe bruto', 'Comisión del canal', 'Comisión por cobro', 'Impuestos', 'Depósito neto', 'Avisos',
            ]);

            $query->with('property:id,name')
                ->orderBy('check_in')
                ->orderBy('id')
                ->chunk(500, function ($rows) use ($out) {
                    foreach ($rows as $r) {
                        fputcsv($out, [
                            $r->confirmation_code,
                            Channel::from($r->channel)->label(),
                            $r->status,
                            $r->property?->name,
                            $r->check_in?->toDateString(),
                            $r->check_out?->toDateString(),
                            $r->nights,
                            $r->currency,
                            $r->gross,
                            $r->host_fee,
                            $r->payment_fee,
                            $r->taxes,
                            $r->net,
                            implode(' | ', $r->warnings ?? []),
                        ]);
                    }
                });

            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function show(Reservation $reservation, BreakdownPresenter $presenter): JsonResponse
    {
        $reservation->load('property:id,name');

        return response()->json([
            'data' => $this->present($reservation) + [
                'breakdown' => $presenter->present($reservation),
                'synced_at' => $reservation->synced_at?->toIso8601String(),
            ],
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function present(Reservation $r): array
    {
        return [
            'id' => $r->id,
            'confirmation_code' => $r->confirmation_code,
            'channel' => $r->channel,
            'channel_label' => Channel::from($r->channel)->label(),
            'status' => $r->status,
            'property' => $r->property?->name,
            'check_in' => $r->check_in?->toDateString(),
            'check_out' => $r->check_out?->toDateString(),
            'nights' => $r->nights,
            'currency' => $r->currency,
            'gross' => $r->gross,
            'host_fee' => $r->host_fee,
            'payment_fee' => $r->payment_fee,
            'taxes' => $r->taxes,
            'net' => $r->net,
            'warnings' => $r->warnings ?? [],
        ];
    }
}
