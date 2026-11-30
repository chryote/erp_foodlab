<?php

namespace App\Enums;

use App\Enums\Concerns\HasEnumHelpers;

/**
 * Payment type classification for CMO payment packets.
 */
enum PaymentType: string
{
    use HasEnumHelpers;

    case Dp = 'DP';
    case Pelunasan = 'Pelunasan';
    case LangsungLunas = 'Langsung Lunas';

    /**
     * Human-readable Indonesian display name.
     */
    public function nama(): string
    {
        return match ($this) {
            self::Dp => 'DP',
            self::Pelunasan => 'Pelunasan',
            self::LangsungLunas => 'Langsung Lunas',
        };
    }
}
