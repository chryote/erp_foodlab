<?php

namespace App\Jobs;

use App\Enums\WhatsAppMessageStatus;
use App\Models\WhatsAppMessage;
use App\Services\WhatsApp\WhatsAppService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class SendWhatsAppMessageJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public function __construct(
        public readonly int $whatsAppMessageId,
    ) {}

    public function handle(WhatsAppService $whatsAppService): void
    {
        $message = WhatsAppMessage::query()->find($this->whatsAppMessageId);
        if ($message === null || $message->status !== WhatsAppMessageStatus::Queued) {
            return;
        }

        $whatsAppService->dispatchMessage($message, throwOnApiError: false);
    }
}
