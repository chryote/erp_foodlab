<?php

namespace App\Enums;

use App\Enums\Concerns\HasEnumHelpers;

/**
 * Classification enum for Indonesian regencies (Kabupaten) and cities (Kota).
 */
enum KabupatenKotaType: string
{
    use HasEnumHelpers;

    case Kabupaten = 'Kabupaten';
    case Kota = 'Kota';

    /**
     * Human-readable Indonesian display name.
     */
    public function nama(): string
    {
        return match ($this) {
            self::Kabupaten => 'Kabupaten',
            self::Kota => 'Kota',
        };
    }
}
