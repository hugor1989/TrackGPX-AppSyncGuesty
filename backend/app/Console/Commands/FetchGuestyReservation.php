<?php

namespace App\Console\Commands;

use App\Services\Guesty\GuestyClient;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;

class FetchGuestyReservation extends Command
{
    protected $signature = 'guesty:fetch {code : Código de confirmación, p. ej. BC-DrZ46p20A}';

    protected $description = 'Guarda en tests/fixtures/guesty el JSON de una reserva (sin datos del huésped) para usarlo en pruebas';

    public function handle(GuestyClient $client): int
    {
        $code = (string) $this->argument('code');
        $reservation = $client->reservationByCode($code);

        if (! $reservation) {
            $this->error("No se encontró la reserva {$code}.");

            return self::FAILURE;
        }

        $dir = base_path('tests/fixtures/guesty');
        File::ensureDirectoryExists($dir);
        $path = "{$dir}/{$code}.json";
        File::put($path, json_encode($reservation, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));

        $this->info("Guardada en {$path}");

        return self::SUCCESS;
    }
}
