<?php

namespace Database\Seeders;

use App\Models\ExpenseCategory;
use App\Models\Payer;
use App\Models\PaymentMethod;
use Illuminate\Database\Seeder;

/**
 * Catálogos iniciales de gastos. Es idempotente: se puede correr varias veces
 * sin duplicar ni pisar lo que el cliente ya haya editado.
 */
class ExpenseCatalogSeeder extends Seeder
{
    public function run(): void
    {
        $fixed = [
            'Renta o arrendamiento', 'Nómina y sueldos', 'Luz (CFE)', 'Agua', 'Gas', 'Internet y telefonía',
            'Predial', 'Seguros', 'Cuotas de mantenimiento', 'Software y suscripciones', 'Servicios contables',
        ];
        $variable = [
            'Limpieza', 'Lavandería', 'Insumos y amenidades', 'Reparaciones y mantenimiento', 'Muebles y equipo',
            'Remodelación', 'Publicidad', 'Impuestos', 'Traslados y gasolina', 'Comisiones bancarias', 'Otros',
        ];

        foreach ([ExpenseCategory::TYPE_FIXED => $fixed, ExpenseCategory::TYPE_VARIABLE => $variable] as $type => $names) {
            foreach (array_values($names) as $i => $name) {
                ExpenseCategory::firstOrCreate(['name' => $name], ['type' => $type, 'sort' => ($i + 1) * 10]);
            }
        }

        Payer::firstOrCreate(['name' => 'Empresa'], ['kind' => 'company']);

        foreach (['Efectivo', 'Transferencia', 'Tarjeta de débito', 'Tarjeta de crédito', 'Cheque'] as $name) {
            PaymentMethod::firstOrCreate(['name' => $name]);
        }
    }
}
