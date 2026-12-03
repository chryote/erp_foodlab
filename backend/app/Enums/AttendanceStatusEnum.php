<?php

namespace App\Enums;

use App\Enums\Concerns\HasEnumHelpers;

/**
 * Status enum for employee daily attendance records.
 */
enum AttendanceStatusEnum: string
{
    use HasEnumHelpers;

    case PRESENT = 'present';
    case LATE = 'late';
    case ABSENT = 'absent';
    case PAID_LEAVE = 'paid_leave';
    case LEAVE = 'leave';
    case SICK = 'sick';
    case HOLIDAY = 'holiday';
    case OVERTIME = 'overtime';

    /**
     * Human-readable Indonesian display name.
     */
    public function nama(): string
    {
        return match ($this) {
            self::PRESENT => 'Hadir',
            self::LATE => 'Terlambat',
            self::ABSENT => 'Alpa',
            self::PAID_LEAVE => 'Cuti',
            self::LEAVE => 'Izin',
            self::SICK => 'Sakit',
            self::HOLIDAY => 'Libur',
            self::OVERTIME => 'Lembur',
        };
    }

    /**
     * Attendance status values that count toward regular scheduled working days.
     *
     * @return list<string>
     */
    public static function workingDayValues(): array
    {
        return [
            self::PRESENT->value,
            self::LATE->value,
            self::OVERTIME->value,
            self::PAID_LEAVE->value,
        ];
    }
}
