<?php

namespace App\Services\Expenses;

use App\Models\Expense;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

/** Filtros compartidos por la lista, el resumen y la exportación de gastos. */
final class ExpenseFilter
{
    /**
     * @return array<string, mixed>
     */
    public static function validate(Request $request): array
    {
        return $request->validate([
            // Sin mes: el mes en curso. "all": todos los meses.
            'month' => ['nullable', 'regex:/^(\d{4}-(0[1-9]|1[0-2])|all)$/'],
            'category_id' => ['nullable', 'integer'],
            'type' => ['nullable', 'in:fixed,variable'],
            'property_id' => ['nullable', 'regex:/^(\d+|none)$/'],
            'payer_id' => ['nullable', 'integer'],
            'vendor_id' => ['nullable', 'integer'],
            'invoiced' => ['nullable', 'boolean'],
            'q' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{0: Builder<Expense>, 1: string}
     */
    public static function query(array $data): array
    {
        $month = $data['month'] ?? now()->format('Y-m');
        $query = Expense::query();

        if ($month !== 'all') {
            $query->inMonth($month);
        }
        if (! empty($data['category_id'])) {
            $query->where('category_id', $data['category_id']);
        }
        if (! empty($data['type'])) {
            $query->whereHas('category', fn ($q) => $q->where('type', $data['type']));
        }
        if (isset($data['property_id']) && $data['property_id'] !== '') {
            $data['property_id'] === 'none'
                ? $query->whereNull('property_id')
                : $query->where('property_id', (int) $data['property_id']);
        }
        if (! empty($data['payer_id'])) {
            $query->where('payer_id', $data['payer_id']);
        }
        if (! empty($data['vendor_id'])) {
            $query->where('vendor_id', $data['vendor_id']);
        }
        if (array_key_exists('invoiced', $data) && $data['invoiced'] !== null) {
            $query->where('invoiced', (bool) $data['invoiced']);
        }
        if (! empty($data['q'])) {
            $term = '%'.$data['q'].'%';
            $query->where(fn ($q) => $q->where('concept', 'like', $term)->orWhere('invoice_folio', 'like', $term));
        }

        return [$query, $month];
    }
}
