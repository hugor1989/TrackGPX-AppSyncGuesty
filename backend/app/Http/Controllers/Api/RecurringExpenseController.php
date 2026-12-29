<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\RecurringExpenseRequest;
use App\Models\RecurringExpense;
use App\Services\Expenses\RecurringExpenseGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RecurringExpenseController extends Controller
{
    private const RELATIONS = ['category:id,name,type', 'property:id,name', 'vendor:id,name', 'payer:id,name', 'paymentMethod:id,name'];

    public function index(): JsonResponse
    {
        $rows = RecurringExpense::query()->with(self::RELATIONS)->orderByDesc('active')->orderBy('concept')->get();

        return response()->json(['data' => $rows->map(fn ($r) => $this->present($r))]);
    }

    public function store(RecurringExpenseRequest $request): JsonResponse
    {
        $row = RecurringExpense::create($this->payload($request) + ['created_by' => $request->user()->id]);

        return response()->json(['data' => $this->present($row->load(self::RELATIONS))], 201);
    }

    public function update(RecurringExpenseRequest $request, RecurringExpense $recurring): JsonResponse
    {
        $recurring->update($this->payload($request));

        return response()->json(['data' => $this->present($recurring->load(self::RELATIONS))]);
    }

    public function destroy(RecurringExpense $recurring): JsonResponse
    {
        // Los gastos ya generados se conservan.
        $recurring->delete();

        return response()->json(['message' => 'Plantilla eliminada.']);
    }

    public function generate(Request $request, RecurringExpenseGenerator $generator): JsonResponse
    {
        $data = $request->validate(['month' => ['required', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/']], [
            'month.required' => 'Elige el mes.',
            'month.regex' => 'El mes no es válido.',
        ]);

        $created = $generator->generate($data['month']);

        return response()->json([
            'created' => $created,
            'message' => $created === 0
                ? 'No había gastos pendientes por generar en ese mes.'
                : "Se crearon {$created} gasto(s) del mes.",
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(RecurringExpenseRequest $request): array
    {
        $data = $request->validated();
        $data['amount'] = number_format((float) $data['amount'], 2, '.', '');
        $data['active'] = (bool) ($data['active'] ?? true);

        return $data;
    }

    /**
     * @return array<string, mixed>
     */
    private function present(RecurringExpense $r): array
    {
        return [
            'id' => $r->id,
            'concept' => $r->concept,
            'amount' => $r->amount,
            'day_of_month' => $r->day_of_month,
            'starts_on' => $r->starts_on?->toDateString(),
            'ends_on' => $r->ends_on?->toDateString(),
            'active' => $r->active,
            'notes' => $r->notes,
            'category_id' => $r->category_id,
            'category' => $r->category?->name,
            'category_type' => $r->category?->type,
            'property_id' => $r->property_id,
            'property' => $r->property?->name,
            'vendor_id' => $r->vendor_id,
            'vendor' => $r->vendor?->name,
            'payer_id' => $r->payer_id,
            'payer' => $r->payer?->name,
            'payment_method_id' => $r->payment_method_id,
            'payment_method' => $r->paymentMethod?->name,
        ];
    }
}
