<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\ExpenseRequest;
use App\Models\Expense;
use App\Services\Expenses\ExpenseFilter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ExpenseController extends Controller
{
    private const RELATIONS = ['category:id,name,type', 'property:id,name', 'vendor:id,name', 'payer:id,name', 'paymentMethod:id,name'];

    public function index(Request $request): JsonResponse
    {
        $data = ExpenseFilter::validate($request);
        [$query, $month] = ExpenseFilter::query($data);

        $totals = (clone $query)
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(amount),0) as total')
            ->first();

        $page = $query->with(self::RELATIONS)
            ->withCount('attachments')
            ->orderByDesc('expense_date')
            ->orderByDesc('id')
            ->paginate($data['per_page'] ?? 25);

        return response()->json([
            'data' => $page->getCollection()->map(fn (Expense $e) => $this->present($e))->values(),
            'meta' => [
                'month' => $month,
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'total' => $page->total(),
                'per_page' => $page->perPage(),
            ],
            'totals' => [
                'count' => (int) $totals->count,
                'amount' => number_format((float) $totals->total, 2, '.', ''),
            ],
        ]);
    }

    public function show(Expense $expense): JsonResponse
    {
        $expense->load([...self::RELATIONS, 'attachments'])->loadCount('attachments');

        return response()->json(['data' => $this->present($expense, withAttachments: true)]);
    }

    public function store(ExpenseRequest $request): JsonResponse
    {
        $payload = $request->payload();

        if ($response = $this->duplicateResponse($request, $payload)) {
            return $response;
        }

        $expense = Expense::create($payload + [
            'created_by' => $request->user()->id,
            'updated_by' => $request->user()->id,
        ]);

        $expense->load([...self::RELATIONS, 'attachments'])->loadCount('attachments');

        return response()->json(['data' => $this->present($expense, withAttachments: true)], 201);
    }

    public function update(ExpenseRequest $request, Expense $expense): JsonResponse
    {
        $payload = $request->payload();

        if ($response = $this->duplicateResponse($request, $payload, $expense)) {
            return $response;
        }

        $expense->update($payload + ['updated_by' => $request->user()->id]);
        $expense->load([...self::RELATIONS, 'attachments'])->loadCount('attachments');

        return response()->json(['data' => $this->present($expense, withAttachments: true)]);
    }

    public function destroy(Expense $expense): JsonResponse
    {
        $expense->delete();

        return response()->json(['message' => 'Gasto eliminado.']);
    }

    public function export(Request $request): StreamedResponse
    {
        [$query, $month] = ExpenseFilter::query(ExpenseFilter::validate($request));
        $filename = 'gastos-'.($month === 'all' ? 'todos' : $month).'.csv';

        return response()->streamDownload(function () use ($query) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF"); // BOM para que Excel respete los acentos

            fputcsv($out, [
                'Fecha', 'Concepto', 'Categoría', 'Tipo', 'Propiedad', 'Proveedor', 'Pagó',
                'Forma de pago', 'Importe', 'Facturado', 'Folio', 'Notas',
            ]);

            $query->with(self::RELATIONS)->orderBy('expense_date')->orderBy('id')->chunk(500, function ($rows) use ($out) {
                foreach ($rows as $e) {
                    fputcsv($out, [
                        $e->expense_date?->toDateString(),
                        $e->concept,
                        $e->category?->name,
                        $e->category?->type === 'fixed' ? 'Fijo' : 'Variable',
                        $e->property?->name ?? 'General',
                        $e->vendor?->name,
                        $e->payer?->name,
                        $e->paymentMethod?->name,
                        $e->amount,
                        $e->invoiced ? 'Sí' : 'No',
                        $e->invoice_folio,
                        $e->notes,
                    ]);
                }
            });

            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /**
     * Avisa si ya existe un gasto igual (misma fecha, importe, categoría, propiedad y proveedor).
     * El usuario puede confirmar y guardarlo de todos modos.
     *
     * @param  array<string, mixed>  $payload
     */
    private function duplicateResponse(ExpenseRequest $request, array $payload, ?Expense $ignore = null): ?JsonResponse
    {
        if ($request->boolean('confirm_duplicate')) {
            return null;
        }

        $query = Expense::query()
            ->whereDate('expense_date', $payload['expense_date'])
            ->where('amount', $payload['amount'])
            ->where('category_id', $payload['category_id']);

        foreach (['property_id', 'vendor_id'] as $field) {
            $payload[$field] === null ? $query->whereNull($field) : $query->where($field, $payload[$field]);
        }
        if ($ignore) {
            $query->whereKeyNot($ignore->id);
        }

        $existing = $query->first();

        return $existing ? response()->json([
            'message' => 'Ya hay un gasto igual en esa fecha, con el mismo importe, categoría y proveedor. ¿Es otro gasto distinto?',
            'code' => 'possible_duplicate',
            'duplicate_id' => $existing->id,
        ], 409) : null;
    }

    /**
     * @return array<string, mixed>
     */
    private function present(Expense $e, bool $withAttachments = false): array
    {
        return [
            'id' => $e->id,
            'expense_date' => $e->expense_date?->toDateString(),
            'concept' => $e->concept,
            'amount' => $e->amount,
            'category_id' => $e->category_id,
            'category' => $e->category?->name,
            'category_type' => $e->category?->type,
            'property_id' => $e->property_id,
            'property' => $e->property?->name,
            'vendor_id' => $e->vendor_id,
            'vendor' => $e->vendor?->name,
            'payer_id' => $e->payer_id,
            'payer' => $e->payer?->name,
            'payment_method_id' => $e->payment_method_id,
            'payment_method' => $e->paymentMethod?->name,
            'invoiced' => $e->invoiced,
            'invoice_folio' => $e->invoice_folio,
            'notes' => $e->notes,
            'recurring' => $e->recurring_expense_id !== null,
            'attachments_count' => (int) ($e->attachments_count ?? 0),
        ] + ($withAttachments ? [
            'attachments' => $e->attachments->map(fn ($a) => [
                'id' => $a->id,
                'name' => $a->original_name,
                'mime' => $a->mime,
                'size' => $a->size,
            ])->values(),
        ] : []);
    }
}
