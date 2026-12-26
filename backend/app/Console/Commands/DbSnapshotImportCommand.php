<?php

namespace App\Console\Commands;

use App\Services\DatabaseSnapshotService;
use Illuminate\Console\Command;
use Throwable;

class DbSnapshotImportCommand extends Command
{
    protected $signature = 'db:snapshot-import
        {file? : Path or filename of the .sql or .sql.gz snapshot (defaults to newest in storage/app/snapshots)}
        {--local-connection= : Target Laravel DB connection}
        {--local-host= : Override local MySQL host (e.g. 127.0.0.1)}
        {--local-port= : Override local MySQL port (e.g. 3306)}
        {--local-database= : Override local MySQL database name}
        {--local-username= : Override local MySQL username (e.g. root)}
        {--local-password= : Override local MySQL password}
        {--force : Skip interactive confirmation}
        {--timeout= : Import timeout in seconds (default: 300)}';

    protected $description = 'Import a captured .sql or .sql.gz snapshot into the local MySQL database';

    public function handle(DatabaseSnapshotService $snapshots): int
    {
        $options = [
            'local_connection' => $this->option('local-connection'),
            'local_host' => $this->option('local-host'),
            'local_port' => $this->option('local-port'),
            'local_database' => $this->option('local-database'),
            'local_username' => $this->option('local-username'),
            'local_password' => $this->option('local-password'),
            'timeout' => $this->option('timeout'),
        ];

        try {
            $localTarget = $snapshots->resolveLocalTarget($options);

            $fileArg = $this->argument('file');
            $filePath = is_string($fileArg) && trim($fileArg) !== ''
                ? $snapshots->resolveSnapshotPath($fileArg)
                : $snapshots->resolveLatestSnapshot();

            if ($filePath === null) {
                $this->error('No .sql or .sql.gz snapshots found in ['.config('snapshot.storage_path').'].');

                return self::FAILURE;
            }
        } catch (Throwable $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        $confirmed = (bool) $this->option('force') || $this->confirm(
            sprintf(
                'Import [%s] into local database [%s] on [%s:%d] (connection: %s)? Existing tables and data will be overwritten.',
                $filePath,
                $localTarget['database'],
                $localTarget['host'],
                $localTarget['port'],
                $localTarget['connection']
            ),
            false
        );

        if (! $confirmed) {
            $this->warn('Local import cancelled.');

            return self::SUCCESS;
        }

        $this->info(sprintf(
            'Importing [%s] into local MySQL [%s@%s:%d/%s]...',
            $filePath,
            $localTarget['username'],
            $localTarget['host'],
            $localTarget['port'],
            $localTarget['database']
        ));

        try {
            $result = $snapshots->import($filePath, $options);
        } catch (Throwable $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        $this->info(sprintf(
            'Local database [%s] imported successfully in %d ms.',
            $result['database'],
            $result['duration_ms']
        ));
        $this->line('Tip: run `php artisan optimize:clear` (and `php artisan scout:bootstrap --force-import` if using Meilisearch).');

        return self::SUCCESS;
    }
}
