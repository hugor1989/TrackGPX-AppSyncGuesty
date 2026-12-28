<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Property extends Model
{
    protected $fillable = ['guesty_id', 'name'];

    public function reservations(): HasMany
    {
        return $this->hasMany(Reservation::class);
    }
}
