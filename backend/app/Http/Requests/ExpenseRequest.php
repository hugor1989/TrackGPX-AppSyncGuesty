<?php

namespace App\Http\Requests;

use App\Models\ExpenseCategory;
use App\Models\Payer;
use App\Models\PaymentMethod;
use App\Models\Vendor;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/** Reglas de captura de un gasto (alta y edición). */
class ExpenseRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $clean = fn ($v) => is_string($v) ? (trim($v) === '' ? null : trim($v)) : $v;

        $this->merge([
            'concept' => $clean($this->input('concept')),
            'invoice_folio' => $clean($this->input('invoice_folio')),
            'notes' => $clean($this->input('notes')),
            'property_id' => $this->input('property_id') === '' ? null : $this->input('property_id'),
            'vendor_id' => $this->input('vendor_id') === '' ? null : $this->input('vendor_id'),
            'payment_method_id' => $this->input('payment_method_id') === '' ? null : $this->input('payment_method_id'),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'expense_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:2020-01-01', 'before:2100-01-01'],
            'category_id' => ['required', 'integer', 'exists:expense_categories,id'],
            'property_id' => ['nullable', 'integer', 'exists:properties,id'],
            'vendor_id' => ['nullable', 'integer', 'exists:vendors,id'],
            'payer_id' => ['required', 'integer', 'exists:payers,id'],
            'payment_method_id' => ['nullable', 'integer', 'exists:payment_methods,id'],
            'concept' => ['required', 'string', 'max:255'],
            'amount' => ['required', 'numeric', 'gt:0', 'max:99999999.99', 'decimal:0,2'],
            'invoiced' => ['sometimes', 'boolean'],
            'invoice_folio' => ['nullable', 'string', 'max:64'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'confirm_duplicate' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'expense_date.required' => 'Elige la fecha del gasto.',
            'expense_date.date_format' => 'La fecha no es válida.',
            'expense_date.after_or_equal' => 'La fecha es demasiado antigua.',
            'expense_date.before' => 'La fecha no es válida.',
            'category_id.required' => 'Elige una categoría.',
            'category_id.exists' => 'La categoría elegida no existe.',
            'payer_id.required' => 'Indica quién pagó.',
            'payer_id.exists' => 'El pagador elegido no existe.',
            'property_id.exists' => 'La propiedad elegida no existe.',
            'vendor_id.exists' => 'El proveedor elegido no existe.',
            'payment_method_id.exists' => 'La forma de pago elegida no existe.',
            'concept.required' => 'Describe el gasto.',
            'concept.max' => 'El concepto es demasiado largo (máximo 255 caracteres).',
            'amount.required' => 'Escribe el importe.',
            'amount.numeric' => 'El importe debe ser un número.',
            'amount.gt' => 'El importe debe ser mayor a cero.',
            'amount.max' => 'El importe es demasiado grande.',
            'amount.decimal' => 'El importe admite como máximo 2 decimales.',
            'invoice_folio.max' => 'El folio es demasiado largo.',
            'notes.max' => 'Las notas son demasiado largas.',
        ];
    }

    /**
     * Un registro desactivado puede seguir en gastos viejos, pero no elegirse en uno nuevo.
     *
     * @return array<int, \Closure>
     */
    public function after(): array
    {
        return [
            function (Validator $validator) {
                $checks = [
                    'category_id' => [ExpenseCategory::class, 'categoría'],
                    'payer_id' => [Payer::class, 'pagador'],
                    'vendor_id' => [Vendor::class, 'proveedor'],
                    'payment_method_id' => [PaymentMethod::class, 'forma de pago'],
                ];

                $current = $this->route('expense');

                foreach ($checks as $field => [$model, $label]) {
                    $id = $this->input($field);
                    if (! $id || $validator->errors()->has($field)) {
                        continue;
                    }
                    if ($current && (int) $current->{$field} === (int) $id) {
                        continue; // ya lo tenía el gasto
                    }
                    if (! $model::query()->whereKey($id)->where('active', true)->exists()) {
                        $validator->errors()->add($field, "La opción elegida en {$label} está desactivada.");
                    }
                }
            },
        ];
    }

    /**
     * Datos listos para guardar.
     *
     * @return array<string, mixed>
     */
    public function payload(): array
    {
        $data = collect($this->validated())->except('confirm_duplicate')->all();
        $data['invoiced'] = (bool) ($data['invoiced'] ?? false) || ! empty($data['invoice_folio']);
        $data['amount'] = number_format((float) $data['amount'], 2, '.', '');

        return $data;
    }
}
