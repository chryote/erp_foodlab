<?php

namespace App\Jobs;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\Http;
use Throwable;

class SendDiscordErrorReportJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable;

    public int $tries = 2;

    public int $timeout = 5;

    /**
     * @param  array<string, mixed>  $payload
     */
    public function __construct(
        public readonly array $payload,
        public readonly string $webhookUrl,
        public readonly int $timeoutSeconds = 3,
    ) {}

    public function handle(): void
    {
        try {
            Http::timeout($this->timeoutSeconds)
                ->acceptJson()
                ->asJson()
                ->post($this->webhookUrl, $this->payload);
        } catch (Throwable) {
            // Never fail loudly or re-report from the error reporter itself.
        }
    }
}
