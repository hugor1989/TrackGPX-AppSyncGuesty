<?php

use Illuminate\Support\Facades\Schedule;

// Sincroniza reservas con Guesty cada 15 minutos.
Schedule::command('guesty:sync')->everyFifteenMinutes()->withoutOverlapping()->runInBackground();

// Genera los gastos recurrentes del mes (no duplica, se puede repetir sin riesgo).
Schedule::command('expenses:generate-recurring')->dailyAt('06:00')->withoutOverlapping();
