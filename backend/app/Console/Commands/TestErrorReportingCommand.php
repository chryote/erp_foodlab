<?php

namespace App\Console\Commands;

use App\Services\DiscordErrorReporterService;
use Illuminate\Console\Command;

class TestErrorReportingCommand extends Command
{
    protected $signature = 'error-reporting:test {--message= : Optional custom message for the test Discord alert}';

    protected $description = 'Send a sample human + agentic-coder diagnostic alert to the configured Discord error webhook';

    public function handle(DiscordErrorReporterService $reporter): int
    {
        $webhookUrl = config('error_reporting.webhook_url');
        if (! is_string($webhookUrl) || trim($webhookUrl) === '') {
            $this->error('DISCORD_ERROR_WEBHOOK_URL is not configured.');

            return self::FAILURE;
        }

        $customMessage = $this->option('message');
        $sent = $reporter->sendTestAlert(is_string($customMessage) && $customMessage !== '' ? $customMessage : null);

        if (! $sent) {
            $this->error('Failed to deliver test alert to Discord webhook.');

            return self::FAILURE;
        }

        $this->info('Test error alert delivered to Discord webhook.');

        return self::SUCCESS;
    }
}
