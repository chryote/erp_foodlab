<?php

namespace App\Modules\CHO\Services;

use App\Enums\AttendanceStatusEnum;
use App\Enums\EmployeeType;
use App\Enums\PayrollGroup;
use App\Enums\PayrollItemStatus;
use App\Enums\PayrollRunStatus;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeAttendance;
use App\Models\EmployeeShift;
use App\Models\EmployeeShiftAssignment;
use App\Models\Holiday;
use App\Models\PayrollItem;
use App\Models\PayrollRun;
use App\Models\PosAttendanceLog;
use App\Models\TaxStatus;
use App\Services\PosSyncService;
use App\Support\ActiveCompany;
use App\Support\CompanyAccessGuard;
use App\Support\InputNormalizer;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PayrollService
{
    /**
     * Monthly payroll cutoff day (22nd of the period month).
     */
    public const CUTOFF_DAY = 21;

    /**
     * Start day of the previous month for the cutoff window
     * (e.g. January period runs from 21 December to 22 January).
     */
    public const PERIOD_START_DAY = 22;

    /**
     * Standard effective working days per period used to prorate attendance-based salary.
     */
    public const EFFECTIVE_WORK_DAYS = 25;

    public const BPJS_KESEHATAN_COMPANY_RATE = PayrollGradeService::BPJS_KESEHATAN_COMPANY_RATE;

    public const BPJS_KESEHATAN_EMPLOYEE_RATE = PayrollGradeService::BPJS_KESEHATAN_EMPLOYEE_RATE;

    public const BPJS_KETENAGAKERJAAN_JKK_COMPANY_RATE = PayrollGradeService::BPJS_KETENAGAKERJAAN_JKK_COMPANY_RATE;

    public const BPJS_KETENAGAKERJAAN_JKK_EMPLOYEE_RATE = PayrollGradeService::BPJS_KETENAGAKERJAAN_JKK_EMPLOYEE_RATE;

    public const BPJS_KETENAGAKERJAAN_JHT_COMPANY_RATE = PayrollGradeService::BPJS_KETENAGAKERJAAN_JHT_COMPANY_RATE;

    public const BPJS_KETENAGAKERJAAN_JHT_EMPLOYEE_RATE = PayrollGradeService::BPJS_KETENAGAKERJAAN_JHT_EMPLOYEE_RATE;

    public const BPJS_KETENAGAKERJAAN_COMPANY_RATE = PayrollGradeService::BPJS_KETENAGAKERJAAN_COMPANY_RATE;

    public const BPJS_KETENAGAKERJAAN_EMPLOYEE_RATE = PayrollGradeService::BPJS_KETENAGAKERJAAN_EMPLOYEE_RATE;

    private const MAX_DECIMAL_18_2 = 9999999999999999.99;

    private const ANNUAL_BIAYA_JABATAN_RATE = 0.05;

    private const ANNUAL_BIAYA_JABATAN_CAP = 6_000_000.0;

    private const DEFAULT_PTKP_TK0 = 54_000_000.0;

    /**
     * Annual PTKP thresholds keyed by Indonesian tax status code.
     *
     * @var array<string, float>
     */
    private const PTKP_BY_CODE = [
        'TK/0' => 54_000_000.0,
        'TK/1' => 58_500_000.0,
        'TK/2' => 63_000_000.0,
        'TK/3' => 67_500_000.0,
        'K/0' => 58_500_000.0,
        'K/1' => 63_000_000.0,
        'K/2' => 67_500_000.0,
        'K/3' => 72_000_000.0,
        'K/I/0' => 112_500_000.0,
        'K/I/1' => 117_000_000.0,
        'K/I/2' => 121_500_000.0,
        'K/I/3' => 126_000_000.0,
    ];

    /**
     * Progressive Pasal 17 annual tax brackets: [upper_bound_or_null, rate].
     *
     * @var list<array{limit: float|null, rate: float}>
     */
    private const PASAL_17_BRACKETS = [
        ['limit' => 60_000_000.0, 'rate' => 0.05],
        ['limit' => 250_000_000.0, 'rate' => 0.15],
        ['limit' => 500_000_000.0, 'rate' => 0.25],
        ['limit' => 5_000_000_000.0, 'rate' => 0.30],
        ['limit' => null, 'rate' => 0.35],
    ];

    /**
     * Resolve the normalized period month and cutoff attendance date window.
     *
     * @return array{period: string, period_date: string, cutoff_start_date: string, cutoff_end_date: string}
     */
    public function resolvePeriodWindow(string $period): array
    {
        $trimmed = trim($period);
        $monthStart = null;

        if (preg_match('/^\d{4}-\d{2}$/', $trimmed) === 1) {
            $parsed = CarbonImmutable::createFromFormat('!Y-m', $trimmed);
            if ($parsed !== false && $parsed->format('Y-m') === $trimmed) {
                $monthStart = $parsed->startOfMonth();
            }
        } elseif (preg_match('/^\d{4}-\d{2}-\d{2}$/', $trimmed) === 1) {
            $parsed = CarbonImmutable::createFromFormat('!Y-m-d', $trimmed);
            if ($parsed !== false && $parsed->format('Y-m-d') === $trimmed) {
                $monthStart = $parsed->startOfMonth();
            }
        }

        if ($monthStart === null) {
            throw ValidationException::withMessages([
                'period' => ['Format periode harus YYYY-MM atau YYYY-MM-DD yang valid.'],
            ]);
        }

        $cutoffStart = $monthStart->subMonthNoOverflow()->day(self::PERIOD_START_DAY);
        $cutoffEnd = $monthStart->day(self::CUTOFF_DAY);

        return [
            'period' => $monthStart->format('Y-m'),
            'period_date' => $monthStart->format('Y-m-d'),
            'cutoff_start_date' => $cutoffStart->format('Y-m-d'),
            'cutoff_end_date' => $cutoffEnd->format('Y-m-d'),
        ];
    }

    public function calculateEffectiveWorkDays(string $startDate, string $endDate): int
    {
        $cursor = CarbonImmutable::parse($startDate)->startOfDay();
        $end = CarbonImmutable::parse($endDate)->startOfDay();

        if ($end->lt($cursor)) {
            return 0;
        }

        $workDays = 0;
        while ($cursor->lte($end)) {
            // Monday (1) through Saturday (6) are effective work days; Sunday (7) is excluded.
            // Non-Sunday public holidays remain included in effective_work_days.
            if ($cursor->dayOfWeekIso !== 7) {
                $workDays++;
            }
            $cursor = $cursor->addDay();
        }

        return $workDays;
    }

    /**
     * Resolve distinct active non-Sunday public holiday dates (Y-m-d) within the cutoff window.
     *
     * @return list<string>
     */
    public function resolveNonSundayHolidayDates(string $startDate, string $endDate): array
    {
        $rawDates = Holiday::query()
            ->whereNull('deleted_at')
            ->whereDate('holiday_date', '>=', $startDate)
            ->whereDate('holiday_date', '<=', $endDate)
            ->orderBy('holiday_date')
            ->pluck('holiday_date');

        $dates = [];
        foreach ($rawDates as $rawDate) {
            $parsed = $rawDate instanceof \DateTimeInterface
                ? CarbonImmutable::instance($rawDate)
                : CarbonImmutable::parse((string) $rawDate);

            if ($parsed->dayOfWeekIso !== 7) {
                $dates[$parsed->format('Y-m-d')] = true;
            }
        }

        return array_keys($dates);
    }

    public function countAttendanceDays(int $companyId, int $employeeId, string $startDate, string $endDate): int
    {
        $nonSundayHolidayDates = $this->resolveNonSundayHolidayDates($startDate, $endDate);
        $assignments = EmployeeShiftAssignment::query()
            ->with('employeeShift')
            ->where('company_id', $companyId)
            ->where('employee_id', $employeeId)
            ->whereNull('deleted_at')
            ->whereDate('effective_date', '<=', $endDate)
            ->where(function ($query) use ($startDate): void {
                $query->whereNull('end_date')
                    ->orWhereDate('end_date', '>=', $startDate);
            })
            ->orderByDesc('effective_date')
            ->orderByDesc('id')
            ->get();

        $scheduledDateMap = $this->buildScheduledDateMap($startDate, $endDate, $assignments);

        $records = EmployeeAttendance::query()
            ->where('company_id', $companyId)
            ->where('employee_id', $employeeId)
            ->whereNull('deleted_at')
            ->whereDate('attendance_date', '>=', $startDate)
            ->whereDate('attendance_date', '<=', $endDate)
            ->whereIn('status', AttendanceStatusEnum::workingDayValues())
            ->get(['attendance_date', 'status']);

        $summary = $this->summarizeAttendanceRecords(
            $records,
            array_fill_keys($nonSundayHolidayDates, true),
            $scheduledDateMap
        );

        return $summary['attendance_days'];
    }

    public function calculateBaseSalary(
        Employee $employee,
        int $attendanceDays,
        int $effectiveWorkDays = self::EFFECTIVE_WORK_DAYS,
    ): float {
        $employeeType = $this->resolveEmployeeType($employee);
        if ($employeeType === EmployeeType::OUTLET) {
            return $this->calculateOutletBaseSalary($employee, $attendanceDays);
        }

        $grade = $employee->payrollGrade;
        $gradeSalary = (float) ($grade?->total_gross ?? $grade?->base_salary ?? 0.0);

        if ($gradeSalary <= 0.0 || $attendanceDays <= 0 || $effectiveWorkDays <= 0) {
            return 0.0;
        }

        return round(($gradeSalary / $effectiveWorkDays) * $attendanceDays, 2);
    }

    public function calculateOutletBaseSalary(Employee $employee, int $attendanceDays): float
    {
        $dailyRate = (float) ($employee->daily_payroll_amount ?? 0.0);
        if ($dailyRate <= 0.0 || $attendanceDays <= 0) {
            return 0.0;
        }

        return round($dailyRate * $attendanceDays, 2);
    }

    public function countPosAttendanceDays(int $companyId, int $employeeId, string $startDate, string $endDate): int
    {
        return PosAttendanceLog::query()
            ->where('company_id', $companyId)
            ->where('employee_id', $employeeId)
            ->whereDate('attendance_date', '>=', $startDate)
            ->whereDate('attendance_date', '<=', $endDate)
            ->whereNotNull('checked_in_at')
            ->whereNotNull('checked_out_at')
            ->where('verification_status', '!=', 'tidak_sesuai')
            ->get(['attendance_date'])
            ->map(static fn (PosAttendanceLog $log): string => $log->attendance_date instanceof \DateTimeInterface
                ? $log->attendance_date->format('Y-m-d')
                : (string) $log->attendance_date)
            ->unique()
            ->count();
    }

    /**
     * @return array{bpjs_kesehatan: float, bpjs_ketenagakerjaan: float}
     */
    public function calculateBpjs(Employee $employee, float $baseSalary): array
    {
        $grade = $employee->payrollGrade;
        if ($baseSalary <= 0.0 || $grade === null) {
            return [
                'bpjs_kesehatan' => 0.0,
                'bpjs_ketenagakerjaan' => 0.0,
            ];
        }

        $bpjsKesehatan = trim((string) ($employee->bpjs_kesehatan ?? '')) !== ''
            ? round((float) $grade->bpjs_kesehatan_employee, 2)
            : 0.0;
        $bpjsKetenagakerjaan = trim((string) ($employee->bpjs_ketenagakerjaan ?? '')) !== ''
            ? round((float) $grade->bpjs_ketenagakerjaan_employee, 2)
            : 0.0;

        return [
            'bpjs_kesehatan' => $bpjsKesehatan,
            'bpjs_ketenagakerjaan' => $bpjsKetenagakerjaan,
        ];
    }

    public function resolvePtkpAmount(?TaxStatus $taxStatus): float
    {
        if ($taxStatus === null) {
            return self::DEFAULT_PTKP_TK0;
        }

        $candidates = [
            strtoupper(str_replace(' ', '', (string) ($taxStatus->code ?? ''))),
            strtoupper(str_replace(' ', '', (string) ($taxStatus->name ?? ''))),
        ];

        foreach ($candidates as $candidate) {
            if ($candidate === '') {
                continue;
            }

            if (isset(self::PTKP_BY_CODE[$candidate])) {
                return self::PTKP_BY_CODE[$candidate];
            }

            if (preg_match('/\b(K\/I\/[0-3]|K\/[0-3]|TK\/[0-3])\b/', $candidate, $matches) === 1) {
                return self::PTKP_BY_CODE[$matches[1]];
            }

            if (preg_match('/^(TK|K)([0-3])$/', $candidate, $matches) === 1) {
                $normalizedCode = $matches[1].'/'.$matches[2];
                if (isset(self::PTKP_BY_CODE[$normalizedCode])) {
                    return self::PTKP_BY_CODE[$normalizedCode];
                }
            }
        }

        $nameUpper = strtoupper((string) ($taxStatus->name ?? ''));
        if ($nameUpper !== '' && preg_match('/([0-3])/', $nameUpper, $depMatch) === 1) {
            $dependents = $depMatch[1];
            $prefix = str_contains($nameUpper, 'TIDAK KAWIN') ? 'TK' : (str_contains($nameUpper, 'KAWIN') ? 'K' : null);
            if ($prefix !== null && isset(self::PTKP_BY_CODE["{$prefix}/{$dependents}"])) {
                return self::PTKP_BY_CODE["{$prefix}/{$dependents}"];
            }
        }

        return self::DEFAULT_PTKP_TK0;
    }

    public function calculatePph21(
        float $baseSalary,
        float $bpjsKesehatan,
        float $bpjsKetenagakerjaan,
        float $bonus,
        float $overtime,
        float $deduction,
        float $thr,
        ?TaxStatus $taxStatus = null,
    ): float {
        $monthlyTaxableIncome = max(
            0.0,
            ($baseSalary + $bonus + $overtime + $thr)
            - ($bpjsKesehatan + $bpjsKetenagakerjaan + $deduction)
        );

        if ($monthlyTaxableIncome <= 0.0) {
            return 0.0;
        }

        $annualGross = $monthlyTaxableIncome * 12;
        $biayaJabatan = min(self::ANNUAL_BIAYA_JABATAN_CAP, $annualGross * self::ANNUAL_BIAYA_JABATAN_RATE);
        $annualNet = max(0.0, $annualGross - $biayaJabatan);
        $ptkp = $this->resolvePtkpAmount($taxStatus);

        $pkp = max(0.0, floor(($annualNet - $ptkp) / 1000.0) * 1000.0);
        if ($pkp <= 0.0) {
            return 0.0;
        }

        $annualTax = 0.0;
        $previousLimit = 0.0;

        foreach (self::PASAL_17_BRACKETS as $bracket) {
            $limit = $bracket['limit'];
            $rate = $bracket['rate'];

            if ($limit === null) {
                $taxableSlice = max(0.0, $pkp - $previousLimit);
                $annualTax += $taxableSlice * $rate;
                break;
            }

            if ($pkp <= $previousLimit) {
                break;
            }

            $taxableSlice = min($pkp, $limit) - $previousLimit;
            if ($taxableSlice > 0.0) {
                $annualTax += $taxableSlice * $rate;
            }

            $previousLimit = $limit;
        }

        return (float) round($annualTax / 12.0, 0);
    }

    public function calculateTotalNet(
        float $baseSalary,
        float $bpjsKesehatan,
        float $bpjsKetenagakerjaan,
        float $bonus,
        float $overtime,
        float $deduction,
        float $thr,
        float $pph21,
    ): float {
        return round(
            ($baseSalary + $bonus + $overtime + $thr)
            - ($bpjsKesehatan + $bpjsKetenagakerjaan + $deduction + $pph21),
            2
        );
    }

    /**
     * Build the payroll input workspace for a company and period month.
     *
     * @return array{
     *     period: string,
     *     period_date: string,
     *     cutoff_start_date: string,
     *     cutoff_end_date: string,
     *     cutoff_day: int,
     *     period_start_day: int,
     *     effective_work_days: int,
     *     company: Company|null,
     *     payroll_run: PayrollRun|null,
     *     rows: list<array<string, mixed>>
     * }
     */
    public function workspace(?int $companyId, string $period): array
    {
        $window = $this->resolvePeriodWindow($period);
        $effectiveWorkDays = $this->calculateEffectiveWorkDays(
            $window['cutoff_start_date'],
            $window['cutoff_end_date']
        );
        $nonSundayHolidayDates = $this->resolveNonSundayHolidayDates(
            $window['cutoff_start_date'],
            $window['cutoff_end_date']
        );
        $nonSundayHolidayMap = array_fill_keys($nonSundayHolidayDates, true);
        $publicHolidayDays = count($nonSundayHolidayDates);

        if ($companyId !== null) {
            CompanyAccessGuard::assertCanAccess($companyId);

            $company = Company::query()
                ->whereNull('deleted_at')
                ->find($companyId);

            if ($company === null) {
                throw ValidationException::withMessages([
                    'company_id' => ['The selected company is invalid or has been deleted.'],
                ]);
            }
        } else {
            $activeCompanyId = ActiveCompany::id();
            $company = $activeCompanyId !== null
                ? Company::query()->whereNull('deleted_at')->find($activeCompanyId)
                : null;
            if ($company === null) {
                $companyQuery = Company::query()->whereNull('deleted_at')->orderBy('id');
                CompanyAccessGuard::scopeQuery($companyQuery, 'id');
                $company = $companyQuery->first();
            }

            if ($company === null) {
                return [
                    ...$window,
                    'cutoff_day' => self::CUTOFF_DAY,
                    'period_start_day' => self::PERIOD_START_DAY,
                    'effective_work_days' => $effectiveWorkDays,
                    'public_holiday_days' => $publicHolidayDays,
                    'company' => null,
                    'payroll_run' => null,
                    'rows' => [],
                ];
            }

            $companyId = (int) $company->id;
        }

        $payrollRun = PayrollRun::query()
            ->with(['company', 'approver'])
            ->whereNull('deleted_at')
            ->where('company_id', $companyId)
            ->whereDate('period_date', $window['period_date'])
            ->first();

        app(PosSyncService::class)->pullAttendanceFromPos(
            $window['cutoff_start_date'],
            $window['cutoff_end_date']
        );

        $employees = Employee::query()
            ->with(['employeePosition', 'employmentStatus', 'payrollGrade', 'taxStatus'])
            ->whereNull('deleted_at')
            ->where('company_id', $companyId)
            ->orderBy('name')
            ->orderBy('id')
            ->get();

        $posAttendanceDaysByEmployee = PosAttendanceLog::query()
            ->where('company_id', $companyId)
            ->whereDate('attendance_date', '>=', $window['cutoff_start_date'])
            ->whereDate('attendance_date', '<=', $window['cutoff_end_date'])
            ->whereNotNull('checked_in_at')
            ->whereNotNull('checked_out_at')
            ->where('verification_status', '!=', 'tidak_sesuai')
            ->get(['employee_id', 'attendance_date'])
            ->groupBy('employee_id')
            ->map(static fn ($logs): int => $logs
                ->map(static fn (PosAttendanceLog $log): string => $log->attendance_date instanceof \DateTimeInterface
                    ? $log->attendance_date->format('Y-m-d')
                    : (string) $log->attendance_date)
                ->unique()
                ->count());

        $attendancesByEmployee = EmployeeAttendance::query()
            ->where('company_id', $companyId)
            ->whereNull('deleted_at')
            ->whereDate('attendance_date', '>=', $window['cutoff_start_date'])
            ->whereDate('attendance_date', '<=', $window['cutoff_end_date'])
            ->whereIn('status', AttendanceStatusEnum::workingDayValues())
            ->get(['employee_id', 'attendance_date', 'status'])
            ->groupBy('employee_id');

        $assignmentsByEmployee = EmployeeShiftAssignment::query()
            ->with('employeeShift')
            ->where('company_id', $companyId)
            ->whereNull('deleted_at')
            ->whereDate('effective_date', '<=', $window['cutoff_end_date'])
            ->where(function ($query) use ($window): void {
                $query->whereNull('end_date')
                    ->orWhereDate('end_date', '>=', $window['cutoff_start_date']);
            })
            ->orderByDesc('effective_date')
            ->orderByDesc('id')
            ->get()
            ->groupBy('employee_id');

        $defaultScheduledDateMap = $this->buildScheduledDateMap(
            $window['cutoff_start_date'],
            $window['cutoff_end_date'],
            collect()
        );

        $existingItems = $payrollRun !== null
            ? PayrollItem::query()
                ->with(['finalizer'])
                ->whereNull('deleted_at')
                ->where('company_id', $companyId)
                ->where('payroll_run_id', $payrollRun->id)
                ->get()
                ->keyBy('employee_id')
            : collect();

        $rows = [];
        foreach ($employees as $employee) {
            /** @var PayrollItem|null $existingItem */
            $existingItem = $existingItems->get($employee->id);
            $itemStatus = $existingItem?->status instanceof PayrollItemStatus
                ? $existingItem->status
                : PayrollItemStatus::tryFrom((string) ($existingItem?->status ?? PayrollItemStatus::DRAFT->value));
            $isFinalized = $itemStatus === PayrollItemStatus::FINALIZED;

            $employeeType = $this->resolveEmployeeType($employee);
            $isOutletEmployee = $employeeType === EmployeeType::OUTLET;
            $payrollGroup = $this->resolvePayrollGroup($employee, $existingItem);

            if ($isOutletEmployee) {
                $rowEffectiveWorkDays = self::EFFECTIVE_WORK_DAYS;
                $isFullAttendance = false;
                $attendanceDays = $isFinalized
                    ? (int) ($existingItem?->attendance_days ?? 0)
                    : (int) ($posAttendanceDaysByEmployee->get($employee->id, 0));
                $scheduledHolidayDays = 0;
                $holidayOvertimeDays = 0;

                if ($isFinalized && $existingItem !== null) {
                    $baseSalary = round((float) $existingItem->base_salary, 2);
                    $bpjsKesehatan = round((float) $existingItem->bpjs_kesehatan, 2);
                    $bpjsKetenagakerjaan = round((float) $existingItem->bpjs_ketenagakerjaan, 2);
                    $bonus = round((float) $existingItem->bonus, 2);
                    $overtime = round((float) $existingItem->overtime, 2);
                    $deduction = round((float) $existingItem->deduction, 2);
                    $thr = round((float) $existingItem->thr, 2);
                    $pph21 = round((float) $existingItem->pph21, 2);
                    $totalNet = round((float) $existingItem->total_net, 2);
                } else {
                    $baseSalary = $this->calculateOutletBaseSalary($employee, $attendanceDays);
                    $bpjsKesehatan = 0.0;
                    $bpjsKetenagakerjaan = 0.0;
                    $bonus = 0.0;
                    $overtime = 0.0;
                    $deduction = 0.0;
                    $thr = 0.0;
                    $pph21 = 0.0;
                    $totalNet = $baseSalary;
                }
            } else {
                $isFullAttendance = (bool) $employee->is_full_attendance;
                $empAssignments = $assignmentsByEmployee->get($employee->id);
                $scheduledDateMap = ($empAssignments !== null && $empAssignments->isNotEmpty())
                    ? $this->buildScheduledDateMap(
                        $window['cutoff_start_date'],
                        $window['cutoff_end_date'],
                        $empAssignments
                    )
                    : $defaultScheduledDateMap;
                $rowEffectiveWorkDays = count($scheduledDateMap);

                $attendanceSummary = $this->summarizeAttendanceRecords(
                    $attendancesByEmployee->get($employee->id, collect()),
                    $nonSundayHolidayMap,
                    $scheduledDateMap
                );

                $attendanceDays = $isFinalized
                    ? (int) ($existingItem?->attendance_days ?? 0)
                    : ($isFullAttendance ? $rowEffectiveWorkDays : $attendanceSummary['attendance_days']);
                $scheduledHolidayDays = $attendanceSummary['scheduled_holiday_days'];
                $holidayOvertimeDays = $attendanceSummary['holiday_overtime_days'];

                if ($isFinalized && $existingItem !== null) {
                    $baseSalary = round((float) $existingItem->base_salary, 2);
                    $bpjsKesehatan = round((float) $existingItem->bpjs_kesehatan, 2);
                    $bpjsKetenagakerjaan = round((float) $existingItem->bpjs_ketenagakerjaan, 2);
                    $bonus = round((float) $existingItem->bonus, 2);
                    $overtime = round((float) $existingItem->overtime, 2);
                    $deduction = round((float) $existingItem->deduction, 2);
                    $thr = round((float) $existingItem->thr, 2);
                    $pph21 = round((float) $existingItem->pph21, 2);
                    $totalNet = round((float) $existingItem->total_net, 2);
                } else {
                    $baseSalary = $this->calculateBaseSalary($employee, $attendanceDays, $rowEffectiveWorkDays);
                    $bpjs = $this->calculateBpjs($employee, $baseSalary);
                    $bpjsKesehatan = $bpjs['bpjs_kesehatan'];
                    $bpjsKetenagakerjaan = $bpjs['bpjs_ketenagakerjaan'];
                    $bonus = round((float) ($existingItem?->bonus ?? 0.0), 2);
                    $overtime = round((float) ($existingItem?->overtime ?? 0.0), 2);
                    $deduction = round((float) ($existingItem?->deduction ?? 0.0), 2);
                    $thr = round((float) ($existingItem?->thr ?? 0.0), 2);
                    $pph21 = $this->calculatePph21(
                        $baseSalary,
                        $bpjsKesehatan,
                        $bpjsKetenagakerjaan,
                        $bonus,
                        $overtime,
                        $deduction,
                        $thr,
                        $employee->taxStatus,
                    );
                    $totalNet = $this->calculateTotalNet(
                        $baseSalary,
                        $bpjsKesehatan,
                        $bpjsKetenagakerjaan,
                        $bonus,
                        $overtime,
                        $deduction,
                        $thr,
                        $pph21,
                    );
                }
            }

            $rows[] = [
                'employee_id' => (int) $employee->id,
                'employee_type' => $employeeType->value,
                'daily_payroll_amount' => $employee->daily_payroll_amount !== null
                    ? round((float) $employee->daily_payroll_amount, 2)
                    : 0.0,
                'employee' => $employee,
                'payroll_item_id' => $existingItem !== null ? (int) $existingItem->id : null,
                'payroll_run_id' => $payrollRun !== null ? (int) $payrollRun->id : null,
                'payroll_group' => $payrollGroup->value,
                'attendance_days' => $attendanceDays,
                'effective_work_days' => $rowEffectiveWorkDays,
                'public_holiday_days' => $scheduledHolidayDays,
                'holiday_overtime_days' => $holidayOvertimeDays,
                'is_full_attendance' => $isFullAttendance,
                'bank_account_number' => $existingItem?->bank_account_number,
                'base_salary' => $baseSalary,
                'bpjs_kesehatan' => $bpjsKesehatan,
                'bpjs_ketenagakerjaan' => $bpjsKetenagakerjaan,
                'bonus' => $bonus,
                'overtime' => $overtime,
                'deduction' => $deduction,
                'thr' => $thr,
                'pph21' => $pph21,
                'total_net' => $totalNet,
                'status' => $isFinalized ? PayrollItemStatus::FINALIZED->value : PayrollItemStatus::DRAFT->value,
                'notes' => $existingItem?->notes,
                'finalized_by' => $existingItem?->finalized_by !== null ? (int) $existingItem->finalized_by : null,
                'finalized_at' => $existingItem?->finalized_at?->toISOString(),
            ];
        }

        return [
            ...$window,
            'cutoff_day' => self::CUTOFF_DAY,
            'period_start_day' => self::PERIOD_START_DAY,
            'effective_work_days' => $effectiveWorkDays,
            'public_holiday_days' => $publicHolidayDays,
            'company' => $company,
            'payroll_run' => $payrollRun,
            'rows' => $rows,
        ];
    }

    /**
     * Save or finalize an individual employee's payroll row for a given period.
     *
     * @param  array<string, mixed>  $attributes
     */
    public function saveEmployeePayroll(array $attributes, bool $finalize = false): PayrollItem
    {
        $companyId = (int) $attributes['company_id'];
        CompanyAccessGuard::assertCanAccess($companyId);
        $employeeId = (int) $attributes['employee_id'];
        $window = $this->resolvePeriodWindow((string) $attributes['period']);

        $bonus = round((float) ($attributes['bonus'] ?? 0), 2);
        $overtime = round((float) ($attributes['overtime'] ?? 0), 2);
        $deduction = round((float) ($attributes['deduction'] ?? 0), 2);
        $thr = round((float) ($attributes['thr'] ?? 0), 2);
        $notes = array_key_exists('notes', $attributes) && $attributes['notes'] !== null
            ? InputNormalizer::nullableText((string) $attributes['notes'])
            : null;
        $bankAccountNumber = array_key_exists('bank_account_number', $attributes) && $attributes['bank_account_number'] !== null
            ? InputNormalizer::nullableText((string) $attributes['bank_account_number'])
            : null;

        $payrollItem = DB::transaction(function () use (
            $companyId,
            $employeeId,
            $window,
            $bonus,
            $overtime,
            $deduction,
            $thr,
            $notes,
            $bankAccountNumber,
            $finalize,
            $attributes,
        ): PayrollItem {
            $companyExists = Company::query()
                ->whereNull('deleted_at')
                ->sharedLock()
                ->whereKey($companyId)
                ->exists();

            if (! $companyExists) {
                throw ValidationException::withMessages([
                    'company_id' => ['The selected company is invalid or has been deleted.'],
                ]);
            }

            $employee = Employee::query()
                ->with(['employeePosition', 'payrollGrade', 'taxStatus'])
                ->whereNull('deleted_at')
                ->where('company_id', $companyId)
                ->sharedLock()
                ->find($employeeId);

            if ($employee === null) {
                throw ValidationException::withMessages([
                    'employee_id' => ['The selected employee does not belong to the specified company.'],
                ]);
            }

            $payrollRun = $this->findOrCreateDraftRun($companyId, $window['period'], $window['period_date']);

            $runStatus = $payrollRun->status instanceof PayrollRunStatus
                ? $payrollRun->status
                : PayrollRunStatus::tryFrom((string) $payrollRun->status);

            if (in_array($runStatus, [PayrollRunStatus::APPROVED, PayrollRunStatus::VOID], true)) {
                throw ValidationException::withMessages([
                    'period' => ['Periode payroll ini sudah disetujui atau dibatalkan dan tidak dapat diubah.'],
                ]);
            }

            $existingItem = PayrollItem::query()
                ->whereNull('deleted_at')
                ->where('company_id', $companyId)
                ->where('payroll_run_id', $payrollRun->id)
                ->where('employee_id', $employeeId)
                ->lockForUpdate()
                ->first();

            if ($existingItem !== null) {
                $existingStatus = $existingItem->status instanceof PayrollItemStatus
                    ? $existingItem->status
                    : PayrollItemStatus::tryFrom((string) $existingItem->status);

                if ($existingStatus === PayrollItemStatus::FINALIZED) {
                    throw ValidationException::withMessages([
                        'employee_id' => ['Payroll karyawan ini sudah difinalisasi untuk periode ini.'],
                    ]);
                }
            }

            $employeeType = $this->resolveEmployeeType($employee);

            if ($employeeType === EmployeeType::OUTLET) {
                $attendanceDays = $this->countPosAttendanceDays(
                    $companyId,
                    $employeeId,
                    $window['cutoff_start_date'],
                    $window['cutoff_end_date'],
                );
                $baseSalary = $this->calculateOutletBaseSalary($employee, $attendanceDays);
                $bpjsKesehatan = 0.0;
                $bpjsKetenagakerjaan = 0.0;
                $bonus = 0.0;
                $overtime = 0.0;
                $deduction = 0.0;
                $thr = 0.0;
                $pph21 = 0.0;
                $totalNet = $baseSalary;
                $payrollGroup = PayrollGroup::OUTLET;
            } else {
                $assignments = EmployeeShiftAssignment::query()
                    ->with('employeeShift')
                    ->where('company_id', $companyId)
                    ->where('employee_id', $employeeId)
                    ->whereNull('deleted_at')
                    ->whereDate('effective_date', '<=', $window['cutoff_end_date'])
                    ->where(function ($query) use ($window): void {
                        $query->whereNull('end_date')
                            ->orWhereDate('end_date', '>=', $window['cutoff_start_date']);
                    })
                    ->orderByDesc('effective_date')
                    ->orderByDesc('id')
                    ->get();

                $scheduledDateMap = $this->buildScheduledDateMap(
                    $window['cutoff_start_date'],
                    $window['cutoff_end_date'],
                    $assignments
                );
                $effectiveWorkDays = count($scheduledDateMap);
                $attendanceDays = $employee->is_full_attendance
                    ? $effectiveWorkDays
                    : $this->countAttendanceDays(
                        $companyId,
                        $employeeId,
                        $window['cutoff_start_date'],
                        $window['cutoff_end_date'],
                    );

                $baseSalary = $this->calculateBaseSalary($employee, $attendanceDays, $effectiveWorkDays);
                $bpjs = $this->calculateBpjs($employee, $baseSalary);
                $bpjsKesehatan = $bpjs['bpjs_kesehatan'];
                $bpjsKetenagakerjaan = $bpjs['bpjs_ketenagakerjaan'];

                $pph21 = $this->calculatePph21(
                    $baseSalary,
                    $bpjsKesehatan,
                    $bpjsKetenagakerjaan,
                    $bonus,
                    $overtime,
                    $deduction,
                    $thr,
                    $employee->taxStatus,
                );

                $totalNet = $this->calculateTotalNet(
                    $baseSalary,
                    $bpjsKesehatan,
                    $bpjsKetenagakerjaan,
                    $bonus,
                    $overtime,
                    $deduction,
                    $thr,
                    $pph21,
                );

                $payrollGroup = array_key_exists('payroll_group', $attributes) && $attributes['payroll_group'] !== null
                    ? PayrollGroup::from((string) $attributes['payroll_group'])
                    : $this->resolvePayrollGroup($employee, $existingItem);
            }

            if ($totalNet < 0) {
                throw ValidationException::withMessages([
                    'total_net' => ['Total gaji bersih (Total Net) tidak boleh negatif.'],
                ]);
            }

            if ($totalNet > self::MAX_DECIMAL_18_2) {
                throw ValidationException::withMessages([
                    'total_net' => ['Total gaji bersih melebihi batas maksimal decimal(18,2).'],
                ]);
            }

            $itemPayload = [
                'company_id' => $companyId,
                'payroll_run_id' => $payrollRun->id,
                'employee_id' => $employeeId,
                'employee_position_id' => $employee->employee_position_id,
                'payroll_group' => $payrollGroup->value,
                'attendance_days' => $attendanceDays,
                'bank_account_number' => array_key_exists('bank_account_number', $attributes)
                    ? $bankAccountNumber
                    : $existingItem?->bank_account_number,
                'base_salary' => $baseSalary,
                'bpjs_kesehatan' => $bpjsKesehatan,
                'bpjs_ketenagakerjaan' => $bpjsKetenagakerjaan,
                'bonus' => $bonus,
                'overtime' => $overtime,
                'deduction' => $deduction,
                'thr' => $thr,
                'pph21' => $pph21,
                'total_net' => $totalNet,
                'status' => $finalize ? PayrollItemStatus::FINALIZED->value : PayrollItemStatus::DRAFT->value,
                'notes' => array_key_exists('notes', $attributes) ? $notes : $existingItem?->notes,
                'finalized_by' => $finalize ? auth()->id() : null,
                'finalized_at' => $finalize ? now() : null,
            ];

            if ($existingItem !== null) {
                $existingItem->update($itemPayload);
                $savedItem = $existingItem;
            } else {
                $savedItem = PayrollItem::query()->create($itemPayload);
            }

            PayrollItemService::syncPayrollRunTotals($payrollRun);

            return $savedItem;
        });

        $this->forgetCaches($companyId);

        return $payrollItem->refresh()->load([
            'company',
            'payrollRun',
            'employee.employeePosition',
            'employee.employmentStatus',
            'employee.payrollGrade',
            'employee.taxStatus',
            'employeePosition',
            'finalizer',
        ]);
    }

    private function findOrCreateDraftRun(int $companyId, string $period, string $periodDate): PayrollRun
    {
        $existing = PayrollRun::query()
            ->whereNull('deleted_at')
            ->where('company_id', $companyId)
            ->whereDate('period_date', $periodDate)
            ->lockForUpdate()
            ->first();

        if ($existing !== null) {
            return $existing;
        }

        $baseCode = 'PR-'.$period;
        $code = $baseCode;
        $suffix = 1;
        while (
            PayrollRun::query()
                ->whereNull('deleted_at')
                ->where('company_id', $companyId)
                ->whereRaw('LOWER(code) = ?', [strtolower($code)])
                ->sharedLock()
                ->exists()
        ) {
            $suffix++;
            $code = "{$baseCode}-{$suffix}";
        }

        $baseName = 'Payroll '.$period;
        $name = $baseName;
        $nameSuffix = 1;
        while (
            PayrollRun::query()
                ->whereNull('deleted_at')
                ->where('company_id', $companyId)
                ->whereRaw('LOWER(name) = ?', [strtolower($name)])
                ->sharedLock()
                ->exists()
        ) {
            $nameSuffix++;
            $name = "{$baseName} ({$nameSuffix})";
        }

        return PayrollRun::query()->create([
            'company_id' => $companyId,
            'code' => $code,
            'name' => $name,
            'period_date' => $periodDate,
            'status' => PayrollRunStatus::DRAFT->value,
        ]);
    }

    /**
     * Build a map of scheduled work dates (Y-m-d => true) for an employee across [startDate, endDate]
     * using their active shift assignments (defaulting to Mon–Sat when unassigned).
     *
     * @param  iterable<int, EmployeeShiftAssignment>  $assignments  Pre-ordered by effective_date DESC, id DESC
     * @return array<string, true>
     */
    private function buildScheduledDateMap(
        string $startDate,
        string $endDate,
        iterable $assignments,
    ): array {
        $cursor = CarbonImmutable::parse($startDate)->startOfDay();
        $end = CarbonImmutable::parse($endDate)->startOfDay();

        if ($end->lt($cursor)) {
            return [];
        }

        $normalizedAssignments = [];
        foreach ($assignments as $assignment) {
            if ($assignment->employeeShift === null) {
                continue;
            }
            $normalizedAssignments[] = [
                'start' => $assignment->effective_date->format('Y-m-d'),
                'end' => $assignment->end_date?->format('Y-m-d'),
                'work_days' => $assignment->employeeShift->effectiveWorkDays(),
            ];
        }

        $scheduled = [];
        while ($cursor->lte($end)) {
            $dateStr = $cursor->format('Y-m-d');
            $workDays = EmployeeShift::DEFAULT_WORK_DAYS;

            foreach ($normalizedAssignments as $item) {
                if ($item['start'] <= $dateStr && ($item['end'] === null || $item['end'] >= $dateStr)) {
                    $workDays = $item['work_days'];
                    break;
                }
            }

            if (in_array($cursor->dayOfWeekIso, $workDays, true)) {
                $scheduled[$dateStr] = true;
            }

            $cursor = $cursor->addDay();
        }

        return $scheduled;
    }

    /**
     * @param  iterable<int, EmployeeAttendance>  $records
     * @param  array<string, true>  $nonSundayHolidayMap
     * @param  array<string, true>  $scheduledDateMap
     * @return array{attendance_days: int, scheduled_holiday_days: int, holiday_overtime_days: int}
     */
    private function summarizeAttendanceRecords(
        iterable $records,
        array $nonSundayHolidayMap,
        array $scheduledDateMap,
    ): array {
        $effectiveWorkDays = count($scheduledDateMap);
        $scheduledHolidayMap = array_intersect_key($nonSundayHolidayMap, $scheduledDateMap);
        $workedRegularDates = [];
        $holidayOvertimeDates = [];

        foreach ($records as $record) {
            $dateKey = $record->attendance_date instanceof \DateTimeInterface
                ? $record->attendance_date->format('Y-m-d')
                : CarbonImmutable::parse((string) $record->attendance_date)->format('Y-m-d');

            $statusValue = $record->status instanceof AttendanceStatusEnum
                ? $record->status->value
                : (string) $record->status;

            $isOffDayOrHoliday = isset($nonSundayHolidayMap[$dateKey]) || ! isset($scheduledDateMap[$dateKey]);

            if ($isOffDayOrHoliday) {
                if (in_array($statusValue, [
                    AttendanceStatusEnum::PRESENT->value,
                    AttendanceStatusEnum::LATE->value,
                    AttendanceStatusEnum::OVERTIME->value,
                ], true)) {
                    $holidayOvertimeDates[$dateKey] = true;
                }

                continue;
            }

            if ($statusValue === AttendanceStatusEnum::OVERTIME->value) {
                $holidayOvertimeDates[$dateKey] = true;
            }

            if (in_array($statusValue, AttendanceStatusEnum::workingDayValues(), true)) {
                $workedRegularDates[$dateKey] = true;
            }
        }

        return [
            'attendance_days' => min($effectiveWorkDays, count($workedRegularDates) + count($scheduledHolidayMap)),
            'scheduled_holiday_days' => count($scheduledHolidayMap),
            'holiday_overtime_days' => count($holidayOvertimeDates),
        ];
    }

    private function resolveEmployeeType(Employee $employee): EmployeeType
    {
        if ($employee->employee_type instanceof EmployeeType) {
            return $employee->employee_type;
        }

        return EmployeeType::tryFrom((string) ($employee->employee_type ?? '')) ?? EmployeeType::OFFICE;
    }

    private function resolvePayrollGroup(Employee $employee, ?PayrollItem $existing = null): PayrollGroup
    {
        if ($this->resolveEmployeeType($employee) === EmployeeType::OUTLET) {
            return PayrollGroup::OUTLET;
        }

        if ($existing !== null) {
            if ($existing->payroll_group instanceof PayrollGroup) {
                return $existing->payroll_group;
            }

            $parsed = PayrollGroup::tryFrom((string) $existing->payroll_group);
            if ($parsed !== null) {
                return $parsed;
            }
        }

        $positionName = strtolower((string) ($employee->employeePosition?->name ?? ''));
        if ($positionName !== '' && str_contains($positionName, 'outlet')) {
            return PayrollGroup::OUTLET;
        }

        return PayrollGroup::OFFICE;
    }

    private function forgetCaches(int $companyId): void
    {
        PayrollItemService::forgetListCache();
        PayrollRunService::forgetListCache();
        Cache::forget(ChoService::CACHE_KEY);
        ActiveCompany::forgetCompanyCache($companyId);
    }
}
