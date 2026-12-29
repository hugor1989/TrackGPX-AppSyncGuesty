<?php

namespace App\Console\Commands;

use App\Services\Expenses\RecurringExpenseGenerator;
use Illuminate\Console\Command;

class GenerateRecurringExpenses extends Command
{
    protected $signature = 'expenses:generate-recurring {--month= : Periodo YYYY-MM (por defecto el mes en curso)}';

    protected $description = 'Crea los gastos del mes desde las plantillas recurrentes (no duplica)';

    public function handle(RecurringExpenseGenerator $generator): int
    {
        $month = $this->option('month') ?: now()->format('Y-m');

        if (! preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $month)) {
            $this->error('El mes debe tener formato YYYY-MM.');

            return self::FAILURE;
        }

        $created = $generator->generate($month);
        $this->info("Gastos recurrentes creados para {$month}: {$created}");

        return self::SUCCESS;
    }
}
