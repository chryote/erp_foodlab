<?php

return [
    'storage_path' => env('DB_SNAPSHOT_PATH', storage_path('app/snapshots')),
    'default_mode' => env('DB_SNAPSHOT_MODE', 'auto'),
    'gzip' => (bool) env('DB_SNAPSHOT_GZIP', true),
    'keep' => (int) env('DB_SNAPSHOT_KEEP', 0),
    'timeout_seconds' => (int) env('DB_SNAPSHOT_TIMEOUT', 300),

    'exclude_tables' => array_values(array_filter(array_map(
        'trim',
        explode(',', (string) env('DB_SNAPSHOT_EXCLUDE_TABLES', ''))
    ))),

    'ssh' => [
        'host' => env('PROD_SSH_HOST'),
        'user' => env('PROD_SSH_USER'),
        'port' => (int) env('PROD_SSH_PORT', 22),
        'identity_file' => env('PROD_SSH_KEY'),
        'service' => env('PROD_DOCKER_SERVICE', 'mysql'),
        'container' => env('PROD_DOCKER_CONTAINER'),
        'compose_project' => env('PROD_DOCKER_COMPOSE_PROJECT'),
        'compose_dir' => env('PROD_DOCKER_COMPOSE_DIR'),
    ],

    'direct' => [
        'host' => env('PROD_DB_HOST'),
        'port' => (int) env('PROD_DB_PORT', 3306),
        'database' => env('PROD_DB_DATABASE', 'erp_foodlab'),
        'username' => env('PROD_DB_USERNAME', 'foodlab'),
        'password' => env('PROD_DB_PASSWORD'),
        'ssl_mode' => env('PROD_DB_SSL_MODE'),
    ],

    'local' => [
        'connection' => env('DB_SNAPSHOT_LOCAL_CONNECTION', env('DB_CONNECTION', 'mysql')),
        'host' => env('DB_SNAPSHOT_LOCAL_HOST'),
        'port' => env('DB_SNAPSHOT_LOCAL_PORT') !== null && env('DB_SNAPSHOT_LOCAL_PORT') !== ''
            ? (int) env('DB_SNAPSHOT_LOCAL_PORT')
            : null,
        'database' => env('DB_SNAPSHOT_LOCAL_DATABASE'),
        'username' => env('DB_SNAPSHOT_LOCAL_USERNAME'),
        'password' => env('DB_SNAPSHOT_LOCAL_PASSWORD'),
        'mysql_binary' => env('DB_SNAPSHOT_MYSQL_BIN'),
        'mysqldump_binary' => env('DB_SNAPSHOT_MYSQLDUMP_BIN'),
    ],
];
