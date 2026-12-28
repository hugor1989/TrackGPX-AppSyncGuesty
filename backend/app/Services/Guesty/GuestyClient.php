<?php

namespace App\Services\Guesty;

use Generator;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Cliente mínimo de la API abierta de Guesty.
 *
 * - Pide el token una sola vez y lo guarda en caché (Guesty limita cuántos se
 *   pueden generar por día).
 * - Reintenta ante 429 y errores 5xx.
 * - Pagina con limit/skip y entrega las reservas con un generador.
 */
class GuestyClient
{
    private const TOKEN_CACHE_KEY = 'guesty.access_token';

    /** Campos que se piden de cada reserva. No incluye datos del huésped. */
    public const RESERVATION_FIELDS = [
        '_id',
        'confirmationCode',
        'status',
        'source',
        'integration.platform',
        'listingId',
        'checkInDateLocalized',
        'checkOutDateLocalized',
        'nightsCount',
        'createdAt',
        'money',
    ];

    public function token(): string
    {
        $cached = Cache::get(self::TOKEN_CACHE_KEY);
        if (is_string($cached) && $cached !== '') {
            return $cached;
        }

        // El lock evita que dos procesos pidan token al mismo tiempo.
        return Cache::lock('guesty.token.lock', 30)->block(15, function () {
            $cached = Cache::get(self::TOKEN_CACHE_KEY);
            if (is_string($cached) && $cached !== '') {
                return $cached;
            }

            return $this->requestNewToken();
        });
    }

    public function forgetToken(): void
    {
        Cache::forget(self::TOKEN_CACHE_KEY);
    }

    /**
     * @return Generator<int, array<string, mixed>>
     */
    public function reservations(?string $checkInFrom = null, ?string $checkInTo = null): Generator
    {
        $filters = [];
        if ($checkInFrom) {
            $filters[] = ['field' => 'checkIn', 'operator' => '$gte', 'value' => $checkInFrom];
        }
        if ($checkInTo) {
            $filters[] = ['field' => 'checkIn', 'operator' => '$lte', 'value' => $checkInTo];
        }

        yield from $this->paginate('/v1/reservations', [
            'fields' => implode(' ', self::RESERVATION_FIELDS),
            'sort' => 'checkIn',
            'filters' => $filters ? json_encode($filters) : null,
        ]);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function reservationByCode(string $confirmationCode): ?array
    {
        $response = $this->get('/v1/reservations', [
            'fields' => implode(' ', self::RESERVATION_FIELDS),
            'limit' => 1,
            'filters' => json_encode([
                ['field' => 'confirmationCode', 'operator' => '$eq', 'value' => $confirmationCode],
            ]),
        ]);

        return $response->json('results.0');
    }

    /**
     * Propiedades de la cuenta: [guesty_id => nombre].
     *
     * @return array<string, array{nickname: ?string, title: ?string}>
     */
    public function listings(): array
    {
        $out = [];
        foreach ($this->paginate('/v1/listings', ['fields' => '_id nickname title']) as $listing) {
            $out[$listing['_id']] = [
                'nickname' => $listing['nickname'] ?? null,
                'title' => $listing['title'] ?? null,
            ];
        }

        return $out;
    }

    /**
     * @param  array<string, mixed>  $query
     * @return Generator<int, array<string, mixed>>
     */
    private function paginate(string $path, array $query): Generator
    {
        $limit = (int) config('guesty.page_size');
        $skip = 0;

        do {
            $response = $this->get($path, array_filter(
                $query + ['limit' => $limit, 'skip' => $skip],
                fn ($v) => $v !== null,
            ));

            $results = $response->json('results') ?? [];
            foreach ($results as $row) {
                yield $row;
            }

            $skip += $limit;
            // Pausa corta para respetar el límite de solicitudes por segundo.
            usleep(150_000);
        } while (count($results) === $limit);
    }

    /**
     * @param  array<string, mixed>  $query
     */
    private function get(string $path, array $query = []): Response
    {
        $response = $this->http()->get($path, $query);

        // Token vencido o revocado: se renueva una vez y se reintenta.
        if ($response->status() === 401) {
            $this->forgetToken();
            $response = $this->http()->get($path, $query);
        }

        try {
            return $response->throw();
        } catch (RequestException $e) {
            throw new RuntimeException(
                "Guesty respondió {$response->status()} en {$path}: ".$response->body(),
                previous: $e,
            );
        }
    }

    private function http(): PendingRequest
    {
        return Http::baseUrl(config('guesty.base_url'))
            ->withToken($this->token())
            ->acceptJson()
            ->timeout(30)
            ->retry(
                3,
                1500,
                fn ($exception) => $exception instanceof RequestException
                    && in_array($exception->response->status(), [429, 500, 502, 503, 504], true),
                throw: false,
            );
    }

    private function requestNewToken(): string
    {
        $id = config('guesty.client_id');
        $secret = config('guesty.client_secret');

        if (! $id || ! $secret) {
            throw new RuntimeException('Faltan GUESTY_CLIENT_ID o GUESTY_CLIENT_SECRET en el .env.');
        }

        $response = Http::asForm()->acceptJson()->timeout(30)->post(config('guesty.token_url'), [
            'grant_type' => 'client_credentials',
            'scope' => 'open-api',
            'client_id' => $id,
            'client_secret' => $secret,
        ]);

        if (! $response->successful() || ! $response->json('access_token')) {
            throw new RuntimeException(
                "No se pudo obtener el token de Guesty ({$response->status()}): ".$response->body()
            );
        }

        $token = $response->json('access_token');
        $ttl = max(60, (int) $response->json('expires_in', 86400) - 600);
        Cache::put(self::TOKEN_CACHE_KEY, $token, $ttl);

        return $token;
    }
}
