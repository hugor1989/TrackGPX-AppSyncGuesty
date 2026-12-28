<?php

namespace App\Services\Finance;

/**
 * Calcula cuánto se espera recibir por una reserva de Guesty según el canal.
 *
 * Reglas (verificadas con reservas reales de la cuenta):
 *
 * - Booking: Guesty reporta como hostPayout lo que pagó el huésped. El neto es
 *   hostPayout menos la comisión (hostServiceFeeIncTax, 15% del subtotal) menos
 *   la comisión por cobro (totalPaymentFees).
 * - Airbnb: hostPayout ya viene neto (la comisión se descontó antes), así que
 *   es el depósito esperado. La comisión y su IVA se guardan para reportes.
 * - Vrbo y directas: sin comisión; el neto es hostPayout.
 *
 * El motor no inventa importes: si falta un dato lo deja en cero y agrega una
 * advertencia para que alguien revise la reserva.
 */
class NetCalculator
{
    /**
     * @param  array<string, mixed>  $reservation  Reserva tal como la entrega Guesty.
     */
    public function calculate(array $reservation): NetBreakdown
    {
        $channel = Channel::detect($reservation);
        $money = (array) ($reservation['money'] ?? []);
        $warnings = [];

        $currency = strtoupper((string) ($money['currency'] ?? config('guesty.currency', 'MXN')));
        if ($currency !== config('guesty.currency', 'MXN')) {
            $warnings[] = "Moneda {$currency}: no se convierte, revisar manualmente.";
        }

        $payout = $this->cents($money['hostPayout'] ?? null);
        if ($payout === null) {
            $warnings[] = 'La reserva no trae hostPayout.';
            $payout = 0;
        }

        $taxes = $this->cents($money['totalTaxes'] ?? null) ?? 0;

        [$hostFee, $paymentFee, $net] = match ($channel) {
            Channel::Booking => $this->booking($money, $payout, $warnings),
            Channel::Airbnb => $this->airbnb($money, $payout, $warnings),
            Channel::Vrbo, Channel::Direct => [0, 0, $payout],
        };

        if ($net < 0) {
            $warnings[] = 'El neto calculado es negativo.';
        }

        return new NetBreakdown(
            channel: $channel,
            currency: $currency,
            grossCents: $net + $hostFee + $paymentFee,
            hostFeeCents: $hostFee,
            paymentFeeCents: $paymentFee,
            taxesCents: $taxes,
            netCents: $net,
            warnings: $warnings,
        );
    }

    /**
     * @param  array<string, mixed>  $money
     * @param  list<string>  $warnings
     * @return array{int, int, int}
     */
    private function booking(array $money, int $payout, array &$warnings): array
    {
        $hostFee = $this->cents($money['hostServiceFeeIncTax'] ?? $money['hostServiceFee'] ?? null);
        if ($hostFee === null) {
            $warnings[] = 'Booking sin comisión (hostServiceFee).';
            $hostFee = 0;
        }

        $paymentFee = $this->cents($money['totalPaymentFees'] ?? null);
        if ($paymentFee === null) {
            $warnings[] = 'Booking sin comisión por cobro (totalPaymentFees).';
            $paymentFee = 0;
        }

        return [$hostFee, $paymentFee, $payout - $hostFee - $paymentFee];
    }

    /**
     * @param  array<string, mixed>  $money
     * @param  list<string>  $warnings
     * @return array{int, int, int}
     */
    private function airbnb(array $money, int $payout, array &$warnings): array
    {
        $hostFee = $this->cents($money['hostServiceFeeIncTax'] ?? null);

        if ($hostFee === null) {
            $fee = $this->cents($money['hostServiceFee'] ?? null);
            $feeTax = $this->cents($money['hostServiceFeeTax'] ?? null) ?? 0;
            $hostFee = $fee === null ? null : $fee + $feeTax;
        }

        if ($hostFee === null) {
            $warnings[] = 'Airbnb sin comisión (hostServiceFee); solo se informa el depósito.';
            $hostFee = 0;
        }

        return [$hostFee, 0, $payout];
    }

    private function cents(mixed $value): ?int
    {
        if ($value === null || $value === '' || ! is_numeric($value)) {
            return null;
        }

        return (int) round(((float) $value) * 100);
    }
}
