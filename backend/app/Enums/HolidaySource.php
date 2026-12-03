<?php

namespace App\Enums;

use App\Enums\Concerns\HasEnumHelpers;

/**
 * Origin of a national public holiday record.
 */
enum HolidaySource: string
{
    use HasEnumHelpers;

    case MANUAL = 'manual';
    case GOOGLE_CALENDAR = 'google_calendar';

    /**
     * Human-readable Indonesian display name.
     */
    public function nama(): string
    {
        return match ($this) {
            self::MANUAL => 'Input Manual',
            self::GOOGLE_CALENDAR => 'Google Calendar',
        };
    }
}
