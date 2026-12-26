<?php

namespace App\Modules\HR\Actions;

use App\Enums\AttendanceStatusEnum;
use App\Models\Employee;
use App\Models\EmployeeAttendance;
use App\Models\EmployeeShift;
use App\Models\EmployeeShiftAssignment;
use App\Models\Holiday;
use App\Support\CompanyAccessGuard;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Records or updates an attendance entry inside a transaction while computing
 * late_minutes (respecting shift grace_period_minutes) and overtime_minutes.
 */
class RecordAttendanceAction
{
    /**
     * @param  array<string, mixed>  $attributes
     */
    public function execute(array $attributes, ?EmployeeAttendance $employeeAttendance = null): EmployeeAttendance
    {
        return DB::transaction(function () use ($attributes, $employeeAttendance): EmployeeAttendance {
            $locked = $employeeAttendance !== null
                ? EmployeeAttendance::query()->lockForUpdate()->findOrFail($employeeAttendance->getKey())
                : null;

            if ($locked === null && ! isset($attributes['employee_id']) && ! empty($attributes['employee_attendance_code'])) {
                $employee = $this->resolveEmployee(
                    null,
                    (string) $attributes['employee_attendance_code'],
                    isset($attributes['company_id']) ? (int) $attributes['company_id'] : null,
                );

                $attributes['employee_id'] = $employee->id;
                $attributes['company_id'] ??= $employee->company_id;
            }

            unset($attributes['employee_attendance_code']);

            $effectiveCompanyId = (int) ($attributes['company_id'] ?? $locked?->company_id ?? 0);
            if ($locked !== null) {
                CompanyAccessGuard::assertCanAccess((int) $locked->company_id);
            }
            if ($effectiveCompanyId > 0) {
                CompanyAccessGuard::assertCanAccess($effectiveCompanyId);
            }
            $effectiveEmployeeId = (int) ($attributes['employee_id'] ?? $locked?->employee_id ?? 0);
            $effectiveDateRaw = $attributes['attendance_date'] ?? $locked?->attendance_date;
            $effectiveDate = $effectiveDateRaw !== null
                ? CarbonImmutable::parse($effectiveDateRaw)->format('Y-m-d')
                : null;

            if ($effectiveCompanyId > 0 && $effectiveEmployeeId > 0 && $effectiveDate !== null) {
                $duplicate = EmployeeAttendance::query()
                    ->whereNull('deleted_at')
                    ->where('company_id', $effectiveCompanyId)
                    ->where('employee_id', $effectiveEmployeeId)
                    ->whereDate('attendance_date', $effectiveDate)
                    ->when($locked !== null, fn ($query) => $query->whereKeyNot($locked->getKey()))
                    ->sharedLock()
                    ->exists();

                if ($duplicate) {
                    throw ValidationException::withMessages([
                        'attendance_date' => ['An active attendance record already exists for this employee on the specified date.'],
                    ]);
                }
            }

            $payload = $this->withComputedMetrics($attributes, $locked);

            $effectiveShiftId = array_key_exists('employee_shift_id', $payload)
                ? ($payload['employee_shift_id'] !== null ? (int) $payload['employee_shift_id'] : null)
                : ($locked?->employee_shift_id !== null ? (int) $locked->employee_shift_id : null);

            if (
                $effectiveDate !== null
                && $this->shouldClassifyAsOvertime($effectiveCompanyId, $effectiveEmployeeId, $effectiveShiftId, $effectiveDate)
            ) {
                $resolvedStatus = $payload['status'] ?? ($locked?->status instanceof AttendanceStatusEnum ? $locked->status->value : $locked?->status);

                if (
                    $resolvedStatus === null
                    || in_array($resolvedStatus, [
                        AttendanceStatusEnum::PRESENT->value,
                        AttendanceStatusEnum::LATE->value,
                    ], true)
                ) {
                    $payload['status'] = AttendanceStatusEnum::OVERTIME->value;
                }
            }

            if ($locked !== null) {
                $locked->update($payload);

                return $locked;
            }

            return EmployeeAttendance::query()->create($payload);
        });
    }

    /**
     * Barcode scan workflow for a single attendance_date:
     * - First scan records clock_in_at (and auto-resolves active shift assignment if omitted).
     * - Second scan on the same date records clock_out_at and computes overtime_minutes.
     *
     * @param  array<string, mixed>  $attributes
     */
    public function scan(array $attributes): EmployeeAttendance
    {
        return DB::transaction(function () use ($attributes): EmployeeAttendance {
            $employee = $this->resolveEmployee(
                isset($attributes['employee_id']) ? (int) $attributes['employee_id'] : null,
                isset($attributes['employee_attendance_code']) ? (string) $attributes['employee_attendance_code'] : null,
                isset($attributes['company_id']) ? (int) $attributes['company_id'] : null,
            );
            CompanyAccessGuard::assertCanAccess((int) $employee->company_id);

            $timezone = config('app.timezone', 'UTC');
            $scannedAt = isset($attributes['scanned_at'])
                ? CarbonImmutable::parse((string) $attributes['scanned_at'], $timezone)->setTimezone($timezone)
                : CarbonImmutable::now($timezone);

            $scannedDate = $scannedAt->format('Y-m-d');
            $attendanceDate = isset($attributes['attendance_date'])
                ? CarbonImmutable::parse((string) $attributes['attendance_date'], $timezone)->format('Y-m-d')
                : $scannedDate;

            $existing = EmployeeAttendance::query()
                ->where('company_id', $employee->company_id)
                ->where('employee_id', $employee->id)
                ->whereDate('attendance_date', $attendanceDate)
                ->lockForUpdate()
                ->first();

            // Overnight lookback: if no record exists for today's scan date, close yesterday's
            // open clock-in when the scan falls within MAX_OVERNIGHT_SCAN_HOURS.
            if ($existing === null && $attendanceDate === $scannedDate) {
                $previousDate = CarbonImmutable::parse($attendanceDate, $timezone)
                    ->subDay()
                    ->format('Y-m-d');

                $previousOpen = EmployeeAttendance::query()
                    ->where('company_id', $employee->company_id)
                    ->where('employee_id', $employee->id)
                    ->whereDate('attendance_date', $previousDate)
                    ->whereNotNull('clock_in_at')
                    ->whereNull('clock_out_at')
                    ->lockForUpdate()
                    ->first();

                if ($previousOpen !== null) {
                    $previousClockIn = CarbonImmutable::parse($previousOpen->clock_in_at)->setTimezone($timezone);
                    $elapsedSeconds = $previousClockIn->diffInSeconds($scannedAt, false);

                    if ($elapsedSeconds >= 0 && $elapsedSeconds <= (EmployeeAttendance::MAX_OVERNIGHT_SCAN_HOURS * 3600)) {
                        $existing = $previousOpen;
                    }
                }
            }

            // First scan: record clock-in
            if ($existing === null || $existing->clock_in_at === null) {
                $shiftId = isset($attributes['employee_shift_id'])
                    ? (int) $attributes['employee_shift_id']
                    : ($existing?->employee_shift_id ?? $this->resolveActiveShiftId(
                        $employee->company_id,
                        $employee->id,
                        $attendanceDate,
                    ));

                if ($shiftId === null) {
                    throw ValidationException::withMessages([
                        'employee_shift_id' => ['HRD belum assign shift'],
                    ]);
                }

                $clockInPayload = [
                    'company_id' => $employee->company_id,
                    'employee_id' => $employee->id,
                    'employee_shift_id' => $shiftId,
                    'attendance_date' => $attendanceDate,
                    'clock_in_at' => $scannedAt,
                ];

                if (array_key_exists('notes', $attributes)) {
                    $clockInPayload['notes'] = $attributes['notes'];
                }

                $computed = $this->withComputedMetrics($clockInPayload, $existing);
                if (array_key_exists('status', $attributes)) {
                    $computed['status'] = $attributes['status'];
                } elseif ($this->shouldClassifyAsOvertime($employee->company_id, $employee->id, $shiftId, $attendanceDate)) {
                    $computed['status'] = AttendanceStatusEnum::OVERTIME->value;
                } else {
                    $computed['status'] = ($computed['late_minutes'] ?? 0) > 0
                        ? AttendanceStatusEnum::LATE->value
                        : AttendanceStatusEnum::PRESENT->value;
                }

                if ($existing !== null) {
                    $existing->update($computed);

                    return $existing;
                }

                return EmployeeAttendance::query()->create($computed);
            }

            // Third+ scan: both clock-in and clock-out already recorded
            if ($existing->clock_out_at !== null) {
                throw ValidationException::withMessages([
                    'attendance_date' => [
                        'Attendance for this employee on the specified date already has both clock-in and clock-out recorded.',
                    ],
                ]);
            }

            $clockIn = CarbonImmutable::parse($existing->clock_in_at)->setTimezone($timezone);

            if ($scannedAt->lessThan($clockIn)) {
                throw ValidationException::withMessages([
                    'scanned_at' => [
                        'Clock-out time must be greater than or equal to clock-in time.',
                    ],
                ]);
            }

            // Second scan: record clock-out on existing attendance entry
            $clockOutPayload = [
                'clock_out_at' => $scannedAt,
            ];

            if (array_key_exists('notes', $attributes) && $attributes['notes'] !== null) {
                $clockOutPayload['notes'] = $attributes['notes'];
            }

            $computed = $this->withComputedMetrics($clockOutPayload, $existing);
            $existing->update($computed);

            return $existing;
        });
    }

    private function resolveEmployee(?int $employeeId, ?string $attendanceCode, ?int $companyId): Employee
    {
        if ($employeeId !== null) {
            $employee = Employee::query()
                ->whereKey($employeeId)
                ->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId))
                ->first();

            if ($employee === null) {
                throw ValidationException::withMessages([
                    'employee_id' => ['The selected employee is invalid or does not belong to the specified company.'],
                ]);
            }

            return $employee;
        }

        $trimmedCode = $attendanceCode !== null ? trim($attendanceCode) : '';

        if ($trimmedCode !== '') {
            $employee = Employee::query()
                ->where('employee_attendance_code', $trimmedCode)
                ->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId))
                ->first();

            if ($employee === null) {
                throw ValidationException::withMessages([
                    'employee_attendance_code' => [
                        'The employee attendance code is invalid or does not belong to the specified company.',
                    ],
                ]);
            }

            return $employee;
        }

        throw ValidationException::withMessages([
            'employee_attendance_code' => ['Employee attendance code or employee ID is required.'],
        ]);
    }

    private function resolveActiveShiftId(int $companyId, int $employeeId, string $attendanceDate): ?int
    {
        $shiftId = EmployeeShiftAssignment::query()
            ->where('company_id', $companyId)
            ->where('employee_id', $employeeId)
            ->whereDate('effective_date', '<=', $attendanceDate)
            ->where(function ($query) use ($attendanceDate): void {
                $query->whereNull('end_date')
                    ->orWhereDate('end_date', '>=', $attendanceDate);
            })
            ->orderByDesc('effective_date')
            ->orderByDesc('id')
            ->value('employee_shift_id');

        return $shiftId !== null ? (int) $shiftId : null;
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function withComputedMetrics(array $attributes, ?EmployeeAttendance $existing): array
    {
        $shiftId = array_key_exists('employee_shift_id', $attributes)
            ? $attributes['employee_shift_id']
            : $existing?->employee_shift_id;

        $attendanceDateRaw = array_key_exists('attendance_date', $attributes)
            ? $attributes['attendance_date']
            : $existing?->attendance_date;

        $clockInRaw = array_key_exists('clock_in_at', $attributes)
            ? $attributes['clock_in_at']
            : $existing?->clock_in_at;

        $clockOutRaw = array_key_exists('clock_out_at', $attributes)
            ? $attributes['clock_out_at']
            : $existing?->clock_out_at;

        if ($shiftId === null || $attendanceDateRaw === null) {
            if ($existing === null) {
                $attributes['late_minutes'] = (int) ($attributes['late_minutes'] ?? 0);
                $attributes['overtime_minutes'] = (int) ($attributes['overtime_minutes'] ?? 0);
            } else {
                if (array_key_exists('late_minutes', $attributes)) {
                    $attributes['late_minutes'] = (int) ($attributes['late_minutes'] ?? 0);
                }
                if (array_key_exists('overtime_minutes', $attributes)) {
                    $attributes['overtime_minutes'] = (int) ($attributes['overtime_minutes'] ?? 0);
                }
            }

            return $attributes;
        }

        $shift = EmployeeShift::query()->find($shiftId);

        if ($shift === null) {
            $attributes['late_minutes'] = (int) ($attributes['late_minutes'] ?? 0);
            $attributes['overtime_minutes'] = (int) ($attributes['overtime_minutes'] ?? 0);

            return $attributes;
        }

        $timezone = config('app.timezone', 'UTC');
        $attendanceDateObj = CarbonImmutable::parse($attendanceDateRaw, $timezone);
        $dateString = $attendanceDateObj->format('Y-m-d');
        $shiftWindow = $shift->timeWindowForDate($attendanceDateObj);

        $shiftStart = CarbonImmutable::parse("{$dateString} {$shiftWindow['start_time']}", $timezone);
        $shiftEnd = CarbonImmutable::parse("{$dateString} {$shiftWindow['end_time']}", $timezone);

        if ($shift->is_overnight || $shiftEnd->lessThanOrEqualTo($shiftStart)) {
            $shiftEnd = $shiftEnd->addDay();
        }

        $lateMinutes = 0;
        if ($clockInRaw !== null) {
            $clockIn = CarbonImmutable::parse($clockInRaw)->setTimezone($timezone);
            $graceDeadline = $shiftStart->addMinutes(max(0, (int) $shift->grace_period_minutes));

            if ($clockIn->greaterThan($graceDeadline)) {
                $lateMinutes = min(65535, (int) floor($graceDeadline->diffInMinutes($clockIn)));
            }
        }

        $overtimeMinutes = 0;
        if ($clockOutRaw !== null) {
            $clockOut = CarbonImmutable::parse($clockOutRaw)->setTimezone($timezone);

            if ($clockOut->greaterThan($shiftEnd)) {
                $overtimeMinutes = min(65535, (int) floor($shiftEnd->diffInMinutes($clockOut)));
            }
        }

        $attributes['late_minutes'] = $lateMinutes;
        $attributes['overtime_minutes'] = $overtimeMinutes;

        return $attributes;
    }

    private function shouldClassifyAsOvertime(
        int $companyId,
        int $employeeId,
        ?int $shiftId,
        string $attendanceDate,
    ): bool {
        if ($this->isNonSundayPublicHoliday($attendanceDate)) {
            return true;
        }

        $resolvedShiftId = $shiftId ?? ($companyId > 0 && $employeeId > 0
            ? $this->resolveActiveShiftId($companyId, $employeeId, $attendanceDate)
            : null);

        if ($resolvedShiftId === null) {
            return false;
        }

        $shift = EmployeeShift::query()->find($resolvedShiftId);
        if ($shift === null) {
            return false;
        }

        $dayOfWeekIso = CarbonImmutable::parse($attendanceDate)->dayOfWeekIso;

        return ! $shift->worksOnDayOfWeek($dayOfWeekIso);
    }

    private function isNonSundayPublicHoliday(string $attendanceDate): bool
    {
        $parsed = CarbonImmutable::parse($attendanceDate);
        if ($parsed->dayOfWeekIso === 7) {
            return false;
        }

        return Holiday::query()
            ->whereNull('deleted_at')
            ->whereDate('holiday_date', $parsed->format('Y-m-d'))
            ->exists();
    }
}
