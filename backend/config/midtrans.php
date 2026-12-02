<?php

$isProduction = filter_var(env('MIDTRANS_IS_PRODUCTION', false), FILTER_VALIDATE_BOOLEAN);

return [
    'is_production' => $isProduction,
    'server_key' => $isProduction
        ? env('MIDTRANS_SERVER_KEY')
        : env('MIDTRANS_SANDBOX_SERVER_KEY'),
    'client_key' => $isProduction
        ? env('MIDTRANS_CLIENT_KEY')
        : env('MIDTRANS_SANDBOX_CLIENT_KEY'),
    'signature_secret_key' => $isProduction
        ? env('MIDTRANS_SIGNATURE_SECRET_KEY', env('MIDTRANS_SERVER_KEY'))
        : env('MIDTRANS_SANDBOX_SIGNATURE_SECRET_KEY', env('MIDTRANS_SANDBOX_SERVER_KEY')),
    'base_url' => $isProduction
        ? 'https://api.midtrans.com'
        : 'https://api.sandbox.midtrans.com',
    'default_bank' => env('MIDTRANS_DEFAULT_BANK', 'mandiri'),
    'expiry_minutes' => (int) env('MIDTRANS_EXPIRY_MINUTES', 10),
    'charge_in_tests' => filter_var(env('MIDTRANS_CHARGE_IN_TESTS', false), FILTER_VALIDATE_BOOLEAN),
];
