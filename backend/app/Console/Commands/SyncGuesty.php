<?php

namespace App\Console\Commands;

use App\Services\Guesty\ReservationSync;
use Illuminate\Console\Command;

class SyncGuesty extends Command
{
    protected $signature = 'guesty:sync
        {--from= : Fecha de entrada mínima (YYYY-MM-DD). Por defecto GUESTY_SYNC_FROM}
        {--to= : Fecha de entrada máxima (YYYY-MM-DD)}';

    protected $description = 'Sincroniza reservas y propiedades desde Guesty y calcula el neto por canal';

    public function handle(ReservationSync $sync): int
    {
        $this->info('Sincronizando con Guesty...');

        $result = $sync->run($this->option('from'), $this->option('to'));

        $this->info("Reservas procesadas: {$result['synced']}");
        if ($result['with_warnings'] > 0) {
            $this->warn("Reservas con avisos de revisión: {$result['with_warnings']}");
        }

        return self::SUCCESS;
    }
}
