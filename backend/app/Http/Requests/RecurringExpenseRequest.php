<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/** Plantilla de gasto que se repite cada mes (renta, luz, nómina...). */
class RecurringExpenseRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $nullIfEmpty = fn ($v) => $v === '' ? null : $v;

        $this->merge([
            'property_id' => $nullIfEmpty($this->input('property_id')),
            'vendor_id' => $nullIfEmpty($this->input('vendor_id')),
            'payment_method_id' => $nullIfEmpty($this->input('payment_method_id')),
            'ends_on' => $nullIfEmpty($this->input('ends_on')),
            'concept' => is_string($this->input('concept')) ? trim($this->input('concept')) : $this->input('concept'),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'category_id' => ['required', 'integer', 'exists:expense_categories,id'],
            'property_id' => ['nullable', 'integer', 'exists:properties,id'],
            'vendor_id' => ['nullable', 'integer', 'exists:vendors,id'],
            'payer_id' => ['required', 'integer', 'exists:payers,id'],
            'payment_method_id' => ['nullable', 'integer', 'exists:payment_methods,id'],
            'concept' => ['required', 'string', 'max:255'],
            'amount' => ['required', 'numeric', 'gt:0', 'max:99999999.99', 'decimal:0,2'],
            'day_of_month' => ['required', 'integer', 'between:1,31'],
            'starts_on' => ['required', 'date_format:Y-m-d', 'after_or_equal:2020-01-01'],
            'ends_on' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:starts_on'],
            'active' => ['sometimes', 'boolean'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'category_id.required' => 'Elige una categoría.',
            'payer_id.required' => 'Indica quién paga.',
            'concept.required' => 'Describe el gasto.',
            'amount.required' => 'Escribe el importe.',
            'amount.gt' => 'El importe debe ser mayor a cero.',
            'amount.decimal' => 'El importe admite como máximo 2 decimales.',
            'day_of_month.required' => 'Indica el día del mes.',
            'day_of_month.between' => 'El día debe estar entre 1 y 31.',
            'starts_on.required' => 'Indica desde cuándo aplica.',
            'ends_on.after_or_equal' => 'La fecha final no puede ser anterior al inicio.',
        ];
    }
}
