<?php

namespace App\Services\Guesty;

use App\Models\Property;
use App\Models\Reservation;
use App\Services\Finance\NetCalculator;

/**
 * Baja reservas de Guesty, calcula su neto y las guarda.
 * Es idempotente: se puede correr las veces que haga falta sobre el mismo rango.
 */
class ReservationSync
{
    public function __construct(
        private readonly GuestyClient $client,
        private readonly NetCalculator $calculator,
    ) {}

    /**
     * @return array{synced: int, with_warnings: int}
     */
    public function run(?string $from = null, ?string $to = null): array
    {
        $properties = $this->syncProperties();

        $synced = 0;
        $withWarnings = 0;

        foreach ($this->client->reservations($from ?? config('guesty.sync_from'), $to) as $raw) {
            $this->store($raw, $properties);
            $synced++;
        }

        $withWarnings = Reservation::query()->whereNotNull('warnings')->count();

        return ['synced' => $synced, 'with_warnings' => $withWarnings];
    }

    /**
     * @param  array<string, mixed>  $raw
     * @param  array<string, int>  $properties  guesty_id => id local
     */
    public function store(array $raw, array $properties = []): Reservation
    {
        $breakdown = $this->calculator->calculate($raw);

        $propertyId = null;
        if (! empty($raw['listingId'])) {
            $propertyId = $properties[$raw['listingId']]
                ?? Property::firstOrCreate(
                    ['guesty_id' => $raw['listingId']],
                    ['name' => 'Propiedad '.$raw['listingId']],
                )->id;
        }

        return Reservation::updateOrCreate(
            ['guesty_id' => $raw['_id']],
            [
                'confirmation_code' => $raw['confirmationCode'] ?? $raw['_id'],
                'property_id' => $propertyId,
                'status' => $raw['status'] ?? 'unknown',
                'check_in' => $raw['checkInDateLocalized'] ?? null,
                'check_out' => $raw['checkOutDateLocalized'] ?? null,
                'nights' => (int) ($raw['nightsCount'] ?? 0),
                'money_raw' => $raw['money'] ?? null,
                'booked_at' => $raw['createdAt'] ?? null,
                'synced_at' => now(),
            ] + $breakdown->toModelAttributes(),
        );
    }

    /**
     * @return array<string, int>
     */
    private function syncProperties(): array
    {
        $map = [];

        foreach ($this->client->listings() as $guestyId => $info) {
            $name = $info['nickname'] ?: ($info['title'] ?: 'Propiedad '.$guestyId);
            $map[$guestyId] = Property::updateOrCreate(
                ['guesty_id' => $guestyId],
                ['name' => $name],
            )->id;
        }

        return $map;
    }
}
