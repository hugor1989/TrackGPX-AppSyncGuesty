<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('reservations', function (Blueprint $table) {
            $table->id();
            $table->string('guesty_id')->unique();
            $table->string('confirmation_code')->index();
            $table->foreignId('property_id')->nullable()->constrained()->nullOnDelete();
            $table->string('channel', 16);
            $table->string('status', 32);
            $table->date('check_in');
            $table->date('check_out')->nullable();
            $table->unsignedSmallInteger('nights')->default(0);
            $table->char('currency', 3)->default('MXN');

            // Importes calculados por el motor de neto.
            $table->decimal('gross', 12, 2)->default(0);
            $table->decimal('host_fee', 12, 2)->default(0);
            $table->decimal('payment_fee', 12, 2)->default(0);
            $table->decimal('taxes', 12, 2)->default(0);
            $table->decimal('net', 12, 2)->default(0);

            // Avisos del cálculo y objeto money original de Guesty, para auditar.
            $table->json('warnings')->nullable();
            $table->json('money_raw')->nullable();

            $table->timestamp('booked_at')->nullable();
            $table->timestamp('synced_at')->nullable();
            $table->timestamps();

            $table->index(['check_in', 'channel']);
            $table->index('status');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('reservations');
    }
};
