<?php

namespace Tests\Feature;

use App\Services\Guesty\ReservationSync;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_resumen_y_reservas_reflejan_lo_sincronizado(): void
    {
        $this->actingAs(User::factory()->create());
        $sync = app(ReservationSync::class);

        $sync->store([
            '_id' => 'g1',
            'confirmationCode' => 'BC-TEST000001',
            'status' => 'confirmed',
            'integration' => ['platform' => 'bookingCom'],
            'checkInDateLocalized' => '2027-01-10',
            'checkOutDateLocalized' => '2027-01-12',
            'nightsCount' => 2,
            'money' => ['currency' => 'MXN', 'hostPayout' => 1000, 'hostServiceFeeIncTax' => 150, 'totalPaymentFees' => 38],
        ]);
        $sync->store([
            '_id' => 'g2',
            'confirmationCode' => 'GY-CANCELADA',
            'status' => 'canceled',
            'source' => 'manual',
            'checkInDateLocalized' => '2027-01-15',
            'nightsCount' => 1,
            'money' => ['currency' => 'MXN', 'hostPayout' => 5000],
        ]);

        $this->getJson('/api/summary?month=2027-01')
            ->assertOk()
            ->assertJsonPath('totals.reservations', 1)
            ->assertJsonPath('totals.net', '812.00')
            ->assertJsonPath('by_channel.0.channel', 'booking');

        $this->getJson('/api/reservations?month=2027-01')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.net', '812.00')
            ->assertJsonPath('totals.net', '812.00');

        $this->getJson('/api/reservations?month=2027-01&status=all')
            ->assertOk()
            ->assertJsonCount(2, 'data');
    }

    public function test_el_sync_es_idempotente(): void
    {
        $sync = app(ReservationSync::class);
        $raw = [
            '_id' => 'g1',
            'confirmationCode' => 'GY-1',
            'status' => 'confirmed',
            'source' => 'manual',
            'checkInDateLocalized' => '2027-01-10',
            'money' => ['currency' => 'MXN', 'hostPayout' => 900],
        ];

        $sync->store($raw);
        $sync->store($raw);

        $this->assertDatabaseCount('reservations', 1);
    }

    public function test_la_api_exige_sesion(): void
    {
        $this->getJson('/api/summary')->assertUnauthorized();
        $this->getJson('/api/reservations')->assertUnauthorized();
        $this->getJson('/api/user')->assertUnauthorized();
    }

    public function test_usuario_autenticado_ve_su_perfil(): void
    {
        $user = User::factory()->create(['role' => 'accountant']);

        $this->actingAs($user)
            ->getJson('/api/user')
            ->assertOk()
            ->assertJsonPath('data.email', $user->email)
            ->assertJsonPath('data.role', 'accountant');
    }

    public function test_el_detalle_explica_como_se_llega_al_deposito(): void
    {
        $this->actingAs(User::factory()->create());

        $reservation = app(ReservationSync::class)->store([
            '_id' => 'g1',
            'confirmationCode' => 'BC-TEST000001',
            'status' => 'confirmed',
            'integration' => ['platform' => 'bookingCom'],
            'checkInDateLocalized' => '2027-01-10',
            'nightsCount' => 2,
            'money' => [
                'currency' => 'MXN',
                'hostPayout' => 1000,
                'hostServiceFeeIncTax' => 150,
                'totalPaymentFees' => 38,
                'invoiceItems' => [['title' => 'Accommodation', 'normalType' => 'AF', 'amount' => 862]],
            ],
        ]);

        $response = $this->getJson("/api/reservations/{$reservation->id}")->assertOk();

        $response->assertJsonPath('data.breakdown.steps.0.amount', '1000.00')
            ->assertJsonPath('data.breakdown.steps.1.amount', '150.00')
            ->assertJsonPath('data.breakdown.steps.2.amount', '38.00')
            ->assertJsonPath('data.breakdown.steps.3.kind', 'total')
            ->assertJsonPath('data.breakdown.steps.3.amount', '812.00')
            ->assertJsonPath('data.breakdown.guesty_items.0.amount', '862.00');
    }

    public function test_exporta_csv_con_las_reservas_del_filtro(): void
    {
        $this->actingAs(User::factory()->create());

        app(ReservationSync::class)->store([
            '_id' => 'g1',
            'confirmationCode' => 'GY-EXPORT1',
            'status' => 'confirmed',
            'source' => 'manual',
            'checkInDateLocalized' => '2027-01-10',
            'nightsCount' => 2,
            'money' => ['currency' => 'MXN', 'hostPayout' => 900],
        ]);

        $response = $this->get('/api/reservations/export?month=2027-01');

        $response->assertOk();
        $this->assertStringContainsString('text/csv', $response->headers->get('content-type'));
        $csv = $response->streamedContent();
        $this->assertStringContainsString('Código', $csv);
        $this->assertStringContainsString('GY-EXPORT1', $csv);
        $this->assertStringContainsString('900.00', $csv);
    }
}
