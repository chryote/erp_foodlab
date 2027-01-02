<?php

namespace App\Console\Commands;

use App\Services\PosSyncService;
use Illuminate\Console\Command;

class SyncMasterDataToPosCommand extends Command
{
    protected $signature = 'pos:sync-master-data {--sync : Send the full master-data snapshot immediately instead of queueing}';

    protected $description = 'Push all Company, Outlet, and Employee master data from ERP to POS.';

    public function handle(PosSyncService $posSync): int
    {
        if (! $posSync->isEnabled()) {
            $this->warn('POS sync is disabled or missing URL/secret configuration.');

            return self::SUCCESS;
        }

        $counts = $this->option('sync')
            ? $posSync->pushSnapshot()
            : $posSync->queueSnapshot();

        $mode = $this->option('sync') ? 'pushed' : 'queued';

        $this->info(sprintf(
            'POS master-data snapshot %s (%d companies, %d brands, %d outlets, %d employees).',
            $mode,
            $counts['companies'],
            $counts['brands'],
            $counts['outlets'],
            $counts['employees'],
        ));

        return self::SUCCESS;
    }
}
