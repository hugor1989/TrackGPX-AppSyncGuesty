<?php

namespace Tests\Unit;

use App\Services\Finance\Channel;
use App\Services\Finance\NetCalculator;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class NetCalculatorTest extends TestCase
{
    private NetCalculator $calculator;

    protected function setUp(): void
    {
        parent::setUp();
        $this->calculator = new NetCalculator;
    }

    public function test_booking_descuenta_comision_y_comision_de_cobro(): void
    {
        $result = $this->calculator->calculate([
            'confirmationCode' => 'BC-TEST000001',
            'integration' => ['platform' => 'bookingCom'],
            'money' => [
                'currency' => 'MXN',
                'hostPayout' => 1000.00,
                'hostServiceFeeIncTax' => 150.00,
                'totalPaymentFees' => 38.00,
            ],
        ]);

        $this->assertSame(Channel::Booking, $result->channel);
        $this->assertSame(81200, $result->netCents);
        $this->assertSame(15000, $result->hostFeeCents);
        $this->assertSame(3800, $result->paymentFeeCents);
        $this->assertSame(100000, $result->grossCents);
        $this->assertSame([], $result->warnings);
    }

    public function test_airbnb_toma_hostpayout_como_deposito_y_suma_iva_de_la_comision(): void
    {
        $result = $this->calculator->calculate([
            'confirmationCode' => 'HMTEST0001',
            'integration' => ['platform' => 'airbnb2'],
            'money' => [
                'currency' => 'MXN',
                'hostPayout' => 5656.15,
                'hostServiceFee' => 1380.00,
                'hostServiceFeeTax' => 220.80,
            ],
        ]);

        $this->assertSame(Channel::Airbnb, $result->channel);
        $this->assertSame(565615, $result->netCents);
        $this->assertSame(160080, $result->hostFeeCents);
        $this->assertSame([], $result->warnings);
    }

    public function test_directa_y_vrbo_no_llevan_comision(): void
    {
        $direct = $this->calculator->calculate([
            'confirmationCode' => 'GY-1',
            'source' => 'manual',
            'money' => ['currency' => 'MXN', 'hostPayout' => 9800],
        ]);
        $vrbo = $this->calculator->calculate([
            'confirmationCode' => 'VR-1',
            'integration' => ['platform' => 'homeaway2'],
            'money' => ['currency' => 'MXN', 'hostPayout' => 7250],
        ]);

        $this->assertSame(Channel::Direct, $direct->channel);
        $this->assertSame(980000, $direct->netCents);
        $this->assertSame(Channel::Vrbo, $vrbo->channel);
        $this->assertSame(725000, $vrbo->netCents);
        $this->assertSame(0, $vrbo->hostFeeCents);
    }

    public function test_marca_advertencias_cuando_faltan_datos(): void
    {
        $result = $this->calculator->calculate([
            'confirmationCode' => 'BC-SINDATOS',
            'integration' => ['platform' => 'bookingCom'],
            'money' => ['currency' => 'MXN'],
        ]);

        $this->assertSame(0, $result->netCents);
        $this->assertNotEmpty($result->warnings);
    }

    public function test_moneda_distinta_se_marca_para_revision(): void
    {
        $result = $this->calculator->calculate([
            'confirmationCode' => 'GY-2',
            'money' => ['currency' => 'USD', 'hostPayout' => 100],
        ]);

        $this->assertSame('USD', $result->currency);
        $this->assertNotEmpty($result->warnings);
    }

    #[DataProvider('channelCases')]
    public function test_detecta_el_canal(array $reservation, Channel $expected): void
    {
        $this->assertSame($expected, Channel::detect($reservation));
    }

    /**
     * @return array<string, array{array<string, mixed>, Channel}>
     */
    public static function channelCases(): array
    {
        return [
            'airbnb por plataforma' => [['integration' => ['platform' => 'airbnb2']], Channel::Airbnb],
            'booking por plataforma' => [['integration' => ['platform' => 'bookingCom']], Channel::Booking],
            'vrbo por plataforma' => [['integration' => ['platform' => 'homeaway2']], Channel::Vrbo],
            'booking por prefijo' => [['confirmationCode' => 'BC-abc'], Channel::Booking],
            'directa por defecto' => [['source' => 'manual'], Channel::Direct],
        ];
    }

    /**
     * Prueba con reservas reales. Se generan con:
     *   php artisan guesty:fetch BC-DrZ46p20A
     *   php artisan guesty:fetch HMJEQH8BH3
     * Los depósitos esperados salen del banco / panel de cada canal.
     */
    #[DataProvider('realReservations')]
    public function test_reservas_reales_cuadran_con_el_deposito(string $code, int $expectedCents): void
    {
        $path = base_path("tests/fixtures/guesty/{$code}.json");
        if (! is_file($path)) {
            $this->markTestSkipped("Falta tests/fixtures/guesty/{$code}.json (corre php artisan guesty:fetch {$code}).");
        }

        $result = $this->calculator->calculate(json_decode(file_get_contents($path), true));

        $this->assertSame($expectedCents, $result->netCents);
    }

    /**
     * @return array<string, array{string, int}>
     */
    public static function realReservations(): array
    {
        return [
            'Booking BC-DrZ46p20A' => ['BC-DrZ46p20A', 74023],
            'Airbnb HMJEQH8BH3' => ['HMJEQH8BH3', 565615],
        ];
    }
}
