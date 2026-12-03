<?php

namespace App\Enums;

use App\Enums\Concerns\HasEnumHelpers;

/**
 * Direction of a WhatsApp message relative to the ERP system.
 */
enum WhatsAppMessageDirection: string
{
    use HasEnumHelpers;

    case Outbound = 'outbound';
    case Inbound = 'inbound';

    public function nama(): string
    {
        return match ($this) {
            self::Outbound => 'Keluar',
            self::Inbound => 'Masuk',
        };
    }
}
