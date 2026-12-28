<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Credenciales de la API abierta de Guesty
    |--------------------------------------------------------------------------
    | Se leen del .env. Guesty limita las solicitudes de token (unas pocas por
    | día por cliente), por eso el token se guarda en caché hasta que vence.
    */
    'client_id' => env('GUESTY_CLIENT_ID'),
    'client_secret' => env('GUESTY_CLIENT_SECRET'),

    'base_url' => env('GUESTY_BASE_URL', 'https://open-api.guesty.com'),
    'token_url' => env('GUESTY_TOKEN_URL', 'https://open-api.guesty.com/oauth2/token'),

    /*
    | Desde qué fecha de entrada se sincronizan reservas si no se indica --from.
    | El cliente arranca en cero en enero.
    */
    'sync_from' => env('GUESTY_SYNC_FROM', '2027-01-01'),

    'page_size' => 100,

    /*
    | Estados de Guesty que cuentan como ingreso. Cancelaciones, consultas y
    | reservas rechazadas se guardan pero no suman en reportes.
    */
    'counted_statuses' => ['confirmed', 'closed', 'checked_in', 'checked_out'],

    /*
    | Moneda esperada de la cuenta. Si una reserva llega en otra moneda se marca
    | para revisión en lugar de convertirla en silencio.
    */
    'currency' => 'MXN',

];
