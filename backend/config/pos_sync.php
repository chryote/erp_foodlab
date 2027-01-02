<?php

return [
    'enabled' => (bool) env('POS_SYNC_ENABLED', false),
    'url' => rtrim((string) env('POS_SYNC_URL', 'https://pos_foodlab.test'), '/'),
    'secret' => (string) env('POS_SYNC_SECRET', ''),
    'timeout' => (int) env('POS_SYNC_TIMEOUT', 10),
    'verify_ssl' => (bool) env('POS_SYNC_VERIFY_SSL', true),
];
