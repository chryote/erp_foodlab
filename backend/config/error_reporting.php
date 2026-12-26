<?php

return [
    'enabled' => (bool) env('DISCORD_ERROR_ENABLED', true),
    'webhook_url' => env('DISCORD_ERROR_WEBHOOK_URL'),
    'username' => env('DISCORD_ERROR_USERNAME', 'ERP FoodLab Error Bot'),
    'cooldown_seconds' => (int) env('DISCORD_ERROR_COOLDOWN_SECONDS', 60),
    'timeout_seconds' => (int) env('DISCORD_ERROR_TIMEOUT_SECONDS', 3),
    'dispatch_mode' => env('DISCORD_ERROR_DISPATCH_MODE', 'terminating'),
    'queue_name' => env('DISCORD_ERROR_QUEUE', 'default'),
    'release' => env('APP_RELEASE'),
    'environments' => array_values(array_filter(array_map(
        'trim',
        explode(',', (string) env('DISCORD_ERROR_ENVIRONMENTS', 'local,staging,production'))
    ))),
];
