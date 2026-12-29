<?php

namespace App\Services\Expenses;

use App\Models\ExpenseCategory;
use App\Models\Payer;
use App\Models\PaymentMethod;
use App\Models\Vendor;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Validation\Rule;

/** Catálogos administrables que se usan en los gastos. */
final class Catalogs
{
    /** @var array<string, class-string<Model>> */
    public const MODELS = [
        'categories' => ExpenseCategory::class,
        'payers' => Payer::class,
        'payment-methods' => PaymentMethod::class,
        'vendors' => Vendor::class,
    ];

    /**
     * @return class-string<Model>
     */
    public static function model(string $key): string
    {
        return self::MODELS[$key] ?? abort(404);
    }

    /**
     * @return array<string, mixed>
     */
    public static function rules(string $key, ?Model $current = null): array
    {
        $model = self::model($key);
        $table = (new $model)->getTable();
        $unique = Rule::unique($table, 'name')->ignore($current?->getKey());

        return match ($key) {
            'categories' => [
                'name' => ['required', 'string', 'max:80', $unique],
                'type' => ['required', Rule::in([ExpenseCategory::TYPE_FIXED, ExpenseCategory::TYPE_VARIABLE])],
                'active' => ['sometimes', 'boolean'],
                'sort' => ['sometimes', 'integer', 'min:0', 'max:65000'],
            ],
            'payers' => [
                'name' => ['required', 'string', 'max:80', $unique],
                'kind' => ['required', Rule::in(['partner', 'company'])],
                'active' => ['sometimes', 'boolean'],
            ],
            'payment-methods' => [
                'name' => ['required', 'string', 'max:80', $unique],
                'active' => ['sometimes', 'boolean'],
            ],
            'vendors' => [
                'name' => ['required', 'string', 'max:120', $unique],
                // RFC de persona moral (12) o física (13)
                'tax_id' => ['nullable', 'string', 'regex:/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/i'],
                'phone' => ['nullable', 'string', 'max:30'],
                'email' => ['nullable', 'email', 'max:255'],
                'notes' => ['nullable', 'string', 'max:2000'],
                'active' => ['sometimes', 'boolean'],
            ],
        };
    }

    /** @return array<string, string> */
    public static function messages(): array
    {
        return [
            'name.required' => 'Escribe un nombre.',
            'name.unique' => 'Ya existe un registro con ese nombre.',
            'name.max' => 'El nombre es demasiado largo.',
            'type.required' => 'Elige si es fijo o variable.',
            'type.in' => 'El tipo debe ser fijo o variable.',
            'kind.required' => 'Elige el tipo de pagador.',
            'tax_id.regex' => 'El RFC no tiene un formato válido.',
            'email.email' => 'El correo no es válido.',
        ];
    }

    public static function usage(Model $model): int
    {
        return $model->expenses()->count() + $model->recurringExpenses()->count();
    }
}
