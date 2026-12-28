<?php

namespace App\Services\Finance;

enum Channel: string
{
    case Airbnb = 'airbnb';
    case Booking = 'booking';
    case Vrbo = 'vrbo';
    case Direct = 'direct';

    public function label(): string
    {
        return match ($this) {
            self::Airbnb => 'Airbnb',
            self::Booking => 'Booking',
            self::Vrbo => 'Vrbo',
            self::Direct => 'Directa',
        };
    }

    /**
     * Detecta el canal de una reserva de Guesty.
     *
     * Se usa la plataforma de la integración y, si no viene, el origen y el
     * prefijo del código. No se usa channelMetaData porque llega mal
     * etiquetado.
     *
     * @param  array<string, mixed>  $reservation
     */
    public static function detect(array $reservation): self
    {
        $platform = strtolower((string) data_get($reservation, 'integration.platform', ''));
        $source = strtolower((string) ($reservation['source'] ?? ''));
        $code = (string) ($reservation['confirmationCode'] ?? '');

        $haystack = $platform.' '.$source;

        return match (true) {
            str_contains($haystack, 'airbnb') => self::Airbnb,
            str_contains($haystack, 'booking') => self::Booking,
            str_contains($haystack, 'homeaway'), str_contains($haystack, 'vrbo') => self::Vrbo,
            str_starts_with($code, 'BC-') => self::Booking,
            str_starts_with($code, 'HM') && $platform === '' && $source === '' => self::Airbnb,
            default => self::Direct,
        };
    }
}
