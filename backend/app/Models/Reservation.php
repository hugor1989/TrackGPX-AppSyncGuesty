<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Reservation extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'check_in' => 'date:Y-m-d',
            'check_out' => 'date:Y-m-d',
            'gross' => 'decimal:2',
            'host_fee' => 'decimal:2',
            'payment_fee' => 'decimal:2',
            'taxes' => 'decimal:2',
            'net' => 'decimal:2',
            'warnings' => 'array',
            'money_raw' => 'array',
            'booked_at' => 'datetime',
            'synced_at' => 'datetime',
        ];
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    /** Reservas que suman en reportes (excluye canceladas, consultas, etc.). */
    public function scopeCounted(Builder $query): Builder
    {
        return $query->whereIn('status', config('guesty.counted_statuses'));
    }

    /** Filtra por mes de entrada, formato YYYY-MM. */
    public function scopeInMonth(Builder $query, string $month): Builder
    {
        $start = \Carbon\CarbonImmutable::createFromFormat('Y-m-d', $month.'-01')->startOfMonth();

        return $query->whereBetween('check_in', [$start->toDateString(), $start->endOfMonth()->toDateString()]);
    }
}
