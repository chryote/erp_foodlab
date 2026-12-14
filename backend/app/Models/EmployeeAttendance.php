<?php

namespace App\Models;

use App\Enums\AttendanceStatusEnum;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class EmployeeAttendance extends Model
{
    use HasFactory, SoftDeletes;

    /**
     * Maximum elapsed hours from clock_in_at within which a next-day scan
     * closes an open attendance record as an overnight clock-out.
     */
    public const MAX_OVERNIGHT_SCAN_HOURS = 12;

    protected $table = 'employee_attendances';

    protected $fillable = [
        'company_id',
        'employee_id',
        'employee_shift_id',
        'attendance_date',
        'clock_in_at',
        'clock_out_at',
        'late_minutes',
        'overtime_minutes',
        'status',
        'notes',
    ];

    protected $hidden = [
        'active_flag',
    ];

    protected function casts(): array
    {
        return [
            'company_id' => 'integer',
            'employee_id' => 'integer',
            'employee_shift_id' => 'integer',
            'attendance_date' => 'date:Y-m-d',
            'clock_in_at' => 'datetime',
            'clock_out_at' => 'datetime',
            'late_minutes' => 'integer',
            'overtime_minutes' => 'integer',
            'status' => AttendanceStatusEnum::class,
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    public function employeeShift(): BelongsTo
    {
        return $this->belongsTo(EmployeeShift::class);
    }

    /**
     * Determine whether the employee clocked in without clocking out within the overnight scan window.
     */
    public function isMissingClockOut(?CarbonInterface $referenceTime = null): bool
    {
        if ($this->clock_in_at === null || $this->clock_out_at !== null) {
            return false;
        }

        $timezone = config('app.timezone', 'UTC');
        $now = ($referenceTime ?? CarbonImmutable::now($timezone))->setTimezone($timezone);
        $clockIn = CarbonImmutable::parse($this->clock_in_at)->setTimezone($timezone);

        return $clockIn->diffInSeconds($now, false) > (self::MAX_OVERNIGHT_SCAN_HOURS * 3600);
    }
}
