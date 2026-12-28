<?php

use Illuminate\Support\Facades\Schedule;

// Sincroniza reservas con Guesty cada 15 minutos.
Schedule::command('guesty:sync')->everyFifteenMinutes()->withoutOverlapping()->runInBackground();
