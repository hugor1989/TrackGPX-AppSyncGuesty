<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Expense;
use App\Models\Property;
use App\Models\Reservation;
use App\Services\Finance\Channel;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SummaryController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $data = $request->validate([
            'month' => ['nullable', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
        ]);
        $month = $data['month'] ?? now()->format('Y-m');
        $year = substr($month, 0, 4);

        $base = fn () => Reservation::query()->counted()->inMonth($month);

        $totals = $base()
            ->selectRaw('COUNT(*) as reservations, COALESCE(SUM(net),0) as net, COALESCE(SUM(gross),0) as gross, COALESCE(SUM(host_fee),0) as host_fee, COALESCE(SUM(payment_fee),0) as payment_fee, COALESCE(SUM(taxes),0) as taxes, COALESCE(SUM(nights),0) as nights')
            ->first();

        $byChannel = $base()
            ->selectRaw('channel, COUNT(*) as reservations, SUM(nights) as nights, SUM(gross) as gross, SUM(host_fee) as host_fee, SUM(payment_fee) as payment_fee, SUM(taxes) as taxes, SUM(net) as net')
            ->groupBy('channel')
            ->orderByDesc('net')
            ->get()
            ->map(fn ($row) => [
                'channel' => $row->channel,
                'label' => Channel::from($row->channel)->label(),
                'reservations' => (int) $row->reservations,
                'nights' => (int) $row->nights,
                'gross' => $this->money($row->gross),
                'host_fee' => $this->money($row->host_fee),
                'payment_fee' => $this->money($row->payment_fee),
                'taxes' => $this->money($row->taxes),
                'net' => $this->money($row->net),
            ]);

        $byProperty = $base()
            ->leftJoin('properties', 'properties.id', '=', 'reservations.property_id')
            ->selectRaw('reservations.property_id, COALESCE(properties.name, \'Sin propiedad\') as name, COUNT(*) as reservations, SUM(reservations.net) as net, SUM(reservations.gross) as gross, SUM(reservations.host_fee + reservations.payment_fee) as fees, SUM(reservations.nights) as nights')
            ->groupBy('reservations.property_id', 'properties.name')
            ->orderByDesc('net')
            ->get()
            ->map(fn ($row) => [
                'property_id' => $row->property_id,
                'name' => $row->name,
                'reservations' => (int) $row->reservations,
                'nights' => (int) $row->nights,
                'gross' => $this->money($row->gross),
                'fees' => $this->money($row->fees),
                'net' => $this->money($row->net),
            ]);

        // Gastos del mes, por propiedad. Los generales (sin propiedad) se informan aparte.
        $expenseRows = Expense::query()->inMonth($month)
            ->selectRaw('property_id, SUM(amount) as total')
            ->groupBy('property_id')
            ->get();
        $expensesTotal = (float) $expenseRows->sum('total');
        $unassigned = (float) ($expenseRows->firstWhere('property_id', null)?->total ?? 0);
        $expenseByProperty = $expenseRows->whereNotNull('property_id')->pluck('total', 'property_id');

        $rows = $byProperty->keyBy(fn ($row) => $row['property_id'] ?? 'none')->all();

        $missing = $expenseByProperty->keys()->diff(array_keys($rows));
        if ($missing->isNotEmpty()) {
            foreach (Property::query()->whereIn('id', $missing)->get(['id', 'name']) as $property) {
                $rows[$property->id] = [
                    'property_id' => $property->id, 'name' => $property->name, 'reservations' => 0,
                    'nights' => 0, 'gross' => '0.00', 'fees' => '0.00', 'net' => '0.00',
                ];
            }
        }

        $byProperty = collect($rows)->map(function ($row) use ($expenseByProperty) {
            $expenses = (float) $expenseByProperty->get($row['property_id'] ?? -1, 0);
            $row['expenses'] = $this->money($expenses);
            $row['profit'] = $this->money((float) $row['net'] - $expenses);

            return $row;
        })->sortByDesc(fn ($row) => (float) $row['profit'])->values();

        // Gastos de cada mes del año.
        $monthlyExpenses = array_fill(1, 12, 0.0);
        Expense::query()
            ->whereBetween('expense_date', ["{$year}-01-01", "{$year}-12-31"])
            ->selectRaw('SUBSTR(expense_date, 6, 2) as m, SUM(amount) as total')
            ->groupBy('m')
            ->get()
            ->each(function ($row) use (&$monthlyExpenses) {
                $monthlyExpenses[(int) $row->m] = (float) $row->total;
            });

        // Ingreso neto de cada mes del año, para la gráfica de tendencia.
        $monthly = array_fill(1, 12, ['net' => 0.0, 'reservations' => 0]);
        Reservation::query()->counted()
            ->whereBetween('check_in', ["{$year}-01-01", "{$year}-12-31"])
            ->selectRaw('SUBSTR(check_in, 6, 2) as m, COUNT(*) as reservations, SUM(net) as net')
            ->groupBy('m')
            ->get()
            ->each(function ($row) use (&$monthly) {
                $monthly[(int) $row->m] = ['net' => (float) $row->net, 'reservations' => (int) $row->reservations];
            });

        return response()->json([
            'month' => $month,
            'totals' => [
                'reservations' => (int) $totals->reservations,
                'nights' => (int) $totals->nights,
                'gross' => $this->money($totals->gross),
                'host_fee' => $this->money($totals->host_fee),
                'payment_fee' => $this->money($totals->payment_fee),
                'taxes' => $this->money($totals->taxes),
                'net' => $this->money($totals->net),
                'expenses' => $this->money($expensesTotal),
                'profit' => $this->money((float) $totals->net - $expensesTotal),
                'unassigned_expenses' => $this->money($unassigned),
            ],
            'by_channel' => $byChannel,
            'by_property' => $byProperty,
            'by_month' => collect($monthly)->map(fn ($v, $m) => [
                'month' => sprintf('%s-%02d', $year, $m),
                'net' => $this->money($v['net']),
                'expenses' => $this->money($monthlyExpenses[$m]),
                'reservations' => $v['reservations'],
            ])->values(),
            'needs_review' => $base()->whereNotNull('warnings')->count(),
        ]);
    }

    private function money(mixed $value): string
    {
        return number_format((float) $value, 2, '.', '');
    }
}
