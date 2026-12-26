<?php

namespace App\Services;

use Generator;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use InvalidArgumentException;
use RuntimeException;
use Symfony\Component\Process\ExecutableFinder;
use Symfony\Component\Process\Process as SymfonyProcess;
use Throwable;

class DatabaseSnapshotService
{
    /**
     * @param  array<string, mixed>  $options
     * @return array{
     *     path: string,
     *     bytes: int,
     *     compressed: bool,
     *     mode: string,
     *     database: string,
     *     duration_ms: int,
     *     pruned: list<string>
     * }
     */
    public function capture(array $options = []): array
    {
        $startedAt = microtime(true);

        $mode = $this->resolveMode($options);
        $gzip = $this->resolveGzipOption($options);
        $keep = $this->resolveNonNegativeInt(
            $options['keep'] ?? config('snapshot.keep', 0),
            'keep'
        );
        $timeout = $this->resolveTimeout($options['timeout'] ?? null);
        $excludeTables = $this->resolveExcludeTables($options['exclude_tables'] ?? null);

        if ($gzip && ! extension_loaded('zlib')) {
            throw new RuntimeException('PHP zlib extension is required for gzip-compressed snapshots. Re-run with --no-gzip.');
        }

        $storageDir = $this->normalizePath(
            rtrim((string) config('snapshot.storage_path', storage_path('app/snapshots')), '/\\')
        );
        $databaseLabel = $this->resolveDatabaseLabel($mode, $options);
        $outputPath = $this->resolveOutputPath($options['output'] ?? null, $storageDir, $databaseLabel, $gzip);
        $tempPath = $outputPath.'.part';

        File::ensureDirectoryExists(dirname($outputPath));

        $writtenBytes = $mode === 'ssh-docker'
            ? $this->dumpViaSshDocker($options, $tempPath, $gzip, $timeout, $excludeTables)
            : $this->dumpViaDirectMysql($options, $tempPath, $gzip, $timeout, $excludeTables);

        if (is_file($outputPath)) {
            File::delete($outputPath);
        }

        if (! File::move($tempPath, $outputPath)) {
            File::delete($tempPath);

            throw new RuntimeException("Failed to finalize snapshot file at [{$outputPath}].");
        }

        $finalSize = (int) (File::size($outputPath) ?: $writtenBytes);
        $pruned = $keep > 0
            ? $this->pruneOldSnapshots(dirname($outputPath), $keep, $outputPath)
            : [];

        return [
            'path' => $outputPath,
            'bytes' => $finalSize,
            'compressed' => $gzip,
            'mode' => $mode,
            'database' => $databaseLabel,
            'duration_ms' => (int) round((microtime(true) - $startedAt) * 1000),
            'pruned' => $pruned,
        ];
    }

    /**
     * @param  array<string, mixed>  $options
     * @return array{
     *     connection: string,
     *     host: string,
     *     port: int,
     *     database: string,
     *     username: string,
     *     password: string,
     *     unix_socket: string,
     *     charset: string,
     *     binary: string
     * }
     */
    public function resolveLocalTarget(array $options = []): array
    {
        if (app()->environment('production')) {
            throw new RuntimeException('Refusing to import a database snapshot while APP_ENV is [production].');
        }

        $connectionName = $this->nonEmptyString($options['local_connection'] ?? null)
            ?? $this->nonEmptyString(config('snapshot.local.connection'))
            ?? (string) config('database.default', 'mysql');

        $connection = config("database.connections.{$connectionName}");
        if (! is_array($connection)) {
            throw new InvalidArgumentException("Local database connection [{$connectionName}] is not defined in config/database.php.");
        }

        if (($connection['driver'] ?? null) !== 'mysql') {
            throw new RuntimeException(
                "Local database connection [{$connectionName}] uses driver [".($connection['driver'] ?? 'unknown').']; only [mysql] is supported for snapshot import.'
            );
        }

        $hostOverride = $this->nonEmptyString($options['local_host'] ?? null)
            ?? $this->nonEmptyString(config('snapshot.local.host'));
        $portOverride = $options['local_port'] ?? config('snapshot.local.port');
        $databaseOverride = $this->nonEmptyString($options['local_database'] ?? null)
            ?? $this->nonEmptyString(config('snapshot.local.database'));
        $usernameOverride = $this->nonEmptyString($options['local_username'] ?? null)
            ?? $this->nonEmptyString(config('snapshot.local.username'));

        $passwordOverride = array_key_exists('local_password', $options) && $options['local_password'] !== null
            ? (string) $options['local_password']
            : config('snapshot.local.password');

        $host = $hostOverride ?? (string) ($connection['host'] ?? '127.0.0.1');
        $port = $this->resolvePort($portOverride ?? ($connection['port'] ?? 3306), 'local-port');
        $database = $databaseOverride ?? (string) ($connection['database'] ?? '');
        $username = $usernameOverride ?? (string) ($connection['username'] ?? '');
        $password = $passwordOverride !== null ? (string) $passwordOverride : (string) ($connection['password'] ?? '');
        $unixSocket = $hostOverride === null ? (string) ($connection['unix_socket'] ?? '') : '';
        $charset = (string) ($connection['charset'] ?? 'utf8mb4');

        if ($database === '' || $username === '') {
            throw new InvalidArgumentException("Local MySQL connection [{$connectionName}] is missing database or username.");
        }

        $prodHost = $this->nonEmptyString($options['host'] ?? null)
            ?? $this->nonEmptyString(config('snapshot.direct.host'));
        $prodPort = $this->resolvePort($options['port'] ?? config('snapshot.direct.port', 3306), 'port');
        $prodDatabase = $this->nonEmptyString($options['database'] ?? null)
            ?? $this->nonEmptyString(config('snapshot.direct.database'));

        if (
            $prodHost !== null
            && $prodDatabase !== null
            && strcasecmp($host, $prodHost) === 0
            && $port === $prodPort
            && $database === $prodDatabase
        ) {
            throw new RuntimeException(
                "Safety check failed: local import target [{$host}:{$port}/{$database}] matches the configured production direct database."
            );
        }

        $binary = $this->findBinary(
            $this->nonEmptyString(config('snapshot.local.mysql_binary')),
            ['mysql', 'mariadb'],
            'mysql'
        );

        return [
            'connection' => $connectionName,
            'host' => $host,
            'port' => $port,
            'database' => $database,
            'username' => $username,
            'password' => $password,
            'unix_socket' => $unixSocket,
            'charset' => $charset !== '' ? $charset : 'utf8mb4',
            'binary' => $binary,
        ];
    }

    /**
     * @param  array<string, mixed>  $options
     * @return array{
     *     path: string,
     *     bytes: int,
     *     connection: string,
     *     database: string,
     *     host: string,
     *     port: int,
     *     compressed: bool,
     *     duration_ms: int
     * }
     */
    public function import(string $filePath, array $options = []): array
    {
        $startedAt = microtime(true);
        $target = $this->resolveLocalTarget($options);
        $resolvedPath = $this->resolveSnapshotPath($filePath);

        $fileSize = File::size($resolvedPath);
        if (! is_int($fileSize) || $fileSize <= 0) {
            throw new RuntimeException("Snapshot file [{$resolvedPath}] is empty.");
        }

        $compressed = $this->isGzipFile($resolvedPath);
        if ($compressed && ! extension_loaded('zlib')) {
            throw new RuntimeException('PHP zlib extension is required to import .sql.gz snapshots.');
        }

        $timeout = $this->resolveTimeout($options['timeout'] ?? null);

        $command = [
            $target['binary'],
            '--host='.$target['host'],
            '--port='.$target['port'],
            '--user='.$target['username'],
            '--default-character-set='.$target['charset'],
        ];

        if ($target['unix_socket'] !== '') {
            $command[] = '--socket='.$target['unix_socket'];
        }

        $command[] = $target['database'];

        $env = $target['password'] !== '' ? ['MYSQL_PWD' => $target['password']] : [];

        $rawHandle = null;

        try {
            $pending = Process::timeout($timeout);
            if ($env !== []) {
                $pending = $pending->env($env);
            }

            if ($compressed) {
                $result = $pending
                    ->input($this->streamGzippedFile($resolvedPath))
                    ->run($command);
            } else {
                $rawHandle = fopen($resolvedPath, 'rb');
                if ($rawHandle === false) {
                    throw new RuntimeException("Unable to open snapshot file [{$resolvedPath}].");
                }

                $result = $pending
                    ->input($rawHandle)
                    ->run($command);
            }
        } finally {
            if (is_resource($rawHandle)) {
                fclose($rawHandle);
            }
        }

        if (! $result->successful()) {
            $errorText = trim($result->errorOutput() !== '' ? $result->errorOutput() : $result->output());
            $hint = '';
            if (
                $target['host'] === 'mysql'
                && (str_contains($errorText, 'Unknown MySQL server host') || str_contains($errorText, 'Unknown server host'))
            ) {
                $hint = ' Hint: DB_HOST is set to "mysql" (Docker internal hostname). If running outside Docker, pass --local-host=127.0.0.1 or set DB_SNAPSHOT_LOCAL_HOST=127.0.0.1.';
            }

            throw new RuntimeException(
                "Local MySQL import failed (exit {$result->exitCode()}): {$errorText}{$hint}"
            );
        }

        return [
            'path' => $resolvedPath,
            'bytes' => $fileSize,
            'connection' => $target['connection'],
            'database' => $target['database'],
            'host' => $target['host'],
            'port' => $target['port'],
            'compressed' => $compressed,
            'duration_ms' => (int) round((microtime(true) - $startedAt) * 1000),
        ];
    }

    public function resolveLatestSnapshot(?string $directory = null): ?string
    {
        $dir = rtrim($directory ?? (string) config('snapshot.storage_path', storage_path('app/snapshots')), '/\\');
        if (! is_dir($dir)) {
            return null;
        }

        $candidates = [];
        foreach (File::files($dir) as $file) {
            $name = $file->getFilename();
            if (str_ends_with($name, '.sql.gz') || str_ends_with($name, '.sql')) {
                $candidates[] = $file;
            }
        }

        if ($candidates === []) {
            return null;
        }

        usort($candidates, static function (\SplFileInfo $a, \SplFileInfo $b): int {
            $timeCmp = $b->getMTime() <=> $a->getMTime();
            if ($timeCmp !== 0) {
                return $timeCmp;
            }

            return strcmp($b->getFilename(), $a->getFilename());
        });

        return $candidates[0]->getPathname();
    }

    public function resolveSnapshotPath(string $file): string
    {
        if (is_file($file)) {
            return $file;
        }

        $storageDir = $this->normalizePath(
            rtrim((string) config('snapshot.storage_path', storage_path('app/snapshots')), '/\\')
        );
        $inStorage = $storageDir.DIRECTORY_SEPARATOR.ltrim($file, '/\\');
        if (is_file($inStorage)) {
            return $inStorage;
        }

        throw new InvalidArgumentException("Snapshot file [{$file}] was not found.");
    }

    /**
     * @return list<string>
     */
    public function pruneOldSnapshots(string $directory, int $keep, ?string $protectPath = null): array
    {
        if ($keep <= 0 || ! is_dir($directory)) {
            return [];
        }

        $protectedReal = $protectPath !== null ? realpath($protectPath) : false;
        $files = [];

        foreach (File::files($directory) as $file) {
            $name = $file->getFilename();
            if (! str_starts_with($name, 'prod_')) {
                continue;
            }
            if (! str_ends_with($name, '.sql.gz') && ! str_ends_with($name, '.sql')) {
                continue;
            }
            $files[] = $file;
        }

        if (count($files) <= $keep) {
            return [];
        }

        usort($files, static function (\SplFileInfo $a, \SplFileInfo $b): int {
            $timeCmp = $b->getMTime() <=> $a->getMTime();
            if ($timeCmp !== 0) {
                return $timeCmp;
            }

            return strcmp($b->getFilename(), $a->getFilename());
        });

        $pruned = [];
        foreach (array_slice($files, $keep) as $oldFile) {
            $pathname = $oldFile->getPathname();
            $real = realpath($pathname);
            if ($protectedReal !== false && $real === $protectedReal) {
                continue;
            }
            if (File::delete($pathname)) {
                $pruned[] = $pathname;
            }
        }

        return $pruned;
    }

    /**
     * @param  array<string, mixed>  $options
     * @param  list<string>  $excludeTables
     */
    private function dumpViaSshDocker(
        array $options,
        string $tempPath,
        bool $gzip,
        int $timeout,
        array $excludeTables
    ): int {
        $sshHost = $this->nonEmptyString($options['ssh_host'] ?? null)
            ?? $this->nonEmptyString(config('snapshot.ssh.host'));

        if ($sshHost === null) {
            throw new InvalidArgumentException(
                'Production SSH host is missing. Pass --ssh-host=user@server or set PROD_SSH_HOST in .env.'
            );
        }

        $sshUser = $this->nonEmptyString(config('snapshot.ssh.user'));
        $sshTarget = ($sshUser !== null && ! str_contains($sshHost, '@'))
            ? "{$sshUser}@{$sshHost}"
            : $sshHost;

        $sshPort = $this->resolvePort($options['ssh_port'] ?? config('snapshot.ssh.port', 22), 'ssh-port');
        $sshKey = $this->nonEmptyString($options['ssh_key'] ?? null)
            ?? $this->nonEmptyString(config('snapshot.ssh.identity_file'));

        if ($sshKey !== null && ! is_file($sshKey)) {
            throw new InvalidArgumentException("SSH identity key file [{$sshKey}] does not exist.");
        }

        $service = $this->nonEmptyString($options['service'] ?? null)
            ?? $this->nonEmptyString(config('snapshot.ssh.service'))
            ?? 'mysql';

        if (! in_array($service, ['app', 'mysql'], true)) {
            throw new InvalidArgumentException("Invalid --service [{$service}]. Allowed values: app, mysql.");
        }

        $container = $this->nonEmptyString($options['container'] ?? null)
            ?? $this->nonEmptyString(config('snapshot.ssh.container'));
        $composeProject = $this->nonEmptyString($options['compose_project'] ?? null)
            ?? $this->nonEmptyString(config('snapshot.ssh.compose_project'));
        $composeDir = $this->nonEmptyString($options['compose_dir'] ?? null)
            ?? $this->nonEmptyString(config('snapshot.ssh.compose_dir'));

        $sshBinary = $this->findBinary(null, ['ssh'], 'ssh');
        $remoteScript = $this->buildRemoteDockerDumpScript(
            $service,
            $container,
            $composeProject,
            $composeDir,
            $this->nonEmptyString($options['database'] ?? null),
            $this->nonEmptyString($options['username'] ?? null),
            $this->nonEmptyString($options['host'] ?? null),
            $options['port'] ?? null,
            $excludeTables
        );

        $command = [$sshBinary, '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=15'];
        if ($gzip) {
            $command[] = '-C';
        }
        if ($sshPort !== 22) {
            $command[] = '-p';
            $command[] = (string) $sshPort;
        }
        if ($sshKey !== null) {
            $command[] = '-i';
            $command[] = $sshKey;
        }
        $command[] = $sshTarget;
        $command[] = $remoteScript;

        return $this->runDumpProcessToFile($command, [], $tempPath, $gzip, $timeout, 'SSH/Docker');
    }

    /**
     * @param  array<string, mixed>  $options
     * @param  list<string>  $excludeTables
     */
    private function dumpViaDirectMysql(
        array $options,
        string $tempPath,
        bool $gzip,
        int $timeout,
        array $excludeTables
    ): int {
        $host = $this->nonEmptyString($options['host'] ?? null)
            ?? $this->nonEmptyString(config('snapshot.direct.host'));
        if ($host === null) {
            throw new InvalidArgumentException(
                'Production MySQL host is missing. Pass --host=... or set PROD_DB_HOST in .env.'
            );
        }

        $port = $this->resolvePort($options['port'] ?? config('snapshot.direct.port', 3306), 'port');
        $database = $this->nonEmptyString($options['database'] ?? null)
            ?? $this->nonEmptyString(config('snapshot.direct.database'));
        $username = $this->nonEmptyString($options['username'] ?? null)
            ?? $this->nonEmptyString(config('snapshot.direct.username'));
        $password = $options['password'] ?? config('snapshot.direct.password');
        $password = is_string($password) ? $password : '';

        if ($database === null || $username === null) {
            throw new InvalidArgumentException(
                'Production MySQL database and username are required for direct mode.'
            );
        }

        $binary = $this->findBinary(
            $this->nonEmptyString(config('snapshot.local.mysqldump_binary')),
            ['mysqldump', 'mariadb-dump'],
            'mysqldump'
        );

        $command = [
            $binary,
            '--host='.$host,
            '--port='.$port,
            '--user='.$username,
            '--single-transaction',
            '--quick',
            '--no-tablespaces',
            '--routines',
            '--triggers',
            '--events',
            '--default-character-set=utf8mb4',
        ];

        $sslMode = $this->nonEmptyString(config('snapshot.direct.ssl_mode'));
        if ($sslMode !== null) {
            $command[] = '--ssl-mode='.$sslMode;
        }

        if ($this->isOracleMysqlDumpBinary($binary)) {
            $command[] = '--set-gtid-purged=OFF';
            $command[] = '--column-statistics=0';
        }

        foreach ($excludeTables as $table) {
            $command[] = "--ignore-table={$database}.{$table}";
        }

        $command[] = $database;

        $env = $password !== '' ? ['MYSQL_PWD' => $password] : [];

        return $this->runDumpProcessToFile($command, $env, $tempPath, $gzip, $timeout, 'Direct MySQL');
    }

    /**
     * @param  list<string>  $command
     * @param  array<string, string>  $env
     */
    private function runDumpProcessToFile(
        array $command,
        array $env,
        string $tempPath,
        bool $gzip,
        int $timeout,
        string $contextLabel
    ): int {
        $gzHandle = null;
        $rawHandle = null;
        $writtenBytes = 0;
        $stderrBuffer = '';

        try {
            if ($gzip) {
                $gzHandle = gzopen($tempPath, 'wb6');
                if ($gzHandle === false) {
                    throw new RuntimeException("Unable to open temporary gzip snapshot file [{$tempPath}].");
                }
            } else {
                $rawHandle = fopen($tempPath, 'wb');
                if ($rawHandle === false) {
                    throw new RuntimeException("Unable to open temporary snapshot file [{$tempPath}].");
                }
            }

            $pending = Process::timeout($timeout);
            if ($env !== []) {
                $pending = $pending->env($env);
            }

            $result = $pending->run($command, function (string $type, string $chunk) use (
                $gzip,
                $gzHandle,
                $rawHandle,
                &$writtenBytes,
                &$stderrBuffer
            ): void {
                if ($type === SymfonyProcess::OUT) {
                    if ($chunk !== '') {
                        $writtenBytes += strlen($chunk);
                        $this->writeSnapshotChunk($gzip, $gzHandle, $rawHandle, $chunk);
                    }
                } else {
                    $stderrBuffer .= $chunk;
                }
            });

            if (! $result->successful()) {
                $errorMessage = trim($stderrBuffer !== '' ? $stderrBuffer : $result->errorOutput());
                if ($errorMessage === '') {
                    $errorMessage = trim($result->output());
                }

                throw new RuntimeException(
                    "{$contextLabel} dump failed (exit {$result->exitCode()}): {$errorMessage}"
                );
            }

            // Support Process::fake() in tests where output is returned on ProcessResult without invoking the stream callback.
            if ($writtenBytes === 0 && $result->output() !== '') {
                $fallback = $result->output();
                $writtenBytes = strlen($fallback);
                $this->writeSnapshotChunk($gzip, $gzHandle, $rawHandle, $fallback);
            }

            if ($writtenBytes === 0) {
                $errorMessage = trim($stderrBuffer !== '' ? $stderrBuffer : $result->errorOutput());
                throw new RuntimeException(
                    "{$contextLabel} dump produced an empty output stream."
                    .($errorMessage !== '' ? " Details: {$errorMessage}" : '')
                );
            }

            return $writtenBytes;
        } catch (Throwable $exception) {
            if ($gzHandle !== null) {
                gzclose($gzHandle);
                $gzHandle = null;
            }
            if (is_resource($rawHandle)) {
                fclose($rawHandle);
                $rawHandle = null;
            }
            File::delete($tempPath);

            throw $exception;
        } finally {
            if ($gzHandle !== null) {
                gzclose($gzHandle);
            }
            if (is_resource($rawHandle)) {
                fclose($rawHandle);
            }
        }
    }

    /**
     * @param  resource|null  $gzHandle
     * @param  resource|null  $rawHandle
     */
    private function writeSnapshotChunk(bool $gzip, mixed $gzHandle, mixed $rawHandle, string $chunk): void
    {
        if ($gzip) {
            if ($gzHandle === null || gzwrite($gzHandle, $chunk) === false) {
                throw new RuntimeException('Failed writing compressed chunk to snapshot file.');
            }

            return;
        }

        if (! is_resource($rawHandle) || fwrite($rawHandle, $chunk) === false) {
            throw new RuntimeException('Failed writing SQL chunk to snapshot file.');
        }
    }

    /**
     * @param  list<string>  $excludeTables
     */
    private function buildRemoteDockerDumpScript(
        string $service,
        ?string $container,
        ?string $composeProject,
        ?string $composeDir,
        ?string $overrideDatabase,
        ?string $overrideUsername,
        ?string $overrideHost,
        mixed $overridePort,
        array $excludeTables
    ): string {
        $innerLines = [
            'set -eu',
            'DUMP_BIN="$(command -v mysqldump || command -v mariadb-dump || true)"',
            'if [ -z "$DUMP_BIN" ]; then echo "Neither mariadb-dump nor mysqldump is installed inside the container." >&2; exit 1; fi',
        ];

        $innerLines[] = $overrideDatabase !== null
            ? 'DB_NAME='.$this->escapePosixShellArg($overrideDatabase)
            : 'DB_NAME="${DB_DATABASE:-${MYSQL_DATABASE:-erp_foodlab}}"';

        $innerLines[] = $overrideUsername !== null
            ? 'DB_USER='.$this->escapePosixShellArg($overrideUsername)
            : 'DB_USER="${DB_USERNAME:-${MYSQL_USER:-root}}"';

        $innerLines[] = 'DB_PASS="${DB_PASSWORD:-${MYSQL_PASSWORD:-${MYSQL_ROOT_PASSWORD:-}}}"';

        $innerLines[] = $overrideHost !== null
            ? 'DB_HOST_VAL='.$this->escapePosixShellArg($overrideHost)
            : 'DB_HOST_VAL="${DB_HOST:-127.0.0.1}"';

        if ($overridePort !== null && $overridePort !== '') {
            $portNum = $this->resolvePort($overridePort, 'port');
            $innerLines[] = 'DB_PORT_VAL='.$this->escapePosixShellArg((string) $portNum);
        } else {
            $innerLines[] = 'DB_PORT_VAL="${DB_PORT:-3306}"';
        }

        $innerLines[] = 'if [ -z "$DB_NAME" ] || [ -z "$DB_USER" ]; then echo "Database name or username could not be resolved inside the container." >&2; exit 1; fi';
        $innerLines[] = 'EXTRA_ARGS=""';
        $innerLines[] = 'if "$DUMP_BIN" --help 2>&1 | grep -q -- "--set-gtid-purged"; then EXTRA_ARGS="$EXTRA_ARGS --set-gtid-purged=OFF"; fi';
        $innerLines[] = 'if "$DUMP_BIN" --help 2>&1 | grep -q -- "--column-statistics"; then EXTRA_ARGS="$EXTRA_ARGS --column-statistics=0"; fi';

        if ($excludeTables !== []) {
            $tableList = implode(' ', $excludeTables);
            $innerLines[] = "for TBL in {$tableList}; do EXTRA_ARGS=\"\$EXTRA_ARGS --ignore-table=\${DB_NAME}.\${TBL}\"; done";
        }

        $innerLines[] = 'export MYSQL_PWD="$DB_PASS"';
        $innerLines[] = 'exec "$DUMP_BIN" --host="$DB_HOST_VAL" --port="$DB_PORT_VAL" --user="$DB_USER" --single-transaction --quick --no-tablespaces --routines --triggers --events --default-character-set=utf8mb4 $EXTRA_ARGS "$DB_NAME"';

        $innerScript = implode("\n", $innerLines);
        $escapedInner = $this->escapePosixShellArg($innerScript);

        if ($composeDir !== null) {
            return 'cd '.$this->escapePosixShellArg($composeDir)
                .' && exec docker compose exec -T '.$this->escapePosixShellArg($service)
                ." sh -c {$escapedInner}";
        }

        if ($container !== null) {
            return 'exec docker exec '.$this->escapePosixShellArg($container)." sh -c {$escapedInner}";
        }

        $filters = [
            "--filter 'status=running'",
            '--filter '.$this->escapePosixShellArg("label=com.docker.compose.service={$service}"),
        ];
        if ($composeProject !== null) {
            $filters[] = '--filter '.$this->escapePosixShellArg("label=com.docker.compose.project={$composeProject}");
        }
        $filterStr = implode(' ', $filters);

        return implode("\n", [
            'set -eu',
            "CIDS=\"\$(docker ps {$filterStr} --format '{{.ID}}')\"",
            'COUNT="$(printf \'%s\n\' "$CIDS" | grep -c . || true)"',
            'if [ "$COUNT" -eq 0 ]; then echo '.$this->escapePosixShellArg("No running Docker container found for service [{$service}]. Pass --container=, --compose-project=, or --compose-dir=.").' >&2; exit 1; fi',
            'if [ "$COUNT" -gt 1 ]; then',
            '  echo '.$this->escapePosixShellArg("Multiple running Docker containers matched service [{$service}]. Specify --container= or --compose-project=:").' >&2',
            "  docker ps {$filterStr} --format '  {{.Names}} (project={{.Label \"com.docker.compose.project\"}})' >&2",
            '  exit 1',
            'fi',
            'CID="$(printf \'%s\n\' "$CIDS" | head -n 1)"',
            "exec docker exec \"\$CID\" sh -c {$escapedInner}",
        ]);
    }

    /**
     * @return Generator<int, string>
     */
    private function streamGzippedFile(string $filePath): Generator
    {
        $gz = gzopen($filePath, 'rb');
        if ($gz === false) {
            throw new RuntimeException("Unable to open gzipped snapshot [{$filePath}].");
        }

        try {
            while (! gzeof($gz)) {
                $chunk = gzread($gz, 65536);
                if ($chunk === false) {
                    throw new RuntimeException("Failed reading gzipped snapshot [{$filePath}].");
                }
                if ($chunk !== '') {
                    yield $chunk;
                }
            }
        } finally {
            gzclose($gz);
        }
    }

    private function isGzipFile(string $filePath): bool
    {
        $handle = fopen($filePath, 'rb');
        if ($handle !== false) {
            try {
                $magic = fread($handle, 2);
                if ($magic === "\x1f\x8b") {
                    return true;
                }
            } finally {
                fclose($handle);
            }
        }

        return str_ends_with(strtolower($filePath), '.gz');
    }

    private function isOracleMysqlDumpBinary(string $binary): bool
    {
        $base = strtolower(basename($binary));
        if (str_contains($base, 'mariadb')) {
            return false;
        }

        try {
            $result = Process::timeout(5)->run([$binary, '--version']);
            $versionOutput = strtolower($result->output().' '.$result->errorOutput());

            if ($versionOutput !== '' && str_contains($versionOutput, 'mariadb')) {
                return false;
            }
        } catch (Throwable) {
            return false;
        }

        return true;
    }

    /**
     * @param  list<string>  $candidates
     */
    private function findBinary(?string $configuredPath, array $candidates, string $label): string
    {
        if ($configuredPath !== null) {
            if (is_file($configuredPath)) {
                return $configuredPath;
            }

            $finder = new ExecutableFinder;
            $found = $finder->find($configuredPath);
            if ($found !== null) {
                return $found;
            }

            throw new RuntimeException("Configured [{$label}] binary [{$configuredPath}] was not found.");
        }

        $finder = new ExecutableFinder;
        foreach ($candidates as $candidate) {
            $found = $finder->find($candidate);
            if ($found !== null) {
                return $found;
            }
        }

        return $candidates[0];
    }

    /**
     * @param  array<string, mixed>  $options
     */
    private function resolveMode(array $options): string
    {
        $mode = $this->nonEmptyString($options['mode'] ?? null)
            ?? $this->nonEmptyString(config('snapshot.default_mode'))
            ?? 'auto';

        if (! in_array($mode, ['auto', 'ssh-docker', 'direct'], true)) {
            throw new InvalidArgumentException("Invalid snapshot mode [{$mode}]. Allowed values: auto, ssh-docker, direct.");
        }

        if ($mode !== 'auto') {
            return $mode;
        }

        if ($this->nonEmptyString($options['ssh_host'] ?? null) !== null) {
            return 'ssh-docker';
        }

        if (
            $this->nonEmptyString($options['host'] ?? null) !== null
            && $this->nonEmptyString($options['container'] ?? null) === null
            && $this->nonEmptyString($options['compose_project'] ?? null) === null
            && $this->nonEmptyString($options['compose_dir'] ?? null) === null
        ) {
            return 'direct';
        }

        if ($this->nonEmptyString(config('snapshot.ssh.host')) !== null) {
            return 'ssh-docker';
        }

        if ($this->nonEmptyString(config('snapshot.direct.host')) !== null) {
            return 'direct';
        }

        throw new InvalidArgumentException(
            'Could not auto-detect production snapshot mode. Configure PROD_SSH_HOST (for SSH+Docker) or PROD_DB_HOST (for direct MySQL), or pass --mode= with connection options.'
        );
    }

    /**
     * @param  array<string, mixed>  $options
     */
    private function resolveGzipOption(array $options): bool
    {
        if ((bool) ($options['no_gzip'] ?? false)) {
            return false;
        }

        $explicitOutput = $this->nonEmptyString($options['output'] ?? null);
        if ($explicitOutput !== null) {
            $lower = strtolower($explicitOutput);
            if (str_ends_with($lower, '.sql.gz') || str_ends_with($lower, '.gz')) {
                return true;
            }
            if (str_ends_with($lower, '.sql')) {
                return false;
            }
        }

        return (bool) config('snapshot.gzip', true);
    }

    /**
     * @param  array<string, mixed>  $options
     */
    private function resolveDatabaseLabel(string $mode, array $options): string
    {
        $fromOption = $this->nonEmptyString($options['database'] ?? null);
        if ($fromOption !== null) {
            return $fromOption;
        }

        if ($mode === 'direct') {
            return $this->nonEmptyString(config('snapshot.direct.database')) ?? 'erp_foodlab';
        }

        return $this->nonEmptyString(config('snapshot.direct.database'))
            ?? $this->nonEmptyString((string) config('database.connections.mysql.database'))
            ?? 'erp_foodlab';
    }

    private function resolveOutputPath(
        mixed $explicitOutput,
        string $storageDir,
        string $databaseLabel,
        bool $gzip
    ): string {
        $custom = $this->nonEmptyString($explicitOutput);
        if ($custom !== null) {
            return $custom;
        }

        $safeDb = trim((string) preg_replace('/[^A-Za-z0-9_-]+/', '_', $databaseLabel), '_');
        if ($safeDb === '') {
            $safeDb = 'database';
        }

        $extension = $gzip ? 'sql.gz' : 'sql';
        $filename = sprintf('prod_%s_%s.%s', $safeDb, now()->format('Y-m-d_His'), $extension);

        return $storageDir.DIRECTORY_SEPARATOR.$filename;
    }

    /**
     * @return list<string>
     */
    private function resolveExcludeTables(mixed $optionValue): array
    {
        $raw = [];
        if (is_array($optionValue) && $optionValue !== []) {
            $raw = $optionValue;
        } elseif (is_string($optionValue) && trim($optionValue) !== '') {
            $raw = explode(',', $optionValue);
        } else {
            $configured = config('snapshot.exclude_tables', []);
            $raw = is_array($configured) ? $configured : [];
        }

        $tables = [];
        foreach ($raw as $entry) {
            foreach (explode(',', (string) $entry) as $part) {
                $table = trim($part);
                if ($table === '') {
                    continue;
                }
                if (preg_match('/^[A-Za-z0-9_]+$/', $table) !== 1) {
                    throw new InvalidArgumentException("Invalid table name [{$table}] in --exclude-table.");
                }
                $tables[] = $table;
            }
        }

        return array_values(array_unique($tables));
    }

    private function resolveNonNegativeInt(mixed $value, string $optionName): int
    {
        if (is_int($value)) {
            $intVal = $value;
        } elseif (is_string($value) && preg_match('/^\d+$/', trim($value)) === 1) {
            $intVal = (int) trim($value);
        } else {
            throw new InvalidArgumentException("Option --{$optionName} must be a non-negative integer.");
        }

        if ($intVal < 0) {
            throw new InvalidArgumentException("Option --{$optionName} must be >= 0.");
        }

        return $intVal;
    }

    private function resolvePort(mixed $value, string $optionName): int
    {
        $port = is_int($value) ? $value : (int) $value;
        if ($port < 1 || $port > 65535) {
            throw new InvalidArgumentException("Option --{$optionName} must be between 1 and 65535.");
        }

        return $port;
    }

    private function resolveTimeout(mixed $value): int
    {
        $raw = $value ?? config('snapshot.timeout_seconds', 300);
        $timeout = is_int($raw) ? $raw : (int) $raw;
        if ($timeout < 10) {
            throw new InvalidArgumentException('Option --timeout must be at least 10 seconds.');
        }

        return $timeout;
    }

    private function nonEmptyString(mixed $value): ?string
    {
        if (! is_string($value)) {
            return null;
        }

        $trimmed = trim($value);

        return $trimmed !== '' ? $trimmed : null;
    }

    private function escapePosixShellArg(string $value): string
    {
        return "'".str_replace("'", "'\"'\"'", $value)."'";
    }

    private function normalizePath(string $path): string
    {
        return str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $path);
    }
}
