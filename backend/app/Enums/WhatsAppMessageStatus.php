<?php

namespace App\Enums;

use App\Enums\Concerns\HasEnumHelpers;

/**
 * Delivery and processing lifecycle of a WhatsApp Cloud API message.
 */
enum WhatsAppMessageStatus: string
{
    use HasEnumHelpers;

    case Queued = 'queued';
    case Sent = 'sent';
    case Delivered = 'delivered';
    case Read = 'read';
    case Received = 'received';
    case Failed = 'failed';

    public function nama(): string
    {
        return match ($this) {
            self::Queued => 'Dalam Antrean',
            self::Sent => 'Terkirim',
            self::Delivered => 'Diterima Perangkat',
            self::Read => 'Dibaca',
            self::Received => 'Pesan Masuk',
            self::Failed => 'Gagal',
        };
    }
}
