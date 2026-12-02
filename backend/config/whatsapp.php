<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Meta WhatsApp Cloud API Integration
    |--------------------------------------------------------------------------
    |
    | Configuration for Meta's Graph API WhatsApp Business Platform.
    | Credentials are optional in local/test environments; when omitted or
    | disabled, outbound requests record a queued log entry safely.
    |
    */
    'enabled' => filter_var(env('WHATSAPP_ENABLED', false), FILTER_VALIDATE_BOOLEAN),

    'graph_version' => env('WHATSAPP_GRAPH_VERSION', 'v22.0'),
    'base_url' => env('WHATSAPP_BASE_URL', 'https://graph.facebook.com'),

    'access_token' => env('WHATSAPP_ACCESS_TOKEN'),
    'app_secret' => env('WHATSAPP_APP_SECRET'),
    'webhook_verify_token' => env('WHATSAPP_WEBHOOK_VERIFY_TOKEN'),

    'phone_number_id' => env('WHATSAPP_PHONE_NUMBER_ID'),
    'business_account_id' => env('WHATSAPP_BUSINESS_ACCOUNT_ID'),

    'default_country_code' => env('WHATSAPP_DEFAULT_COUNTRY_CODE', '62'),
    'default_language' => env('WHATSAPP_DEFAULT_LANGUAGE', 'id'),
    'timeout_seconds' => max(1, (int) env('WHATSAPP_TIMEOUT_SECONDS', 15)),

    'send_in_tests' => filter_var(env('WHATSAPP_SEND_IN_TESTS', false), FILTER_VALIDATE_BOOLEAN),
];
