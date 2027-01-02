<?php

use App\Enums\AttendanceStatusEnum;
use App\Enums\EmployeeType;
use App\Enums\PayrollGroup;
use App\Enums\PayrollItemStatus;
use App\Enums\PayrollRunStatus;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeAttendance;
use App\Models\EmployeePosition;
use App\Models\EmployeeShift;
use App\Models\EmployeeShiftAssignment;
use App\Models\EmploymentStatus;
use App\Models\Holiday;
use App\Models\PayrollGrade;
use App\Models\PayrollRun;
use App\Models\PosAttendanceLog;
use App\Models\TaxStatus;
use App\Modules\CHO\Services\PayrollService;
use App\Support\ActiveCompany;
use Illuminate\Support\Facades\Cache;

describe('PayrollService & Input Payroll CHO workflow', function () {
    beforeEach(function () {
        Cache::flush();
        ActiveCompany::clear();
        actingAsErpUser();
    });

    it('exposes cutoff and effective work days constants and resolves cutoff windows', function () {
        expect(PayrollService::CUTOFF_DAY)->toBe(21);
        expect(PayrollService::PERIOD_START_DAY)->toBe(22);
        expect(PayrollService::EFFECTIVE_WORK_DAYS)->toBe(25);

        $service = app(PayrollService::class);
        $janWindow = $service->resolvePeriodWindow('2026-01');

        expect($janWindow)->toBe([
            'period' => '2026-01',
            'period_date' => '2026-01-01',
            'cutoff_start_date' => '2025-12-22',
            'cutoff_end_date' => '2026-01-21',
        ]);
    });

    it('calculates PPh 21 accurately using Pasal 17 annualized brackets and PTKP', function () {
        $service = app(PayrollService::class);

        $tk0 = TaxStatus::factory()->create([
            'code' => 'TK/0',
            'name' => 'Tidak Kawin / 0 Tanggungan',
        ]);
        $k0 = TaxStatus::factory()->create([
            'code' => 'K/0',
            'name' => 'Kawin / 0 Tanggungan',
        ]);

        // Below PTKP -> 0
        expect($service->calculatePph21(2416600, 24166, 48332, 2458898, 0, 402600, 0, $tk0))
            ->toBe(0.0);

        // TK/0: (2,416,600 + 3,454,898 - 24,166 - 48,332 - 402,600) = 5,396,400 -> 31,325
        expect($service->calculatePph21(2416600, 24166, 48332, 3454898, 0, 402600, 0, $tk0))
            ->toBe(31325.0);

        // K/0: (2,416,600 + 3,039,800) = 5,456,400 -> 15,425
        expect($service->calculatePph21(2416600, 0, 0, 3039800, 0, 0, 0, $k0))
            ->toBe(15425.0);

        // TK/0: (2,416,600 + 3,926,360) = 6,342,960 -> 76,288
        expect($service->calculatePph21(2416600, 0, 0, 3926360, 0, 0, 0, $tk0))
            ->toBe(76288.0);
    });

    it('builds workspace from EmployeeAttendance cutoff window with Mon-Sat effective work days, saves draft, finalizes row, and locks finalized row', function () {
        $company = Company::factory()->create(['name' => 'CV Area 31']);
        $otherCompany = Company::factory()->create(['name' => 'PT. Other']);

        $posSpv = EmployeePosition::factory()->create(['name' => 'SPV']);
        $posOutlet = EmployeePosition::factory()->create(['name' => 'Outlet']);

        $gradeOffice = PayrollGrade::factory()->create([
            'grade' => 2,
            'sub_grade' => 'A',
            'base_salary' => 2416600,
            'position_allowance' => 0,
            'total_gross' => 2416600,
            'bpjs_kesehatan_employee' => 24166,
            'bpjs_ketenagakerjaan_employee' => 48332,
        ]);
        $gradeOutlet = PayrollGrade::factory()->create([
            'grade' => 1,
            'sub_grade' => 'A',
            'base_salary' => 2700000, // 100,000 per day for 27 Mon-Sat effective days in 2026-01
            'position_allowance' => 0,
            'total_gross' => 2700000,
            'bpjs_kesehatan_employee' => 27000,
            'bpjs_ketenagakerjaan_employee' => 54000,
        ]);

        $tk0 = TaxStatus::factory()->create([
            'code' => 'TK/0',
            'name' => 'Tidak Kawin 0',
        ]);

        $officeEmp = Employee::factory()->create([
            'company_id' => $company->id,
            'employee_position_id' => $posSpv->id,
            'payroll_grade_id' => $gradeOffice->id,
            'tax_status_id' => $tk0->id,
            'name' => 'Andre Febrian',
            'bpjs_kesehatan' => '000111222',
            'bpjs_ketenagakerjaan' => '1900111222',
        ]);

        $outletEmp = Employee::factory()->create([
            'company_id' => $company->id,
            'employee_position_id' => $posOutlet->id,
            'payroll_grade_id' => $gradeOutlet->id,
            'tax_status_id' => $tk0->id,
            'name' => 'Siti Outlet',
            'bpjs_kesehatan' => null,
            'bpjs_ketenagakerjaan' => null,
        ]);

        // Employee in another company must not appear
        Employee::factory()->create([
            'company_id' => $otherCompany->id,
            'name' => 'Orang Luar',
        ]);

        // Office employee: all 27 Mon-Sat days within 2025-12-22..2026-01-21
        $cursor = \Carbon\CarbonImmutable::parse('2025-12-22');
        $monSatDates = [];
        while ($cursor->lte(\Carbon\CarbonImmutable::parse('2026-01-21'))) {
            if ($cursor->dayOfWeekIso !== 7) {
                $monSatDates[] = $cursor->format('Y-m-d');
            }
            $cursor = $cursor->addDay();
        }
        expect(count($monSatDates))->toBe(27);

        foreach ($monSatDates as $idx => $dateStr) {
            EmployeeAttendance::factory()->create([
                'company_id' => $company->id,
                'employee_id' => $officeEmp->id,
                'attendance_date' => $dateStr,
                'status' => $idx === 26 ? AttendanceStatusEnum::LATE : AttendanceStatusEnum::PRESENT,
            ]);
        }
        // Non-worked & out-of-window attendance records should NOT be counted
        EmployeeAttendance::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $officeEmp->id,
            'attendance_date' => '2026-01-18', // Sunday with ABSENT status
            'status' => AttendanceStatusEnum::ABSENT,
        ]);
        EmployeeAttendance::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $officeEmp->id,
            'attendance_date' => '2025-12-21', // before cutoff start 2025-12-22
            'status' => AttendanceStatusEnum::PRESENT,
        ]);
        EmployeeAttendance::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $officeEmp->id,
            'attendance_date' => '2026-01-22', // after cutoff end 2026-01-21
            'status' => AttendanceStatusEnum::PRESENT,
        ]);

        // Outlet employee: 18 Mon-Sat attended days within cutoff -> 18/27 * 2,700,000 = 1,800,000
        for ($i = 0; $i < 18; $i++) {
            EmployeeAttendance::factory()->create([
                'company_id' => $company->id,
                'employee_id' => $outletEmp->id,
                'attendance_date' => $monSatDates[$i],
                'status' => AttendanceStatusEnum::PRESENT,
            ]);
        }

        // 1. Workspace GET
        $workspaceRes = $this->getJson("/api/v1/modules/cho/payroll/workspace?company_id={$company->id}&period=2026-01");
        $workspaceRes->assertOk()
            ->assertJsonPath('data.period', '2026-01')
            ->assertJsonPath('data.period_date', '2026-01-01')
            ->assertJsonPath('data.cutoff_start_date', '2025-12-22')
            ->assertJsonPath('data.cutoff_end_date', '2026-01-21')
            ->assertJsonPath('data.cutoff_day', 21)
            ->assertJsonPath('data.effective_work_days', 27)
            ->assertJsonPath('data.public_holiday_days', 0)
            ->assertJsonPath('data.payroll_run', null)
            ->assertJsonCount(2, 'data.rows');

        $rows = collect($workspaceRes->json('data.rows'))->keyBy('employee_id');
        expect($rows[$officeEmp->id]['attendance_days'])->toBe(27);
        expect((float) $rows[$officeEmp->id]['base_salary'])->toBe(2416600.0);
        expect((float) $rows[$officeEmp->id]['bpjs_kesehatan'])->toBe(24166.0);
        expect((float) $rows[$officeEmp->id]['bpjs_ketenagakerjaan'])->toBe(48332.0);
        expect($rows[$officeEmp->id]['payroll_group'])->toBe(PayrollGroup::OFFICE->value);
        expect($rows[$officeEmp->id]['status'])->toBe(PayrollItemStatus::DRAFT->value);
        expect($rows[$officeEmp->id]['employee']['employment_status']['name'] ?? null)->not->toBeNull();
        expect($rows[$officeEmp->id]['employee']['payroll_grade']['id'] ?? null)->toBe($gradeOffice->id);

        expect($rows[$outletEmp->id]['attendance_days'])->toBe(18);
        expect((float) $rows[$outletEmp->id]['base_salary'])->toBe(1800000.0);
        expect((float) $rows[$outletEmp->id]['bpjs_kesehatan'])->toBe(0.0);
        expect((float) $rows[$outletEmp->id]['bpjs_ketenagakerjaan'])->toBe(0.0);
        expect($rows[$outletEmp->id]['payroll_group'])->toBe(PayrollGroup::OUTLET->value);

        // 2. Save draft row for office employee (Bonus 3,454,898, Potongan 402,600 -> PPh21 31,325)
        $saveRes = $this->postJson('/api/v1/modules/cho/payroll/save-row', [
            'company_id' => $company->id,
            'employee_id' => $officeEmp->id,
            'period' => '2026-01',
            'bonus' => 3454898,
            'overtime' => 0,
            'deduction' => 402600,
            'thr' => 0,
        ]);

        $saveRes->assertSuccessful()
            ->assertJsonPath('data.status', PayrollItemStatus::DRAFT->value)
            ->assertJsonPath('data.attendance_days', 27);

        expect((float) $saveRes->json('data.pph21'))->toBe(31325.0);
        // Total Net = (2416600 + 3454898) - (24166 + 48332 + 402600 + 31325) = 5365075
        expect((float) $saveRes->json('data.total_net'))->toBe(5365075.0);

        $payrollRun = PayrollRun::query()
            ->where('company_id', $company->id)
            ->whereDate('period_date', '2026-01-01')
            ->first();
        expect($payrollRun)->not->toBeNull();
        expect($payrollRun->status)->toBe(PayrollRunStatus::DRAFT);
        expect((float) $payrollRun->total_pph21)->toBe(31325.0);
        expect((float) $payrollRun->total_net)->toBe(5365075.0);

        // 3. Finalize row (with Idempotency-Key)
        $finalizePayload = [
            'company_id' => $company->id,
            'employee_id' => $officeEmp->id,
            'period' => '2026-01',
            'bonus' => 3454898,
            'overtime' => 100000,
            'deduction' => 402600,
            'thr' => 0,
        ];
        $finalizeRes = $this->postJson(
            '/api/v1/modules/cho/payroll/finalize-row',
            $finalizePayload,
            ['Idempotency-Key' => 'finalize-office-2026-01']
        );

        $finalizeRes->assertOk()
            ->assertJsonPath('data.status', PayrollItemStatus::FINALIZED->value)
            ->assertJsonPath('data.finalized_by', auth()->id())
            ->assertJsonPath('data.employee.payroll_grade.id', $gradeOffice->id);
        expect($finalizeRes->json('data.employee.employment_status.name'))->not->toBeNull();
        expect($finalizeRes->json('data.finalized_at'))->not->toBeNull();

        $replayFinalize = $this->postJson(
            '/api/v1/modules/cho/payroll/finalize-row',
            $finalizePayload,
            ['Idempotency-Key' => 'finalize-office-2026-01']
        );
        $replayFinalize->assertOk();
        expect($replayFinalize->headers->get('X-Idempotency-Replayed'))->toBe('true');

        $finalizedItemId = $finalizeRes->json('data.id');

        // 4. Attempting to modify or re-finalize the finalized row returns 422
        $this->postJson('/api/v1/modules/cho/payroll/save-row', [
            'company_id' => $company->id,
            'employee_id' => $officeEmp->id,
            'period' => '2026-01',
            'bonus' => 9999999,
        ])->assertUnprocessable()->assertJsonValidationErrors(['employee_id']);

        $this->postJson('/api/v1/modules/cho/payroll/finalize-row', [
            'company_id' => $company->id,
            'employee_id' => $officeEmp->id,
            'period' => '2026-01',
            'bonus' => 9999999,
        ])->assertUnprocessable()->assertJsonValidationErrors(['employee_id']);

        $this->patchJson("/api/v1/modules/cho/payroll-items/{$finalizedItemId}", [
            'bonus' => 1000,
        ])->assertUnprocessable()->assertJsonValidationErrors(['payroll_item']);

        $this->deleteJson("/api/v1/modules/cho/payroll-items/{$finalizedItemId}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['payroll_item']);

        // 5. Meanwhile, outlet employee in the SAME period can still be finalized independently
        $this->postJson('/api/v1/modules/cho/payroll/finalize-row', [
            'company_id' => $company->id,
            'employee_id' => $outletEmp->id,
            'period' => '2026-01',
            'bonus' => 0,
            'overtime' => 0,
            'deduction' => 0,
            'thr' => 0,
        ])->assertSuccessful()
            ->assertJsonPath('data.status', PayrollItemStatus::FINALIZED->value);
    });

    it('treats employees with is_full_attendance=true as perfect period attendance even without attendance records', function () {
        $company = Company::factory()->create(['name' => 'PT. Fixed Attendance']);
        $position = EmployeePosition::factory()->create(['name' => 'Director']);
        $grade = PayrollGrade::factory()->create([
            'grade' => 4,
            'sub_grade' => 'A',
            'base_salary' => 10000000,
            'position_allowance' => 2000000,
        ]);
        $tk0 = TaxStatus::factory()->create(['code' => 'TK/0', 'name' => 'TK/0']);

        $fixedEmp = Employee::factory()->create([
            'company_id' => $company->id,
            'employee_position_id' => $position->id,
            'payroll_grade_id' => $grade->id,
            'tax_status_id' => $tk0->id,
            'name' => 'Rina Direktur',
            'bpjs_kesehatan' => '000999888',
            'bpjs_ketenagakerjaan' => '1900999888',
            'is_full_attendance' => true,
        ]);

        // Zero attendance records exist in 2026-01 cutoff window, yet workspace uses 27/27 Mon-Sat effective days
        $workspaceRes = $this->getJson("/api/v1/modules/cho/payroll/workspace?company_id={$company->id}&period=2026-01")
            ->assertOk()
            ->assertJsonCount(1, 'data.rows');

        $row = $workspaceRes->json('data.rows.0');
        expect($row['employee_id'])->toBe($fixedEmp->id);
        expect($row['is_full_attendance'])->toBeTrue();
        expect($row['employee']['is_full_attendance'])->toBeTrue();
        expect($row['attendance_days'])->toBe(27);
        expect((float) $row['base_salary'])->toBe(12000000.0);

        // Save and finalize also compute 27 attendance_days and full 12,000,000 base_salary
        $saveRes = $this->postJson('/api/v1/modules/cho/payroll/save-row', [
            'company_id' => $company->id,
            'employee_id' => $fixedEmp->id,
            'period' => '2026-01',
        ])->assertSuccessful();

        expect($saveRes->json('data.attendance_days'))->toBe(27);
        expect((float) $saveRes->json('data.base_salary'))->toBe(12000000.0);

        $finalizeRes = $this->postJson('/api/v1/modules/cho/payroll/finalize-row', [
            'company_id' => $company->id,
            'employee_id' => $fixedEmp->id,
            'period' => '2026-01',
        ])->assertOk();

        expect($finalizeRes->json('data.attendance_days'))->toBe(27);
        expect((float) $finalizeRes->json('data.base_salary'))->toBe(12000000.0);
        expect($finalizeRes->json('data.status'))->toBe(PayrollItemStatus::FINALIZED->value);
    });

    it('counts non-Sunday public holidays automatically toward attendance_days and flags real work on public holidays as Lembur without double-counting', function () {
        $company = Company::factory()->create(['name' => 'PT. Holiday Payroll']);
        $position = EmployeePosition::factory()->create(['name' => 'Staff']);
        $grade = PayrollGrade::factory()->create([
            'grade' => 1,
            'sub_grade' => 'B',
            'base_salary' => 2700000, // 100,000 per day for 27 Mon-Sat days in 2026-01
            'position_allowance' => 0,
        ]);
        $tk0 = TaxStatus::factory()->create(['code' => 'TK/0', 'name' => 'TK/0']);

        $staff = Employee::factory()->create([
            'company_id' => $company->id,
            'employee_position_id' => $position->id,
            'payroll_grade_id' => $grade->id,
            'tax_status_id' => $tk0->id,
            'name' => 'Agus Libur',
            'is_full_attendance' => false,
        ]);

        // Two non-Sunday public holidays in 2026-01 cutoff (2025-12-25 Thu, 2026-01-01 Thu)
        // plus one Sunday public holiday (2026-01-18 Sun) which must NOT be counted automatically.
        Holiday::factory()->create(['holiday_date' => '2025-12-25', 'name' => 'Hari Raya Natal']);
        Holiday::factory()->create(['holiday_date' => '2026-01-01', 'name' => 'Tahun Baru 2026']);
        Holiday::factory()->create(['holiday_date' => '2026-01-18', 'name' => 'Libur Minggu']);

        // Staff worked 5 regular days (Mon-Fri 2026-01-05..09) + clocked in on 2026-01-01 (Lembur)
        foreach (['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09'] as $workday) {
            EmployeeAttendance::factory()->create([
                'company_id' => $company->id,
                'employee_id' => $staff->id,
                'attendance_date' => $workday,
                'status' => AttendanceStatusEnum::PRESENT,
            ]);
        }
        EmployeeAttendance::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $staff->id,
            'attendance_date' => '2026-01-01',
            'status' => AttendanceStatusEnum::OVERTIME,
        ]);

        // Expected:
        // - effective_work_days = 27 (Mon-Sat, includes non-Sunday public holidays)
        // - public_holiday_days = 2 (2025-12-25, 2026-01-01; Sunday 2026-01-18 excluded)
        // - attendance_days = 5 regular + 2 non-Sunday holidays = 7 (2026-01-01 NOT double-counted)
        // - holiday_overtime_days = 1 (worked on 2026-01-01)
        // - base_salary = 7 / 27 * 2,700,000 = 700,000
        $workspaceRes = $this->getJson("/api/v1/modules/cho/payroll/workspace?company_id={$company->id}&period=2026-01")
            ->assertOk()
            ->assertJsonPath('data.effective_work_days', 27)
            ->assertJsonPath('data.public_holiday_days', 2);

        $row = $workspaceRes->json('data.rows.0');
        expect($row['attendance_days'])->toBe(7);
        expect($row['holiday_overtime_days'])->toBe(1);
        expect((float) $row['base_salary'])->toBe(700000.0);

        $saveRes = $this->postJson('/api/v1/modules/cho/payroll/save-row', [
            'company_id' => $company->id,
            'employee_id' => $staff->id,
            'period' => '2026-01',
        ])->assertSuccessful();

        expect($saveRes->json('data.attendance_days'))->toBe(7);
        expect((float) $saveRes->json('data.base_salary'))->toBe(700000.0);
    });

    it('computes per-shift effective_work_days for Mon-Fri (with Saturday scans as Lembur) and Mon-Sat half-day shifts (Saturday counts as 1 full day)', function () {
        $company = Company::factory()->create(['name' => 'PT. Multi Shift']);
        $position = EmployeePosition::factory()->create(['name' => 'Staff']);
        $grade = PayrollGrade::factory()->create([
            'grade' => 1,
            'sub_grade' => 'C',
            'base_salary' => 2300000, // 100,000/day for 23 Mon-Fri days in 2026-01 cutoff
            'position_allowance' => 0,
        ]);
        $tk0 = TaxStatus::factory()->create(['code' => 'TK/0', 'name' => 'TK/0']);

        $monFriShift = EmployeeShift::factory()->create([
            'company_id' => $company->id,
            'name' => 'Mon-Fri 9-5',
            'start_time' => '09:00:00',
            'end_time' => '17:00:00',
            'work_days' => [1, 2, 3, 4, 5],
        ]);
        $halfSatShift = EmployeeShift::factory()->create([
            'company_id' => $company->id,
            'name' => 'Mon-Sat Half Sat',
            'start_time' => '09:00:00',
            'end_time' => '17:00:00',
            'work_days' => [1, 2, 3, 4, 5, 6],
            'saturday_start_time' => '09:00:00',
            'saturday_end_time' => '13:00:00',
        ]);

        $monFriEmp = Employee::factory()->create([
            'company_id' => $company->id,
            'employee_position_id' => $position->id,
            'payroll_grade_id' => $grade->id,
            'tax_status_id' => $tk0->id,
            'name' => 'Dina MonFri',
            'is_full_attendance' => false,
        ]);
        $halfSatEmp = Employee::factory()->create([
            'company_id' => $company->id,
            'employee_position_id' => $position->id,
            'payroll_grade_id' => $grade->id,
            'tax_status_id' => $tk0->id,
            'name' => 'Budi HalfSat',
            'is_full_attendance' => false,
        ]);

        EmployeeShiftAssignment::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $monFriEmp->id,
            'employee_shift_id' => $monFriShift->id,
            'effective_date' => '2025-12-01',
        ]);
        EmployeeShiftAssignment::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $halfSatEmp->id,
            'employee_shift_id' => $halfSatShift->id,
            'effective_date' => '2025-12-01',
        ]);

        // Public holidays in 2026-01 cutoff (2025-12-22..2026-01-21):
        // - 2026-01-01 (Thursday) -> scheduled for both Mon-Fri and Mon-Sat
        // - 2026-01-10 (Saturday) -> scheduled ONLY for Mon-Sat, NOT for Mon-Fri
        Holiday::factory()->create(['holiday_date' => '2026-01-01', 'name' => 'Tahun Baru']);
        Holiday::factory()->create(['holiday_date' => '2026-01-10', 'name' => 'Libur Sabtu']);

        // Count Mon-Fri days in 2025-12-22..2026-01-21 (should be 23) and attend all 22 non-holiday Mon-Fri days
        $cursor = \Carbon\CarbonImmutable::parse('2025-12-22');
        $monFriDates = [];
        while ($cursor->lte(\Carbon\CarbonImmutable::parse('2026-01-21'))) {
            if ($cursor->dayOfWeekIso <= 5) {
                $monFriDates[] = $cursor->format('Y-m-d');
            }
            $cursor = $cursor->addDay();
        }
        expect(count($monFriDates))->toBe(23);

        foreach ($monFriDates as $dateStr) {
            if ($dateStr === '2026-01-01') {
                continue; // rest on Thursday holiday -> credited automatically
            }
            EmployeeAttendance::factory()->create([
                'company_id' => $company->id,
                'employee_id' => $monFriEmp->id,
                'attendance_date' => $dateStr,
                'status' => AttendanceStatusEnum::PRESENT,
            ]);
        }

        // Mon-Fri employee also works on non-holiday Saturday 2026-01-17 (Lembur)
        EmployeeAttendance::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $monFriEmp->id,
            'attendance_date' => '2026-01-17',
            'status' => AttendanceStatusEnum::OVERTIME,
        ]);

        // Half-Sat employee attends 1 non-holiday Saturday (2026-01-17) -> counts as 1 full day + 2 non-Sunday holidays = 3 days
        EmployeeAttendance::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $halfSatEmp->id,
            'attendance_date' => '2026-01-17',
            'status' => AttendanceStatusEnum::PRESENT,
        ]);

        $workspaceRes = $this->getJson("/api/v1/modules/cho/payroll/workspace?company_id={$company->id}&period=2026-01")
            ->assertOk();

        $rows = collect($workspaceRes->json('data.rows'))->keyBy('employee_id');

        // Mon-Fri employee: 22 worked + 1 Thu holiday = 23 / 23 -> 100% of 2,300,000 + 1 Lembur day
        expect($rows[$monFriEmp->id]['effective_work_days'])->toBe(23);
        expect($rows[$monFriEmp->id]['public_holiday_days'])->toBe(1);
        expect($rows[$monFriEmp->id]['attendance_days'])->toBe(23);
        expect($rows[$monFriEmp->id]['holiday_overtime_days'])->toBe(1);
        expect((float) $rows[$monFriEmp->id]['base_salary'])->toBe(2300000.0);

        // Mon-Sat half-day employee: 1 worked Saturday (1 full day) + 2 Mon-Sat holidays = 3 / 27
        expect($rows[$halfSatEmp->id]['effective_work_days'])->toBe(27);
        expect($rows[$halfSatEmp->id]['public_holiday_days'])->toBe(2);
        expect($rows[$halfSatEmp->id]['attendance_days'])->toBe(3);
        expect($rows[$halfSatEmp->id]['holiday_overtime_days'])->toBe(0);
    });

    it('counts paid_leave toward working days and base_salary while excluding unpaid leave, sick, and absent', function () {
        $company = Company::factory()->create(['name' => 'PT. Leave Payroll']);
        $position = EmployeePosition::factory()->create(['name' => 'Staff']);
        $grade = PayrollGrade::factory()->create([
            'grade' => 1,
            'sub_grade' => 'D',
            'base_salary' => 2700000, // 100,000/day across 27 Mon-Sat days in 2026-01 cutoff
            'position_allowance' => 0,
        ]);
        $tk0 = TaxStatus::factory()->create(['code' => 'TK/0', 'name' => 'TK/0']);

        $employee = Employee::factory()->create([
            'company_id' => $company->id,
            'employee_position_id' => $position->id,
            'payroll_grade_id' => $grade->id,
            'tax_status_id' => $tk0->id,
            'name' => 'Dewi Cuti',
            'is_full_attendance' => false,
        ]);

        // 2026-01 cutoff (2025-12-22..2026-01-21):
        // - 2026-01-05 (Mon), 2026-01-06 (Tue): PRESENT -> 2 working days
        // - 2026-01-07 (Wed), 2026-01-08 (Thu): PAID_LEAVE -> 2 working days
        // - 2026-01-09 (Fri): LEAVE (unpaid izin) -> 0 working days
        // - 2026-01-10 (Sat): SICK -> 0 working days
        // - 2026-01-12 (Mon): ABSENT -> 0 working days
        // - 2026-01-18 (Sun, off-day): PAID_LEAVE -> 0 working days, 0 holiday overtime
        foreach (['2026-01-05', '2026-01-06'] as $presentDate) {
            EmployeeAttendance::factory()->create([
                'company_id' => $company->id,
                'employee_id' => $employee->id,
                'attendance_date' => $presentDate,
                'status' => AttendanceStatusEnum::PRESENT,
            ]);
        }
        foreach (['2026-01-07', '2026-01-08', '2026-01-18'] as $paidLeaveDate) {
            EmployeeAttendance::factory()->create([
                'company_id' => $company->id,
                'employee_id' => $employee->id,
                'attendance_date' => $paidLeaveDate,
                'status' => AttendanceStatusEnum::PAID_LEAVE,
            ]);
        }
        EmployeeAttendance::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $employee->id,
            'attendance_date' => '2026-01-09',
            'status' => AttendanceStatusEnum::LEAVE,
        ]);
        EmployeeAttendance::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $employee->id,
            'attendance_date' => '2026-01-10',
            'status' => AttendanceStatusEnum::SICK,
        ]);
        EmployeeAttendance::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $employee->id,
            'attendance_date' => '2026-01-12',
            'status' => AttendanceStatusEnum::ABSENT,
        ]);

        // Expected: 2 PRESENT + 2 scheduled PAID_LEAVE = 4 attendance_days -> 400,000 base_salary
        $workspaceRes = $this->getJson("/api/v1/modules/cho/payroll/workspace?company_id={$company->id}&period=2026-01")
            ->assertOk()
            ->assertJsonPath('data.effective_work_days', 27);

        $row = $workspaceRes->json('data.rows.0');
        expect($row['attendance_days'])->toBe(4);
        expect($row['holiday_overtime_days'])->toBe(0);
        expect((float) $row['base_salary'])->toBe(400000.0);

        $saveRes = $this->postJson('/api/v1/modules/cho/payroll/save-row', [
            'company_id' => $company->id,
            'employee_id' => $employee->id,
            'period' => '2026-01',
        ])->assertSuccessful();

        expect($saveRes->json('data.attendance_days'))->toBe(4);
        expect((float) $saveRes->json('data.base_salary'))->toBe(400000.0);
    });

    it('calculates outlet employee payroll strictly from daily_payroll_amount multiplied by paired POS attendance within cutoff window', function () {
        config()->set('pos_sync.secret', 'shared-sync-secret');

        $company = Company::factory()->create(['name' => 'PT. Outlet Daily']);
        $posCrew = EmployeePosition::factory()->create(['name' => 'Crew Outlet']);
        $statusHarian = EmploymentStatus::factory()->create(['name' => 'Pegawai Harian']);

        $outletEmp = Employee::factory()->create([
            'company_id' => $company->id,
            'employee_type' => EmployeeType::OUTLET->value,
            'employee_position_id' => $posCrew->id,
            'employment_status_id' => $statusHarian->id,
            'payroll_grade_id' => null,
            'tax_status_id' => null,
            'daily_payroll_amount' => 110000.0,
            'is_full_attendance' => false,
            'bpjs_kesehatan' => '000123',
            'bpjs_ketenagakerjaan' => '1900123',
        ]);

        // Push POS attendance records via signed endpoint:
        // - 2025-12-22 (in cutoff): paired check-in + check-out (COUNTED = 1)
        // - 2025-12-23 (in cutoff): two pairs on same day (COUNTED once = 2)
        // - 2025-12-24 (in cutoff): check-in ONLY without check-out (NOT counted)
        // - 2025-12-25 (in cutoff): paired but verification_status = tidak_sesuai (NOT counted)
        // - 2025-12-21 (before cutoff start 2025-12-22): paired (NOT counted)
        // - 2026-01-21 (cutoff end): paired check-in + check-out (COUNTED = 3)
        $payload = [
            'attendances' => [
                [
                    'pos_attendance_log_id' => 1001,
                    'employee_erp_id' => $outletEmp->id,
                    'outlet_erp_id' => 10,
                    'attendance_date' => '2025-12-22',
                    'checked_in_at' => '2025-12-22T08:00:00+07:00',
                    'checked_out_at' => '2025-12-22T16:00:00+07:00',
                    'verification_status' => 'sesuai',
                ],
                [
                    'pos_attendance_log_id' => 1002,
                    'employee_erp_id' => $outletEmp->id,
                    'outlet_erp_id' => 10,
                    'attendance_date' => '2025-12-23',
                    'checked_in_at' => '2025-12-23T08:00:00+07:00',
                    'checked_out_at' => '2025-12-23T12:00:00+07:00',
                    'verification_status' => 'menunggu',
                ],
                [
                    'pos_attendance_log_id' => 1003,
                    'employee_erp_id' => $outletEmp->id,
                    'outlet_erp_id' => 10,
                    'attendance_date' => '2025-12-23',
                    'checked_in_at' => '2025-12-23T13:00:00+07:00',
                    'checked_out_at' => '2025-12-23T17:00:00+07:00',
                    'verification_status' => 'sesuai',
                ],
                [
                    'pos_attendance_log_id' => 1004,
                    'employee_erp_id' => $outletEmp->id,
                    'outlet_erp_id' => 10,
                    'attendance_date' => '2025-12-24',
                    'checked_in_at' => '2025-12-24T08:00:00+07:00',
                    'checked_out_at' => null,
                    'verification_status' => 'sesuai',
                ],
                [
                    'pos_attendance_log_id' => 1005,
                    'employee_erp_id' => $outletEmp->id,
                    'outlet_erp_id' => 10,
                    'attendance_date' => '2025-12-25',
                    'checked_in_at' => '2025-12-25T08:00:00+07:00',
                    'checked_out_at' => '2025-12-25T16:00:00+07:00',
                    'verification_status' => 'tidak_sesuai',
                ],
                [
                    'pos_attendance_log_id' => 1006,
                    'employee_erp_id' => $outletEmp->id,
                    'outlet_erp_id' => 10,
                    'attendance_date' => '2025-12-21',
                    'checked_in_at' => '2025-12-21T08:00:00+07:00',
                    'checked_out_at' => '2025-12-21T16:00:00+07:00',
                    'verification_status' => 'sesuai',
                ],
                [
                    'pos_attendance_log_id' => 1007,
                    'employee_erp_id' => $outletEmp->id,
                    'outlet_erp_id' => 10,
                    'attendance_date' => '2026-01-21',
                    'checked_in_at' => '2026-01-21T08:00:00+07:00',
                    'checked_out_at' => '2026-01-21T16:00:00+07:00',
                    'verification_status' => 'sesuai',
                ],
            ],
        ];

        $body = json_encode($payload, JSON_THROW_ON_ERROR);
        $ts = (string) now()->timestamp;
        $sig = hash_hmac('sha256', $ts.'.'.$body, 'shared-sync-secret');

        $this->withHeaders([
            'X-Pos-Sync-Timestamp' => $ts,
            'X-Pos-Sync-Signature' => $sig,
        ])->postJson('/api/v1/pos-sync/attendance', $payload)
            ->assertOk()
            ->assertJsonPath('synced', 7);

        expect(PosAttendanceLog::query()->count())->toBe(7);

        $workspaceRes = $this->getJson("/api/v1/modules/cho/payroll/workspace?company_id={$company->id}&period=2026-01")
            ->assertOk();

        $row = $workspaceRes->json('data.rows.0');
        expect($row['employee_type'])->toBe('outlet')
            ->and((float) $row['daily_payroll_amount'])->toBe(110000.0)
            ->and($row['attendance_days'])->toBe(3)
            ->and($row['effective_work_days'])->toBe(PayrollService::EFFECTIVE_WORK_DAYS)
            ->and((float) $row['base_salary'])->toBe(330000.0)
            ->and((float) $row['bpjs_kesehatan'])->toBe(0.0)
            ->and((float) $row['bpjs_ketenagakerjaan'])->toBe(0.0)
            ->and((float) $row['pph21'])->toBe(0.0)
            ->and((float) $row['total_net'])->toBe(330000.0);

        $finalizeRes = $this->postJson('/api/v1/modules/cho/payroll/finalize-row', [
            'company_id' => $company->id,
            'employee_id' => $outletEmp->id,
            'period' => '2026-01',
            'bonus' => 50000, // ignored for outlet employees
        ])->assertSuccessful();

        expect((float) $finalizeRes->json('data.base_salary'))->toBe(330000.0)
            ->and((float) $finalizeRes->json('data.bonus'))->toBe(0.0)
            ->and((float) $finalizeRes->json('data.pph21'))->toBe(0.0)
            ->and((float) $finalizeRes->json('data.total_net'))->toBe(330000.0)
            ->and($finalizeRes->json('data.payroll_group'))->toBe('outlet');
    });
});
