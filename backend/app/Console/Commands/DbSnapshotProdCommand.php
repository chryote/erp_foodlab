<?php

namespace App\Console\Commands;

use App\Services\DatabaseSnapshotService;
use Illuminate\Console\Command;
use Throwable;

class DbSnapshotProdCommand extends Command
{
    protected $signature = 'db:snapshot-prod
        {--mode= : Connection mode: auto, ssh-docker, or direct}
        {--ssh-host= : Production SSH target (e.g. root@203.0.113.10 or SSH alias)}
        {--ssh-port= : SSH port (default: 22)}
        {--ssh-key= : Path to SSH private key file}
        {--service= : Remote Docker Compose service: mysql or app (default: mysql)}
        {--container= : Explicit remote Docker container name or ID}
        {--compose-dir= : Remote directory containing docker-compose.prod.yml}
        {--compose-project= : Remote Docker Compose project label for container auto-discovery}
        {--host= : Production MySQL host (direct mode, or override inside remote container)}
        {--port= : Production MySQL port (default: 3306)}
        {--database= : Production MySQL database name}
        {--username= : Production MySQL username}
        {--password= : Production MySQL password (direct mode; prefer PROD_DB_PASSWORD env var)}
        {--output= : Explicit snapshot output path (default: storage/app/snapshots/prod_<db>_<timestamp>.sql.gz)}
        {--no-gzip : Save uncompressed .sql instead of .sql.gz}
        {--keep= : Keep only the newest N snapshots in storage/app/snapshots (0 = keep all)}
        {--exclude-table=* : Table(s) to exclude from dump (e.g. --exclude-table=sessions --exclude-table=jobs)}
        {--import : Auto-import the captured snapshot into the local MySQL database}
        {--restore-local : Alias for --import}
        {--local-connection= : Target Laravel DB connection for local import}
        {--local-host= : Override local MySQL host when importing (e.g. 127.0.0.1)}
        {--local-port= : Override local MySQL port when importing}
        {--local-database= : Override local MySQL database name when importing}
        {--local-username= : Override local MySQL username when importing (e.g. root)}
        {--local-password= : Override local MySQL password when importing}
        {--force : Skip confirmation prompt when importing into the local database}
        {--timeout= : Timeout in seconds for dump/import commands (default: 300)}';

    protected $description = 'Capture a database snapshot from deployed production and optionally auto-import it locally';

    public function handle(DatabaseSnapshotService $snapshots): int
    {
        $shouldImport = (bool) $this->option('import') || (bool) $this->option('restore-local');

        $options = [
            'mode' => $this->option('mode'),
            'ssh_host' => $this->option('ssh-host'),
            'ssh_port' => $this->option('ssh-port'),
            'ssh_key' => $this->option('ssh-key'),
            'service' => $this->option('service'),
            'container' => $this->option('container'),
            'compose_dir' => $this->option('compose-dir'),
            'compose_project' => $this->option('compose-project'),
            'host' => $this->option('host'),
            'port' => $this->option('port'),
            'database' => $this->option('database'),
            'username' => $this->option('username'),
            'password' => $this->option('password'),
            'output' => $this->option('output'),
            'no_gzip' => (bool) $this->option('no-gzip'),
            'keep' => $this->option('keep'),
            'exclude_tables' => $this->option('exclude-table'),
            'local_connection' => $this->option('local-connection'),
            'local_host' => $this->option('local-host'),
            'local_port' => $this->option('local-port'),
            'local_database' => $this->option('local-database'),
            'local_username' => $this->option('local-username'),
            'local_password' => $this->option('local-password'),
            'timeout' => $this->option('timeout'),
        ];

        $localTarget = null;
        if ($shouldImport) {
            try {
                $localTarget = $snapshots->resolveLocalTarget($options);
            } catch (Throwable $exception) {
                $this->error($exception->getMessage());

                return self::FAILURE;
            }
        }

        $this->info('Capturing production database snapshot...');

        try {
            $result = $snapshots->capture($options);
        } catch (Throwable $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        $sizeKb = number_format($result['bytes'] / 1024, 2);
        $this->info(sprintf(
            'Snapshot saved [%s] (%s KB, mode: %s, %d ms).',
            $result['path'],
            $sizeKb,
            $result['mode'],
            $result['duration_ms']
        ));

        if ($result['pruned'] !== []) {
            $this->line(sprintf('Pruned %d old snapshot(s).', count($result['pruned'])));
        }

        if (! $shouldImport || $localTarget === null) {
            return self::SUCCESS;
        }

        $confirmed = (bool) $this->option('force') || $this->confirm(
            sprintf(
                'Import snapshot into local database [%s] on [%s:%d] (connection: %s)? Existing tables and data will be overwritten.',
                $localTarget['database'],
                $localTarget['host'],
                $localTarget['port'],
                $localTarget['connection']
            ),
            false
        );

        if (! $confirmed) {
            $this->warn('Local import skipped. You can import this snapshot later with: php artisan db:snapshot-import');

            return self::SUCCESS;
        }

        $this->info(sprintf(
            'Importing snapshot into local MySQL [%s@%s:%d/%s]...',
            $localTarget['username'],
            $localTarget['host'],
            $localTarget['port'],
            $localTarget['database']
        ));

        try {
            $importResult = $snapshots->import($result['path'], $options);
        } catch (Throwable $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        $this->info(sprintf(
            'Local database [%s] imported successfully in %d ms.',
            $importResult['database'],
            $importResult['duration_ms']
        ));
        $this->line('Tip: run `php artisan optimize:clear` (and `php artisan scout:bootstrap --force-import` if using Meilisearch).');

        return self::SUCCESS;
    }
}
