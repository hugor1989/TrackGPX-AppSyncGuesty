<?php

namespace App\Services\Finance;

/**
 * Resultado del cálculo de una reserva. Todos los importes en centavos.
 *
 * net = lo que se espera recibir en el banco por esta reserva.
 * gross = net + comisiones (importe antes de descuentos del canal).
 */
final readonly class NetBreakdown
{
    /**
     * @param  list<string>  $warnings
     */
    public function __construct(
        public Channel $channel,
        public string $currency,
        public int $grossCents,
        public int $hostFeeCents,
        public int $paymentFeeCents,
        public int $taxesCents,
        public int $netCents,
        public array $warnings = [],
    ) {}

    public static function decimal(int $cents): string
    {
        return number_format($cents / 100, 2, '.', '');
    }

    /**
     * @return array<string, mixed>
     */
    public function toModelAttributes(): array
    {
        return [
            'channel' => $this->channel->value,
            'currency' => $this->currency,
            'gross' => self::decimal($this->grossCents),
            'host_fee' => self::decimal($this->hostFeeCents),
            'payment_fee' => self::decimal($this->paymentFeeCents),
            'taxes' => self::decimal($this->taxesCents),
            'net' => self::decimal($this->netCents),
            'warnings' => $this->warnings ?: null,
        ];
    }
}
