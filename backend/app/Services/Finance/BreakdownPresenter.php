<?php

namespace App\Services\Finance;

use App\Models\Reservation;

/**
 * Arma el desglose de una reserva para mostrarlo paso a paso:
 * de dónde sale el depósito esperado, qué conceptos reportó Guesty y qué
 * campos crudos usó el cálculo. No calcula nada nuevo: solo presenta lo que
 * ya guardó NetCalculator y lo que trae Guesty.
 */
class BreakdownPresenter
{
    /**
     * @return array<string, mixed>
     */
    public function present(Reservation $reservation): array
    {
        $money = (array) ($reservation->money_raw ?? []);

        return [
            'steps' => $this->steps($reservation),
            'guesty_items' => $this->items($money['invoiceItems'] ?? []),
            'channel_items' => $this->items($money['channelInvoiceItems'] ?? []),
            'payments' => [
                'paid' => $this->decimal($money['totalPaid'] ?? null),
                'balance' => $this->decimal($money['balanceDue'] ?? null),
            ],
            'raw_fields' => $this->rawFields($money),
        ];
    }

    /**
     * @return list<array{kind: string, label: string, amount: string, note: ?string}>
     */
    private function steps(Reservation $r): array
    {
        $channel = Channel::from($r->channel);
        $steps = [];

        $steps[] = match ($channel) {
            Channel::Booking => $this->step('plus', 'Total que pagó el huésped', $r->gross,
                'Importe de la reserva en Booking, antes de comisiones.'),
            Channel::Airbnb => $this->step('plus', 'Importe antes de la comisión de Airbnb', $r->gross,
                'Se obtiene sumando el depósito y la comisión, porque Airbnb entrega el depósito ya descontado.'),
            default => $this->step('plus', 'Total cobrado', $r->gross,
                'Reserva sin comisión de canal.'),
        };

        if ((float) $r->host_fee > 0) {
            $steps[] = $this->step('minus', 'Comisión de '.$channel->label(), $r->host_fee,
                $channel === Channel::Airbnb
                    ? 'Incluye el IVA de la comisión. Airbnb ya la descuenta del depósito.'
                    : 'Comisión del canal; ya incluye impuestos.');
        }

        if ((float) $r->payment_fee > 0) {
            $steps[] = $this->step('minus', 'Comisión por cobro', $r->payment_fee,
                'Cargo del canal por procesar el pago del huésped.');
        }

        $steps[] = $this->step('total', 'Depósito esperado', $r->net, 'Lo que debe llegar al banco por esta reserva.');

        return $steps;
    }

    /**
     * @return array{kind: string, label: string, amount: string, note: ?string}
     */
    private function step(string $kind, string $label, mixed $amount, ?string $note = null): array
    {
        return ['kind' => $kind, 'label' => $label, 'amount' => number_format((float) $amount, 2, '.', ''), 'note' => $note];
    }

    /**
     * @return list<array{title: string, type: ?string, amount: string}>
     */
    private function items(mixed $raw): array
    {
        $out = [];

        foreach ((array) $raw as $item) {
            if (! is_array($item) || ! is_numeric($item['amount'] ?? null)) {
                continue;
            }

            $type = $item['normalType'] ?? $item['type'] ?? null;
            $out[] = [
                'title' => (string) ($item['title'] ?? $type ?? 'Concepto'),
                'type' => $type !== null ? (string) $type : null,
                'amount' => number_format((float) $item['amount'], 2, '.', ''),
            ];
        }

        return $out;
    }

    /**
     * Campos simples del objeto money tal como los entrega Guesty.
     *
     * @param  array<string, mixed>  $money
     * @return list<array{key: string, value: string}>
     */
    private function rawFields(array $money): array
    {
        $out = [];

        foreach ($money as $key => $value) {
            if (is_array($value) || $value === null || $value === '') {
                continue;
            }
            $out[] = ['key' => (string) $key, 'value' => is_bool($value) ? ($value ? 'sí' : 'no') : (string) $value];
        }

        usort($out, fn ($a, $b) => strcmp($a['key'], $b['key']));

        return $out;
    }

    private function decimal(mixed $value): ?string
    {
        return is_numeric($value) ? number_format((float) $value, 2, '.', '') : null;
    }
}
