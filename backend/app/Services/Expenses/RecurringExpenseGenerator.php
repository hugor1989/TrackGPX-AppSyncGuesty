<?php

namespace App\Services\Expenses;

use App\Models\Expense;
use App\Models\RecurringExpense;
use Carbon\CarbonImmutable;

/**
 * Crea los gastos del mes a partir de las plantillas recurrentes.
 *
 * Es idempotente: cada plantilla genera como máximo un gasto por periodo. Si
 * alguien borra el gasto generado, no se vuelve a crear.
 */
class RecurringExpenseGenerator
{
    /**
     * @param  string  $period  YYYY-MM
     * @return int Gastos creados
     */
    public function generate(string $period): int
    {
        $start = CarbonImmutable::createFromFormat('Y-m-d', $period.'-01')->startOfDay();
        $end = $start->endOfMonth();
        $created = 0;

        $templates = RecurringExpense::query()
            ->where('active', true)
            ->whereDate('starts_on', '<=', $end->toDateString())
            ->where(fn ($q) => $q->whereNull('ends_on')->orWhereDate('ends_on', '>=', $start->toDateString()))
            ->get();

        foreach ($templates as $template) {
            $already = Expense::withTrashed()
                ->where('recurring_expense_id', $template->id)
                ->where('recurring_period', $period)
                ->exists();

            if ($already) {
                continue;
            }

            // En meses cortos se usa el último día (día 31 en febrero = 28).
            $day = min($template->day_of_month, $start->daysInMonth);

            Expense::create([
                'expense_date' => $start->setDay($day)->toDateString(),
                'category_id' => $template->category_id,
                'property_id' => $template->property_id,
                'vendor_id' => $template->vendor_id,
                'payer_id' => $template->payer_id,
                'payment_method_id' => $template->payment_method_id,
                'concept' => $template->concept,
                'amount' => $template->amount,
                'notes' => $template->notes,
                'recurring_expense_id' => $template->id,
                'recurring_period' => $period,
                'created_by' => $template->created_by,
            ]);

            $created++;
        }

        return $created;
    }
}
