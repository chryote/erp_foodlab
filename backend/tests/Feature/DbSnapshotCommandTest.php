<?php

use Illuminate\Process\PendingProcess;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;

describe('Database Snapshot & Local Import Artisan Commands', function () {
    beforeEach(function () {
        $this->snapshotDir = storage_path('framework/testing/snapshots_'.Str::random(8));
        File::ensureDirectoryExists($this->snapshotDir);

        config([
            'snapshot.storage_path' => $this->snapshotDir,
            'snapshot.default_mode' => 'auto',
            'snapshot.gzip' => true,
            'snapshot.keep' => 0,
            'snapshot.timeout_seconds' => 120,
            'snapshot.exclude_tables' => [],
            'snapshot.ssh' => [
                'host' => null,
                'user' => null,
                'port' => 22,
                'identity_file' => null,
                'service' => 'mysql',
                'container' => null,
                'compose_project' => null,
                'compose_dir' => null,
            ],
            'snapshot.direct' => [
                'host' => null,
                'port' => 3306,
                'database' => 'erp_foodlab_prod',
                'username' => 'foodlab_prod',
                'password' => null,
                'ssl_mode' => null,
            ],
            'snapshot.local' => [
                'connection' => 'mysql',
                'host' => null,
                'port' => null,
                'database' => null,
                'username' => null,
                'password' => null,
                'mysql_binary' => null,
                'mysqldump_binary' => null,
            ],
        ]);
    });

    afterEach(function () {
        if (isset($this->snapshotDir) && is_dir($this->snapshotDir)) {
            File::deleteDirectory($this->snapshotDir);
        }
    });

    it('captures a gzip-compressed production snapshot via SSH + Docker mode', function () {
        $sampleSql = "-- MySQL dump\nCREATE TABLE `companies` (`id` bigint unsigned NOT NULL);\nINSERT INTO `companies` VALUES (1);\n";
        $sshKeyPath = $this->snapshotDir.DIRECTORY_SEPARATOR.'id_ed25519';
        File::put($sshKeyPath, "dummy-key\n");

        config([
            'snapshot.ssh.host' => '203.0.113.10',
            'snapshot.ssh.user' => 'deploy',
            'snapshot.ssh.port' => 2222,
            'snapshot.ssh.identity_file' => $sshKeyPath,
            'snapshot.ssh.compose_project' => 'coolify-erp',
        ]);

        $capturedCommand = null;
        Process::fake(function (PendingProcess $process) use (&$capturedCommand, $sampleSql) {
            $capturedCommand = $process->command;

            return Process::result(output: $sampleSql, exitCode: 0);
        });

        $this->artisan('db:snapshot-prod', [
            '--exclude-table' => ['sessions', 'jobs'],
        ])->assertExitCode(0);

        expect($capturedCommand)->toBeArray();
        expect($capturedCommand)->toContain('-C', '-p', '2222', '-i', $sshKeyPath, 'deploy@203.0.113.10');

        $remoteScript = end($capturedCommand);
        expect($remoteScript)
            ->toContain('com.docker.compose.service=mysql')
            ->toContain('com.docker.compose.project=coolify-erp')
            ->toContain('--single-transaction')
            ->toContain('--no-tablespaces')
            ->toContain('--ignore-table=${DB_NAME}.${TBL}')
            ->toContain('for TBL in sessions jobs;');

        $files = array_values(array_filter(
            File::files($this->snapshotDir),
            fn (SplFileInfo $file) => str_ends_with($file->getFilename(), '.sql.gz')
        ));

        expect($files)->toHaveCount(1);
        expect($files[0]->getFilename())->toStartWith('prod_');

        $decompressed = gzdecode(File::get($files[0]->getPathname()));
        expect($decompressed)->toBe($sampleSql);
    });

    it('captures an uncompressed snapshot via direct MySQL mode without leaking password in CLI args', function () {
        $sampleSql = "-- Direct dump\nSELECT 1;\n";

        config([
            'snapshot.direct.host' => '10.10.0.5',
            'snapshot.direct.port' => 3307,
            'snapshot.direct.database' => 'erp_foodlab_prod',
            'snapshot.direct.username' => 'backup_user',
            'snapshot.direct.password' => 'super_secret_pw',
            'snapshot.direct.ssl_mode' => 'REQUIRED',
        ]);

        $dumpCommand = null;
        $dumpEnv = null;

        Process::fake(function (PendingProcess $process) use (&$dumpCommand, &$dumpEnv, $sampleSql) {
            $cmd = $process->command;
            if (is_array($cmd) && in_array('--version', $cmd, true)) {
                return Process::result(output: 'mysqldump  Ver 8.0.40 for Linux', exitCode: 0);
            }

            $dumpCommand = $cmd;
            $dumpEnv = $process->environment;

            return Process::result(output: $sampleSql, exitCode: 0);
        });

        $this->artisan('db:snapshot-prod', [
            '--no-gzip' => true,
            '--exclude-table' => ['failed_jobs'],
        ])->assertExitCode(0);

        expect($dumpEnv)->toBe(['MYSQL_PWD' => 'super_secret_pw']);
        expect($dumpCommand)
            ->toContain('--host=10.10.0.5')
            ->toContain('--port=3307')
            ->toContain('--user=backup_user')
            ->toContain('--ssl-mode=REQUIRED')
            ->toContain('--set-gtid-purged=OFF')
            ->toContain('--column-statistics=0')
            ->toContain('--ignore-table=erp_foodlab_prod.failed_jobs')
            ->toContain('erp_foodlab_prod');

        foreach ($dumpCommand as $arg) {
            expect((string) $arg)->not->toContain('super_secret_pw');
        }

        $files = array_values(array_filter(
            File::files($this->snapshotDir),
            fn (SplFileInfo $file) => str_ends_with($file->getFilename(), '.sql')
        ));

        expect($files)->toHaveCount(1);
        expect(File::get($files[0]->getPathname()))->toBe($sampleSql);
    });

    it('cleans up temporary .part files when the dump command fails', function () {
        config(['snapshot.ssh.host' => 'root@203.0.113.10']);

        Process::fake([
            '*' => Process::result(errorOutput: 'Permission denied (publickey).', exitCode: 255),
        ]);

        $this->artisan('db:snapshot-prod')
            ->expectsOutputToContain('Permission denied (publickey).')
            ->assertExitCode(1);

        expect(File::files($this->snapshotDir))->toBe([]);
    });

    it('prunes old prod snapshots according to --keep while leaving unrelated files intact', function () {
        File::put($this->snapshotDir.'/notes.sql', 'keep-me');
        $oldOne = $this->snapshotDir.'/prod_erp_foodlab_2026-01-01_000001.sql.gz';
        $oldTwo = $this->snapshotDir.'/prod_erp_foodlab_2026-01-02_000001.sql.gz';
        $oldThree = $this->snapshotDir.'/prod_erp_foodlab_2026-01-03_000001.sql.gz';
        File::put($oldOne, gzencode('1'));
        File::put($oldTwo, gzencode('2'));
        File::put($oldThree, gzencode('3'));
        touch($oldOne, time() - 300);
        touch($oldTwo, time() - 200);
        touch($oldThree, time() - 100);

        config(['snapshot.ssh.host' => 'root@203.0.113.10']);

        Process::fake([
            '*' => Process::result(output: "-- fresh dump\n", exitCode: 0),
        ]);

        $this->artisan('db:snapshot-prod', ['--keep' => 2])
            ->assertExitCode(0);

        expect(is_file($this->snapshotDir.'/notes.sql'))->toBeTrue();
        expect(is_file($oldOne))->toBeFalse();
        expect(is_file($oldTwo))->toBeFalse();
        expect(is_file($oldThree))->toBeTrue();

        $prodFiles = array_filter(
            File::files($this->snapshotDir),
            fn (SplFileInfo $file) => str_starts_with($file->getFilename(), 'prod_')
        );
        expect($prodFiles)->toHaveCount(2);
    });

    it('auto-detects ssh-docker and direct modes from CLI flags without env configuration', function () {
        Process::fake(function (PendingProcess $process) {
            $cmd = $process->command;
            if (is_array($cmd) && in_array('--version', $cmd, true)) {
                return Process::result(output: 'mysqldump  Ver 8.0.40 for Linux', exitCode: 0);
            }

            return Process::result(output: "-- cli detected\n", exitCode: 0);
        });

        $this->artisan('db:snapshot-prod', [
            '--ssh-host' => 'root@148.230.99.136',
            '--compose-project' => 'xwizeyhsbjlivtfrmnvrkt2j',
        ])->assertExitCode(0);

        Process::assertRan(fn (PendingProcess $p) => is_array($p->command)
            && str_starts_with(basename((string) $p->command[0]), 'ssh')
            && in_array('root@148.230.99.136', $p->command, true));

        $this->artisan('db:snapshot-prod', [
            '--host' => '10.0.0.12',
            '--database' => 'erp_foodlab',
            '--username' => 'foodlab',
        ])->assertExitCode(0);

        Process::assertRan(fn (PendingProcess $p) => is_array($p->command)
            && in_array('--host=10.0.0.12', $p->command, true));
    });

    it('rejects invalid table names in --exclude-table and missing configuration', function () {
        $this->artisan('db:snapshot-prod')
            ->expectsOutputToContain('Could not auto-detect production snapshot mode')
            ->assertExitCode(1);

        config(['snapshot.ssh.host' => 'root@203.0.113.10']);

        $this->artisan('db:snapshot-prod', [
            '--exclude-table' => ['sessions; rm -rf /'],
        ])
            ->expectsOutputToContain('Invalid table name')
            ->assertExitCode(1);
    });

    it('captures gzipped snapshot and auto-imports decompressed SQL into local MySQL with --import --force', function () {
        $sampleSql = "-- Prod snapshot\nCREATE TABLE `items` (`id` bigint);\nINSERT INTO `items` VALUES (42);\n";

        config([
            'snapshot.ssh.host' => 'root@203.0.113.10',
            'snapshot.local.connection' => 'mysql',
            'database.connections.mysql' => [
                'driver' => 'mysql',
                'host' => 'mysql',
                'port' => 3306,
                'database' => 'erp_foodlab',
                'username' => 'foodlab',
                'password' => 'secret',
                'charset' => 'utf8mb4',
            ],
        ]);

        $importCommand = null;
        $importEnv = null;
        $importedSql = null;

        Process::fake(function (PendingProcess $process) use ($sampleSql, &$importCommand, &$importEnv, &$importedSql) {
            $cmd = $process->command;
            $first = is_array($cmd) ? basename((string) ($cmd[0] ?? '')) : '';

            if (str_starts_with($first, 'ssh')) {
                return Process::result(output: $sampleSql, exitCode: 0);
            }

            $importCommand = $cmd;
            $importEnv = $process->environment;
            $importedSql = $process->input instanceof Traversable
                ? implode('', iterator_to_array($process->input))
                : (string) $process->input;

            return Process::result(output: '', exitCode: 0);
        });

        $this->artisan('db:snapshot-prod', [
            '--import' => true,
            '--force' => true,
            '--local-host' => '127.0.0.1',
            '--local-port' => '3308',
        ])
            ->expectsOutputToContain('Local database [erp_foodlab] imported successfully')
            ->assertExitCode(0);

        expect($importEnv)->toBe(['MYSQL_PWD' => 'secret']);
        expect($importCommand)
            ->toContain('--host=127.0.0.1')
            ->toContain('--port=3308')
            ->toContain('--user=foodlab')
            ->toContain('erp_foodlab');
        expect($importedSql)->toBe($sampleSql);
    });

    it('skips local import when interactive confirmation is declined', function () {
        config([
            'snapshot.ssh.host' => 'root@203.0.113.10',
            'snapshot.local.connection' => 'mysql',
            'database.connections.mysql' => [
                'driver' => 'mysql',
                'host' => '127.0.0.1',
                'port' => 3306,
                'database' => 'erp_foodlab',
                'username' => 'foodlab',
                'password' => 'secret',
            ],
        ]);

        Process::fake([
            '*' => Process::result(output: "-- sql\n", exitCode: 0),
        ]);

        $this->artisan('db:snapshot-prod', ['--import' => true])
            ->expectsConfirmation(
                'Import snapshot into local database [erp_foodlab] on [127.0.0.1:3306] (connection: mysql)? Existing tables and data will be overwritten.',
                'no'
            )
            ->expectsOutputToContain('Local import skipped')
            ->assertExitCode(0);

        Process::assertRan(fn (PendingProcess $p) => is_array($p->command) && str_starts_with(basename((string) $p->command[0]), 'ssh'));
        Process::assertNotRan(fn (PendingProcess $p) => is_array($p->command) && str_contains(basename((string) $p->command[0]), 'mysql'));
    });

    it('imports the latest snapshot via db:snapshot-import and enforces safety guards', function () {
        $older = $this->snapshotDir.'/prod_erp_foodlab_2026-01-01_000001.sql.gz';
        $newer = $this->snapshotDir.'/prod_erp_foodlab_2026-01-02_000001.sql.gz';
        File::put($older, gzencode("-- older\n"));
        File::put($newer, gzencode("-- newer\n"));
        touch($older, time() - 100);
        touch($newer, time() - 10);

        config([
            'snapshot.local.connection' => 'mysql',
            'database.connections.mysql' => [
                'driver' => 'mysql',
                'host' => '127.0.0.1',
                'port' => 3306,
                'database' => 'erp_foodlab',
                'username' => 'foodlab',
                'password' => 'secret',
            ],
        ]);

        $importedSql = null;
        Process::fake(function (PendingProcess $process) use (&$importedSql) {
            $importedSql = $process->input instanceof Traversable
                ? implode('', iterator_to_array($process->input))
                : (string) $process->input;

            return Process::result(output: '', exitCode: 0);
        });

        $this->artisan('db:snapshot-import', ['--force' => true])
            ->expectsOutputToContain('Local database [erp_foodlab] imported successfully')
            ->assertExitCode(0);

        expect($importedSql)->toBe("-- newer\n");

        // Override local username, empty password, and database (e.g. Laragon root without password)
        $overrideCmd = null;
        $overrideEnv = null;
        Process::fake(function (PendingProcess $process) use (&$overrideCmd, &$overrideEnv) {
            $overrideCmd = $process->command;
            $overrideEnv = $process->environment;

            return Process::result(output: '', exitCode: 0);
        });

        $this->artisan('db:snapshot-import', [
            '--local-host' => '127.0.0.1',
            '--local-username' => 'root',
            '--local-password' => '',
            '--local-database' => 'erp_foodlab_local',
            '--force' => true,
        ])
            ->expectsOutputToContain('Local database [erp_foodlab_local] imported successfully')
            ->assertExitCode(0);

        expect($overrideEnv)->toBe([]);
        expect($overrideCmd)
            ->toContain('--user=root')
            ->toContain('erp_foodlab_local');

        // Safety guard: refuse if local target matches configured production direct DB
        config([
            'snapshot.direct.host' => '127.0.0.1',
            'snapshot.direct.port' => 3306,
            'snapshot.direct.database' => 'erp_foodlab',
        ]);

        $this->artisan('db:snapshot-import', ['--force' => true])
            ->expectsOutputToContain('Safety check failed')
            ->assertExitCode(1);

        // Safety guard: refuse when APP_ENV is production
        $originalEnv = app()->environment();
        app()['env'] = 'production';
        try {
            $this->artisan('db:snapshot-import', ['--force' => true])
                ->expectsOutputToContain('Refusing to import a database snapshot while APP_ENV is [production]')
                ->assertExitCode(1);
        } finally {
            app()['env'] = $originalEnv;
        }
    });
});
