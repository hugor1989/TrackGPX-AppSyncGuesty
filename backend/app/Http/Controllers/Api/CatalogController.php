<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ExpenseCategory;
use App\Models\Property;
use App\Services\Expenses\Catalogs;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CatalogController extends Controller
{
    /** Todos los catálogos en una sola llamada, para llenar los formularios. */
    public function lookups(): JsonResponse
    {
        $simple = fn (string $key, array $columns) => Catalogs::model($key)::query()
            ->orderBy('name')
            ->get($columns)
            ->map(fn ($row) => $row->toArray());

        return response()->json([
            'categories' => ExpenseCategory::query()->orderBy('type')->orderBy('sort')->orderBy('name')
                ->get(['id', 'name', 'type', 'active']),
            'payers' => $simple('payers', ['id', 'name', 'kind', 'active']),
            'payment_methods' => $simple('payment-methods', ['id', 'name', 'active']),
            'vendors' => $simple('vendors', ['id', 'name', 'active']),
            'properties' => Property::query()->orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function index(string $catalog): JsonResponse
    {
        $model = Catalogs::model($catalog);

        $query = $model::query()->withCount(['expenses', 'recurringExpenses']);
        $catalog === 'categories'
            ? $query->orderBy('type')->orderBy('sort')->orderBy('name')
            : $query->orderBy('name');

        return response()->json([
            'data' => $query->get()->map(fn (Model $row) => $this->present($row)),
        ]);
    }

    public function store(Request $request, string $catalog): JsonResponse
    {
        $data = $request->validate(Catalogs::rules($catalog), Catalogs::messages());
        $data = $this->normalize($data);

        if ($catalog === 'categories' && ! isset($data['sort'])) {
            $data['sort'] = ((int) ExpenseCategory::query()->max('sort')) + 10;
        }

        $row = Catalogs::model($catalog)::create($data);

        return response()->json(['data' => $this->present($row->loadCount(['expenses', 'recurringExpenses']))], 201);
    }

    public function update(Request $request, string $catalog, int $id): JsonResponse
    {
        $row = Catalogs::model($catalog)::query()->findOrFail($id);
        $data = $request->validate(Catalogs::rules($catalog, $row), Catalogs::messages());

        $row->update($this->normalize($data));

        return response()->json(['data' => $this->present($row->loadCount(['expenses', 'recurringExpenses']))]);
    }

    public function destroy(string $catalog, int $id): JsonResponse
    {
        $row = Catalogs::model($catalog)::query()->findOrFail($id);
        $usage = Catalogs::usage($row);

        if ($usage > 0) {
            return response()->json([
                'message' => "Está ligado a {$usage} gasto(s) o plantilla(s). Desactívalo en lugar de borrarlo.",
                'code' => 'in_use',
            ], 409);
        }

        $row->delete();

        return response()->json(['message' => 'Eliminado.']);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function normalize(array $data): array
    {
        foreach (['name', 'phone', 'email', 'notes'] as $field) {
            if (array_key_exists($field, $data) && is_string($data[$field])) {
                $data[$field] = trim($data[$field]) === '' ? null : trim($data[$field]);
            }
        }
        if (! empty($data['tax_id'])) {
            $data['tax_id'] = strtoupper(trim($data['tax_id']));
        }

        return $data;
    }

    /**
     * @return array<string, mixed>
     */
    private function present(Model $row): array
    {
        return $row->toArray() + [
            'usage' => (int) ($row->expenses_count ?? 0) + (int) ($row->recurring_expenses_count ?? 0),
        ];
    }
}
