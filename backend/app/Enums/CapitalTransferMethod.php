<?php

namespace App\Enums;

use App\Enums\Concerns\HasEnumHelpers;

/**
 * Payment method enum for stakeholder capital transfer notes.
 */
enum CapitalTransferMethod: string
{
    use HasEnumHelpers;

    case Transfer = 'Transfer';
    case Tunai = 'Tunai';

    /**
     * Human-readable Indonesian display name.
     */
    public function nama(): string
    {
        return match ($this) {
            self::Transfer => 'Transfer Bank',
            self::Tunai => 'Tunai',
        };
    }
}
