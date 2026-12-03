<?php

namespace App\Models;

use App\Enums\ShiftStatusEnum;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class EmployeeShift extends Model
{
    use HasFactory, SoftDeletes;

    /**
     * Default ISO-8601 working weekdays (1 = Monday .. 6 = Saturday).
     *
     * @var list<int>
     */
    public const DEFAULT_WORK_DAYS = [1, 2, 3, 4, 5, 6];

    protected $table = 'employee_shifts';

    protected $fillable = [
        'company_id',
        'code',
        'name',
        'start_time',
        'end_time',
        'break_minutes',
        'grace_period_minutes',
        'is_overnight',
        'work_days',
        'saturday_start_time',
        'saturday_end_time',
        'status',
        'description',
    ];

    protected $hidden = [
        'active_flag',
    ];

    protected function casts(): array
    {
        return [
            'company_id' => 'integer',
            'break_minutes' => 'integer',
            'grace_period_minutes' => 'integer',
            'is_overnight' => 'boolean',
            'work_days' => 'array',
            'status' => ShiftStatusEnum::class,
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (EmployeeShift $shift): void {
            $shift->work_days = self::normalizeWorkDays($shift->work_days);

            if (! in_array(6, $shift->work_days, true)) {
                $shift->saturday_start_time = null;
                $shift->saturday_end_time = null;
            }
        });
    }

    /**
     * @param  array<int, mixed>|null  $workDays
     * @return list<int>
     */
    public static function normalizeWorkDays(?array $workDays): array
    {
        if (! is_array($workDays) || $workDays === []) {
            return self::DEFAULT_WORK_DAYS;
        }

        $normalized = [];
        foreach ($workDays as $day) {
            if (! is_numeric($day)) {
                continue;
            }
            $dayInt = (int) $day;
            if ($dayInt >= 1 && $dayInt <= 7) {
                $normalized[$dayInt] = $dayInt;
            }
        }

        if ($normalized === []) {
            return self::DEFAULT_WORK_DAYS;
        }

        ksort($normalized);

        return array_values($normalized);
    }

    /**
     * @return list<int>
     */
    public function effectiveWorkDays(): array
    {
        return self::normalizeWorkDays($this->work_days);
    }

    public function worksOnDayOfWeek(int $isoDayOfWeek): bool
    {
        return in_array($isoDayOfWeek, $this->effectiveWorkDays(), true);
    }

    /**
     * Resolve the start and end time strings for a specific calendar date.
     *
     * @return array{start_time: string, end_time: string}
     */
    public function timeWindowForDate(CarbonInterface $date): array
    {
        if (
            $date->dayOfWeekIso === 6
            && $this->saturday_start_time !== null
            && $this->saturday_end_time !== null
        ) {
            return [
                'start_time' => $this->saturday_start_time,
                'end_time' => $this->saturday_end_time,
            ];
        }

        return [
            'start_time' => (string) $this->start_time,
            'end_time' => (string) $this->end_time,
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function employeeAttendances(): HasMany
    {
        return $this->hasMany(EmployeeAttendance::class);
    }

    public function employeeShiftAssignments(): HasMany
    {
        return $this->hasMany(EmployeeShiftAssignment::class);
    }
}
