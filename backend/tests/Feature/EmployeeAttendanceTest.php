<?php

use App\Enums\AttendanceStatusEnum;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeAttendance;
use App\Models\EmployeePosition;
use App\Models\EmployeeShift;
use App\Models\EmployeeShiftAssignment;
use App\Models\EmployeeTeam;
use App\Models\EmployeeTeamAssignment;
use App\Models\Holiday;
use App\Modules\HR\Actions\RecordAttendanceAction;
use App\Modules\HR\Services\EmployeeAttendanceService;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Cache;

describe('EmployeeAttendance HR module', function () {
    beforeEach(function () {
        Cache::flush();
        actingAsErpUser();
    });

    it('supports CRUD, computed late/overtime metrics, QueryBuilder filtering/sorting/includes, caching, and JsonResource structure', function () {
        $companyA = Company::factory()->create(['name' => 'PT. Foodlab Alpha']);
        $companyB = Company::factory()->create(['name' => 'PT. Foodlab Beta']);

        $employeeA1 = Employee::factory()->create(['company_id' => $companyA->id, 'name' => 'Nadia Putri']);
        $employeeA2 = Employee::factory()->create(['company_id' => $companyA->id, 'name' => 'Budi Santoso']);
        $employeeB1 = Employee::factory()->create(['company_id' => $companyB->id, 'name' => 'Citra Lestari']);

        $morningShiftA = EmployeeShift::factory()->create([
            'company_id' => $companyA->id,
            'code' => 'SHIFT-PAGI',
            'name' => 'Shift Pagi',
            'start_time' => '08:00:00',
            'end_time' => '17:00:00',
            'grace_period_minutes' => 15,
            'is_overnight' => false,
        ]);

        $nightShiftA = EmployeeShift::factory()->create([
            'company_id' => $companyA->id,
            'code' => 'SHIFT-MALAM',
            'name' => 'Shift Malam',
            'start_time' => '22:00:00',
            'end_time' => '06:00:00',
            'grace_period_minutes' => 10,
            'is_overnight' => true,
        ]);

        $shiftB = EmployeeShift::factory()->create([
            'company_id' => $companyB->id,
            'code' => 'SHIFT-BETA',
            'name' => 'Shift Beta',
            'start_time' => '09:00:00',
            'end_time' => '18:00:00',
            'grace_period_minutes' => 15,
            'is_overnight' => false,
        ]);

        // 1. Create attendance within grace period (08:10 <= 08:15) + 45m overtime (17:45 vs 17:00)
        $createRes = $this->postJson('/api/v1/modules/hr/employee-attendances', [
            'company_id' => $companyA->id,
            'employee_id' => $employeeA1->id,
            'employee_shift_id' => $morningShiftA->id,
            'attendance_date' => '2026-11-20',
            'clock_in_at' => '2026-11-20 08:10:00',
            'clock_out_at' => '2026-11-20 17:45:00',
            'status' => AttendanceStatusEnum::PRESENT->value,
            'notes' => 'Hadir dalam toleransi',
        ]);

        $createRes->assertCreated()
            ->assertJsonStructure([
                'data' => [
                    'id',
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
                    'company',
                    'employee',
                    'employee_shift',
                    'created_at',
                    'updated_at',
                    'deleted_at',
                ],
            ])
            ->assertJsonMissingPath('data.active_flag')
            ->assertJsonPath('data.company_id', $companyA->id)
            ->assertJsonPath('data.employee_id', $employeeA1->id)
            ->assertJsonPath('data.employee_shift_id', $morningShiftA->id)
            ->assertJsonPath('data.attendance_date', '2026-11-20')
            ->assertJsonPath('data.late_minutes', 0)
            ->assertJsonPath('data.overtime_minutes', 45)
            ->assertJsonPath('data.status', 'present')
            ->assertJsonPath('data.notes', 'Hadir dalam toleransi');

        $attendance1Id = $createRes->json('data.id');

        // 2. Create overnight shift attendance past grace period (22:25 vs 22:00 + 10m = 15m late, 06:30 vs 06:00 = 30m overtime)
        $overnightRes = $this->postJson('/api/v1/modules/hr/employee-attendances', [
            'company_id' => $companyA->id,
            'employee_id' => $employeeA2->id,
            'employee_shift_id' => $nightShiftA->id,
            'attendance_date' => '2026-11-21',
            'clock_in_at' => '2026-11-21 22:25:00',
            'clock_out_at' => '2026-11-22 06:30:00',
            'status' => AttendanceStatusEnum::LATE->value,
        ]);

        $overnightRes->assertCreated()
            ->assertJsonPath('data.late_minutes', 15)
            ->assertJsonPath('data.overtime_minutes', 30)
            ->assertJsonPath('data.status', 'late');

        $attendance2Id = $overnightRes->json('data.id');

        // 3. Create company B attendance without shift (defaults to present, 0/0)
        $attendance3Res = $this->postJson('/api/v1/modules/hr/employee-attendances', [
            'company_id' => $companyB->id,
            'employee_id' => $employeeB1->id,
            'employee_shift_id' => $shiftB->id,
            'attendance_date' => '2026-11-19',
            'clock_in_at' => '2026-11-19 09:35:00',
            'clock_out_at' => '2026-11-19 18:00:00',
            'status' => AttendanceStatusEnum::LATE->value,
        ])->assertCreated()
            ->assertJsonPath('data.late_minutes', 20)
            ->assertJsonPath('data.overtime_minutes', 0);

        $attendance3Id = $attendance3Res->json('data.id');

        // Unfiltered list populates cache and defaults sort by -attendance_date, -id
        expect(Cache::has(EmployeeAttendanceService::CACHE_KEY_LIST))->toBeFalse();

        $this->getJson('/api/v1/modules/hr/employee-attendances')
            ->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('meta.cache_key', EmployeeAttendanceService::CACHE_KEY_LIST)
            ->assertJsonPath('data.0.id', $attendance2Id)
            ->assertJsonPath('data.1.id', $attendance1Id)
            ->assertJsonPath('data.2.id', $attendance3Id);

        expect(Cache::has(EmployeeAttendanceService::CACHE_KEY_LIST))->toBeTrue();

        // Filters: company_id, employee_id, employee_shift_id, attendance_date, status + sorts + includes
        $this->getJson("/api/v1/modules/hr/employee-attendances?filter[company_id]={$companyA->id}&sort=-overtime_minutes&include=company,employee,employeeShift")
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $attendance1Id)
            ->assertJsonPath('data.1.id', $attendance2Id)
            ->assertJsonPath('data.0.company.name', 'PT. Foodlab Alpha')
            ->assertJsonPath('data.0.employee.name', 'Nadia Putri')
            ->assertJsonPath('data.0.employee_shift.code', 'SHIFT-PAGI');

        $this->getJson("/api/v1/modules/hr/employee-attendances?filter[employee_id]={$employeeA2->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $attendance2Id);

        $this->getJson("/api/v1/modules/hr/employee-attendances?filter[employee_shift_id]={$nightShiftA->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $attendance2Id);

        $this->getJson('/api/v1/modules/hr/employee-attendances?filter[attendance_date]=2026-11-19')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $attendance3Id);

        $this->getJson('/api/v1/modules/hr/employee-attendances?filter[status]=late&sort=late_minutes')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $attendance2Id)
            ->assertJsonPath('data.1.id', $attendance3Id);

        $this->getJson('/api/v1/modules/hr/employee-attendances?sort=attendance_date')
            ->assertOk()
            ->assertJsonPath('data.0.id', $attendance3Id)
            ->assertJsonPath('data.1.id', $attendance1Id)
            ->assertJsonPath('data.2.id', $attendance2Id);

        $this->getJson('/api/v1/modules/hr/employee-attendances?sort=clock_in_at')
            ->assertOk()
            ->assertJsonPath('data.0.id', $attendance3Id)
            ->assertJsonPath('data.1.id', $attendance1Id)
            ->assertJsonPath('data.2.id', $attendance2Id);

        // Show single item
        $this->getJson("/api/v1/modules/hr/employee-attendances/{$attendance1Id}")
            ->assertOk()
            ->assertJsonPath('data.id', $attendance1Id)
            ->assertJsonPath('data.company.name', 'PT. Foodlab Alpha')
            ->assertJsonPath('data.employee.name', 'Nadia Putri')
            ->assertJsonPath('data.employee_shift.code', 'SHIFT-PAGI');

        // PUT update recomputes late_minutes and overtime_minutes and clears cache
        $this->putJson("/api/v1/modules/hr/employee-attendances/{$attendance1Id}", [
            'company_id' => $companyA->id,
            'employee_id' => $employeeA1->id,
            'employee_shift_id' => $morningShiftA->id,
            'attendance_date' => '2026-11-20',
            'clock_in_at' => '2026-11-20 08:30:00',
            'clock_out_at' => '2026-11-20 18:00:00',
            'status' => AttendanceStatusEnum::LATE->value,
            'notes' => 'Terlambat dan lembur',
        ])->assertOk()
            ->assertJsonPath('data.late_minutes', 15)
            ->assertJsonPath('data.overtime_minutes', 60)
            ->assertJsonPath('data.status', 'late');

        expect(Cache::has(EmployeeAttendanceService::CACHE_KEY_LIST))->toBeFalse();

        // PATCH partial update recomputes overtime_minutes from existing shift & clock_in_at
        $this->patchJson("/api/v1/modules/hr/employee-attendances/{$attendance1Id}", [
            'clock_out_at' => '2026-11-20 18:15:00',
        ])->assertOk()
            ->assertJsonPath('data.late_minutes', 15)
            ->assertJsonPath('data.overtime_minutes', 75);

        // Soft delete
        $this->deleteJson("/api/v1/modules/hr/employee-attendances/{$attendance1Id}")
            ->assertOk()
            ->assertJsonStructure(['message']);

        $this->assertSoftDeleted('employee_attendances', ['id' => $attendance1Id]);
        $this->getJson("/api/v1/modules/hr/employee-attendances/{$attendance1Id}")->assertNotFound();
    });

    it('rejects cross-company employee/shift, invalid clock-out time, invalid enum, and active duplicates with 422, and allows re-create after soft delete', function () {
        $companyA = Company::factory()->create();
        $companyB = Company::factory()->create();

        $employeeA = Employee::factory()->create(['company_id' => $companyA->id]);
        $employeeB = Employee::factory()->create(['company_id' => $companyB->id]);

        $shiftA = EmployeeShift::factory()->create(['company_id' => $companyA->id]);
        $shiftB = EmployeeShift::factory()->create(['company_id' => $companyB->id]);

        // 1. Cross-company employee_id and employee_shift_id fail validation with 422
        $this->postJson('/api/v1/modules/hr/employee-attendances', [
            'company_id' => $companyA->id,
            'employee_id' => $employeeB->id,
            'employee_shift_id' => $shiftB->id,
            'attendance_date' => '2026-11-21',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['employee_id', 'employee_shift_id']);

        // 2. clock_out_at < clock_in_at and invalid status enum fail validation with 422
        $this->postJson('/api/v1/modules/hr/employee-attendances', [
            'company_id' => $companyA->id,
            'employee_id' => $employeeA->id,
            'employee_shift_id' => $shiftA->id,
            'attendance_date' => '2026-11-21',
            'clock_in_at' => '2026-11-21 17:00:00',
            'clock_out_at' => '2026-11-21 08:00:00',
            'status' => 'unknown_status',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['clock_out_at', 'status']);

        // 3. Create valid attendance record (equal clock_in_at and clock_out_at is allowed)
        $created = $this->postJson('/api/v1/modules/hr/employee-attendances', [
            'company_id' => $companyA->id,
            'employee_id' => $employeeA->id,
            'employee_shift_id' => $shiftA->id,
            'attendance_date' => '2026-11-21',
            'clock_in_at' => '2026-11-21 08:00:00',
            'clock_out_at' => '2026-11-21 08:00:00',
        ])->assertCreated();

        $firstId = $created->json('data.id');

        // PATCH changing clock_out_at before existing clock_in_at fails with 422
        $this->patchJson("/api/v1/modules/hr/employee-attendances/{$firstId}", [
            'clock_out_at' => '2026-11-21 07:30:00',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['clock_out_at']);

        // PATCH changing company_id without updating employee_id/shift_id fails with 422
        $this->patchJson("/api/v1/modules/hr/employee-attendances/{$firstId}", [
            'company_id' => $companyB->id,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['employee_id', 'employee_shift_id']);

        // 4. Active duplicate (company_id, employee_id, attendance_date) rejected with 422
        $this->postJson('/api/v1/modules/hr/employee-attendances', [
            'company_id' => $companyA->id,
            'employee_id' => $employeeA->id,
            'employee_shift_id' => $shiftA->id,
            'attendance_date' => '2026-11-21',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['attendance_date']);

        // DB-level unique constraint also rejects active duplicates directly
        expect(fn () => EmployeeAttendance::factory()->create([
            'company_id' => $companyA->id,
            'employee_id' => $employeeA->id,
            'employee_shift_id' => $shiftA->id,
            'attendance_date' => '2026-11-21',
        ]))->toThrow(QueryException::class);

        // 5. Soft delete, then re-create for the same (company_id, employee_id, attendance_date)
        $this->deleteJson("/api/v1/modules/hr/employee-attendances/{$firstId}")
            ->assertOk();

        $this->assertSoftDeleted('employee_attendances', ['id' => $firstId]);

        $recreated = $this->postJson('/api/v1/modules/hr/employee-attendances', [
            'company_id' => $companyA->id,
            'employee_id' => $employeeA->id,
            'employee_shift_id' => null,
            'attendance_date' => '2026-11-21',
            'status' => AttendanceStatusEnum::SICK->value,
            'notes' => 'Sakit demam',
        ])->assertCreated()
            ->assertJsonPath('data.status', 'sick')
            ->assertJsonPath('data.employee_shift_id', null)
            ->assertJsonPath('data.late_minutes', 0)
            ->assertJsonPath('data.overtime_minutes', 0);

        expect($recreated->json('data.id'))->not->toBe($firstId);
    });

    it('records attendance via employee_attendance_code and supports first-scan clock-in and second-scan clock-out on the same attendance_date', function () {
        $companyA = Company::factory()->create(['name' => 'PT. Foodlab Scan A']);
        $companyB = Company::factory()->create(['name' => 'PT. Foodlab Scan B']);

        $position = EmployeePosition::factory()->create([
            'name' => 'Analis QC',
        ]);
        $employeeA = Employee::factory()->create([
            'company_id' => $companyA->id,
            'employee_position_id' => $position->id,
            'name' => 'Nadia Putri',
        ]);
        $employeeB = Employee::factory()->create([
            'company_id' => $companyB->id,
            'name' => 'Citra Lestari',
        ]);

        $morningShift = EmployeeShift::factory()->create([
            'company_id' => $companyA->id,
            'code' => 'SHIFT-PAGI',
            'start_time' => '08:00:00',
            'end_time' => '17:00:00',
            'grace_period_minutes' => 15,
            'is_overnight' => false,
        ]);

        EmployeeShiftAssignment::factory()->create([
            'company_id' => $companyA->id,
            'employee_id' => $employeeA->id,
            'employee_shift_id' => $morningShift->id,
            'effective_date' => '2026-11-01',
            'end_date' => null,
        ]);

        // 1. Standard POST /employee-attendances resolves employee_id & company_id from employee_attendance_code
        $directRes = $this->postJson('/api/v1/modules/hr/employee-attendances', [
            'employee_attendance_code' => $employeeA->employee_attendance_code,
            'employee_shift_id' => $morningShift->id,
            'attendance_date' => '2026-11-20',
            'clock_in_at' => '2026-11-20 08:05:00',
            'notes' => 'Input kode barcode',
        ]);

        $directRes->assertCreated()
            ->assertJsonPath('data.company_id', $companyA->id)
            ->assertJsonPath('data.employee_id', $employeeA->id)
            ->assertJsonPath('data.late_minutes', 0)
            ->assertJsonPath('data.status', 'present');

        // Filter by employee_attendance_code works
        $this->getJson('/api/v1/modules/hr/employee-attendances?filter[employee_attendance_code]='.urlencode($employeeA->employee_attendance_code))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.employee.employee_attendance_code', $employeeA->employee_attendance_code);

        // 2. Barcode scan flow: 1st scan clocks in (late 10 mins past 08:15 grace -> 08:25)
        $firstScan = $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $employeeA->employee_attendance_code,
            'scanned_at' => '2026-11-21 08:25:00',
            'notes' => 'Scan masuk gerbang',
        ]);

        $firstScan->assertCreated()
            ->assertJsonPath('meta.action', 'clock_in')
            ->assertJsonPath('data.company_id', $companyA->id)
            ->assertJsonPath('data.employee_id', $employeeA->id)
            ->assertJsonPath('data.employee_shift_id', $morningShift->id)
            ->assertJsonPath('data.attendance_date', '2026-11-21')
            ->assertJsonPath('data.late_minutes', 10)
            ->assertJsonPath('data.overtime_minutes', 0)
            ->assertJsonPath('data.status', 'late')
            ->assertJsonPath('data.clock_out_at', null);

        $scanAttendanceId = $firstScan->json('data.id');
        expect(Cache::has(EmployeeAttendanceService::CACHE_KEY_LIST))->toBeFalse();

        // Populate cache to verify second scan invalidates it
        $this->getJson('/api/v1/modules/hr/employee-attendances')->assertOk();
        expect(Cache::has(EmployeeAttendanceService::CACHE_KEY_LIST))->toBeTrue();

        // Scan earlier than clock-in fails with 422
        $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $employeeA->employee_attendance_code,
            'scanned_at' => '2026-11-21 07:30:00',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['scanned_at']);

        // 3. Barcode scan flow: 2nd scan on the same attendance_date clocks out and computes overtime
        $secondScan = $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $employeeA->employee_attendance_code,
            'scanned_at' => '2026-11-21 17:40:00',
        ]);

        $secondScan->assertOk()
            ->assertJsonPath('meta.action', 'clock_out')
            ->assertJsonPath('data.id', $scanAttendanceId)
            ->assertJsonPath('data.attendance_date', '2026-11-21')
            ->assertJsonPath('data.late_minutes', 10)
            ->assertJsonPath('data.overtime_minutes', 40)
            ->assertJsonPath('data.status', 'late');

        expect($secondScan->json('data.clock_in_at'))->not->toBeNull()
            ->and($secondScan->json('data.clock_out_at'))->not->toBeNull()
            ->and(Cache::has(EmployeeAttendanceService::CACHE_KEY_LIST))->toBeFalse();

        // 4. 3rd scan on the same attendance_date returns 422
        $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $employeeA->employee_attendance_code,
            'scanned_at' => '2026-11-21 18:00:00',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['attendance_date']);

        // 5. Cross-company mismatch and unknown barcode fail with 422
        $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'company_id' => $companyA->id,
            'employee_attendance_code' => $employeeB->employee_attendance_code,
            'scanned_at' => '2026-11-21 08:00:00',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['employee_attendance_code']);

        $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => 'UNKNOWN999',
            'scanned_at' => '2026-11-21 08:00:00',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['employee_attendance_code']);

        $shiftB = EmployeeShift::factory()->create([
            'company_id' => $companyB->id,
            'code' => 'SHIFT-SCAN-B',
            'start_time' => '08:00:00',
            'end_time' => '17:00:00',
            'grace_period_minutes' => 15,
            'is_overnight' => false,
        ]);
        EmployeeShiftAssignment::factory()->create([
            'company_id' => $companyB->id,
            'employee_id' => $employeeB->id,
            'employee_shift_id' => $shiftB->id,
            'effective_date' => '2026-11-01',
            'end_date' => null,
        ]);

        // 6. Direct RecordAttendanceAction::scan() call (on-time first scan -> present)
        $action = app(RecordAttendanceAction::class);
        $directClockIn = $action->scan([
            'employee_attendance_code' => $employeeB->employee_attendance_code,
            'scanned_at' => '2026-11-23 08:00:00',
        ]);
        expect($directClockIn->employee_id)->toBe($employeeB->id)
            ->and($directClockIn->status)->toBe(AttendanceStatusEnum::PRESENT)
            ->and($directClockIn->clock_out_at)->toBeNull();

        $directClockOut = $action->scan([
            'employee_attendance_code' => $employeeB->employee_attendance_code,
            'scanned_at' => '2026-11-23 17:00:00',
        ]);
        expect($directClockOut->id)->toBe($directClockIn->id)
            ->and($directClockOut->clock_out_at)->not->toBeNull();
    });

    it('records real attendance on non-Sunday public holidays as Lembur (overtime)', function () {
        $company = Company::factory()->create(['name' => 'PT. Holiday Overtime']);
        $employee = Employee::factory()->create([
            'company_id' => $company->id,
            'name' => 'Dina Lembur',
            'employee_attendance_code' => 'DINA-OT-01',
        ]);
        $shift = EmployeeShift::factory()->create([
            'company_id' => $company->id,
            'start_time' => '08:00:00',
            'end_time' => '17:00:00',
            'grace_period_minutes' => 15,
        ]);

        // 2026-08-17 is Monday (non-Sunday public holiday)
        Holiday::factory()->create([
            'holiday_date' => '2026-08-17',
            'name' => 'Hari Kemerdekaan RI',
        ]);

        // Barcode scan on non-Sunday public holiday resolves to overtime (Lembur)
        $scanIn = $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $employee->employee_attendance_code,
            'employee_shift_id' => $shift->id,
            'scanned_at' => '2026-08-17 08:05:00',
        ]);

        $scanIn->assertCreated()
            ->assertJsonPath('data.status', AttendanceStatusEnum::OVERTIME->value)
            ->assertJsonPath('data.attendance_date', '2026-08-17');

        // Second scan clock-out preserves overtime status
        $scanOut = $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $employee->employee_attendance_code,
            'scanned_at' => '2026-08-17 17:30:00',
        ]);

        $scanOut->assertOk()
            ->assertJsonPath('data.status', AttendanceStatusEnum::OVERTIME->value)
            ->assertJsonPath('data.overtime_minutes', 30);

        // Manual CRUD entry with status 'present' on a non-Sunday public holiday also resolves to 'overtime'
        $employee2 = Employee::factory()->create(['company_id' => $company->id, 'name' => 'Budi Lembur']);
        $manualRes = $this->postJson('/api/v1/modules/hr/employee-attendances', [
            'company_id' => $company->id,
            'employee_id' => $employee2->id,
            'employee_shift_id' => $shift->id,
            'attendance_date' => '2026-08-17',
            'clock_in_at' => '2026-08-17 08:00:00',
            'status' => AttendanceStatusEnum::PRESENT->value,
        ]);

        $manualRes->assertCreated()
            ->assertJsonPath('data.status', AttendanceStatusEnum::OVERTIME->value);
    });

    it('marks Mon-Fri employee Saturday scans as Lembur and uses Saturday half-day window for overtime calculation', function () {
        $company = Company::factory()->create(['name' => 'PT. Shift Schedule']);

        // Mon-Fri 9 to 5
        $monFriShift = EmployeeShift::factory()->create([
            'company_id' => $company->id,
            'name' => 'Office Mon-Fri',
            'start_time' => '09:00:00',
            'end_time' => '17:00:00',
            'grace_period_minutes' => 15,
            'work_days' => [1, 2, 3, 4, 5],
        ]);
        $monFriEmp = Employee::factory()->create([
            'company_id' => $company->id,
            'name' => 'Sari MonFri',
            'employee_attendance_code' => 'SARI-MF-01',
        ]);
        EmployeeShiftAssignment::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $monFriEmp->id,
            'employee_shift_id' => $monFriShift->id,
            'effective_date' => '2026-01-01',
        ]);

        // 2026-01-10 is a Saturday (non-holiday). Mon-Fri employee scanning on Saturday -> Lembur (overtime)
        $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $monFriEmp->employee_attendance_code,
            'scanned_at' => '2026-01-10 09:05:00',
        ])->assertCreated()
            ->assertJsonPath('data.status', AttendanceStatusEnum::OVERTIME->value);

        // Mon-Sat with Saturday half-day (09:00 - 13:00)
        $halfSatShift = EmployeeShift::factory()->create([
            'company_id' => $company->id,
            'name' => 'Office Sat Half',
            'start_time' => '09:00:00',
            'end_time' => '17:00:00',
            'grace_period_minutes' => 15,
            'work_days' => [1, 2, 3, 4, 5, 6],
            'saturday_start_time' => '09:00:00',
            'saturday_end_time' => '13:00:00',
        ]);
        $halfSatEmp = Employee::factory()->create([
            'company_id' => $company->id,
            'name' => 'Tono HalfSat',
            'employee_attendance_code' => 'TONO-HS-01',
        ]);
        EmployeeShiftAssignment::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $halfSatEmp->id,
            'employee_shift_id' => $halfSatShift->id,
            'effective_date' => '2026-01-01',
        ]);

        // Scan in at 09:05 (within 15m grace -> present, 0 late), out at 14:00 (60m past 13:00 Sat end)
        $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $halfSatEmp->employee_attendance_code,
            'scanned_at' => '2026-01-10 09:05:00',
        ])->assertCreated()
            ->assertJsonPath('data.status', AttendanceStatusEnum::PRESENT->value)
            ->assertJsonPath('data.late_minutes', 0);

        $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $halfSatEmp->employee_attendance_code,
            'scanned_at' => '2026-01-10 14:00:00',
        ])->assertOk()
            ->assertJsonPath('data.status', AttendanceStatusEnum::PRESENT->value)
            ->assertJsonPath('data.overtime_minutes', 60);
    });

    it('filters employee attendances by filter[date-start] and filter[date-end] and rejects invalid date formats', function () {
        $company = Company::factory()->create();
        $employee = Employee::factory()->create(['company_id' => $company->id]);

        $day1 = EmployeeAttendance::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $employee->id,
            'attendance_date' => '2026-08-10',
        ]);
        $day2 = EmployeeAttendance::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $employee->id,
            'attendance_date' => '2026-08-15',
        ]);
        $day3 = EmployeeAttendance::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $employee->id,
            'attendance_date' => '2026-08-20',
        ]);

        // Inclusive range filter[date-start]..filter[date-end]
        $this->getJson('/api/v1/modules/hr/employee-attendances?filter[date-start]=2026-08-12&filter[date-end]=2026-08-18')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $day2->id);

        // Open-ended start filter[date-start]
        $this->getJson('/api/v1/modules/hr/employee-attendances?filter[date-start]=2026-08-15&sort=attendance_date')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $day2->id)
            ->assertJsonPath('data.1.id', $day3->id);

        // Open-ended end filter[date-end]
        $this->getJson('/api/v1/modules/hr/employee-attendances?filter[date-end]=2026-08-15&sort=attendance_date')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $day1->id)
            ->assertJsonPath('data.1.id', $day2->id);

        // Invalid date format returns 422
        $this->getJson('/api/v1/modules/hr/employee-attendances?filter[date-start]=15-08-2026')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['date-start']);

        $this->getJson('/api/v1/modules/hr/employee-attendances?filter[date-end]=invalid-date')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['date-end']);
    });

    it('supports creating and filtering distinct paid_leave and leave attendance statuses including on holidays without turning into overtime', function () {
        $company = Company::factory()->create();
        $employee = Employee::factory()->create(['company_id' => $company->id]);

        Holiday::factory()->create([
            'holiday_date' => '2026-08-17',
            'name' => 'Hari Kemerdekaan RI',
        ]);

        $paidLeaveRes = $this->postJson('/api/v1/modules/hr/employee-attendances', [
            'company_id' => $company->id,
            'employee_id' => $employee->id,
            'attendance_date' => '2026-08-17',
            'status' => AttendanceStatusEnum::PAID_LEAVE->value,
            'notes' => 'Cuti tahunan',
        ])->assertCreated()
            ->assertJsonPath('data.status', 'paid_leave');

        $leaveRes = $this->postJson('/api/v1/modules/hr/employee-attendances', [
            'company_id' => $company->id,
            'employee_id' => $employee->id,
            'attendance_date' => '2026-08-18',
            'status' => AttendanceStatusEnum::LEAVE->value,
            'notes' => 'Izin keperluan pribadi',
        ])->assertCreated()
            ->assertJsonPath('data.status', 'leave');

        $this->getJson('/api/v1/modules/hr/employee-attendances?filter[status]=paid_leave')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $paidLeaveRes->json('data.id'));

        $this->getJson('/api/v1/modules/hr/employee-attendances?filter[status]=leave')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $leaveRes->json('data.id'));
    });

    it('includes employee team_name on scan and daily attendance list responses', function () {
        $company = Company::factory()->create(['name' => 'PT. QR Scan Test']);
        $employee = Employee::factory()->create([
            'company_id' => $company->id,
            'name' => 'Bagus Setiawan',
        ]);
        $team = EmployeeTeam::factory()->create([
            'company_id' => $company->id,
            'name' => 'Tim Laboratorium A',
        ]);
        EmployeeTeamAssignment::factory()->create([
            'company_id' => $company->id,
            'employee_team_id' => $team->id,
            'employee_id' => $employee->id,
        ]);
        $shift = EmployeeShift::factory()->create([
            'company_id' => $company->id,
            'start_time' => '08:00:00',
            'end_time' => '17:00:00',
            'grace_period_minutes' => 15,
        ]);
        EmployeeShiftAssignment::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $employee->id,
            'employee_shift_id' => $shift->id,
            'effective_date' => '2026-12-01',
        ]);

        $scanRes = $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $employee->employee_attendance_code,
            'attendance_date' => '2026-12-08',
            'scanned_at' => '2026-12-08 08:05:00',
        ])->assertCreated()
            ->assertJsonPath('meta.action', 'clock_in')
            ->assertJsonPath('data.employee.name', 'Bagus Setiawan')
            ->assertJsonPath('data.company.name', 'PT. QR Scan Test')
            ->assertJsonPath('data.employee.team_name', 'Tim Laboratorium A');

        $this->getJson('/api/v1/modules/hr/employee-attendances?filter[attendance_date]=2026-12-08&sort=-clock_in_at,-id')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $scanRes->json('data.id'))
            ->assertJsonPath('data.0.employee.team_name', 'Tim Laboratorium A');
    });

    it('enforces menu.cho.scanner_absensi permission for attendance scanning and catalog listing', function () {
        $company = Company::factory()->create(['name' => 'PT. Scanner RBAC']);
        $employee = Employee::factory()->create([
            'company_id' => $company->id,
            'name' => 'Scanner Target',
        ]);
        $shift = EmployeeShift::factory()->create([
            'company_id' => $company->id,
            'start_time' => '08:00:00',
            'end_time' => '17:00:00',
        ]);
        EmployeeShiftAssignment::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $employee->id,
            'employee_shift_id' => $shift->id,
            'effective_date' => '2026-12-01',
        ]);

        actingAsErpUserWithRole('attendance_scanner_only', [
            \App\Enums\MenuPermission::CHO_SCANNER_ABSENSI->value,
        ], [$company->id]);

        // Can list attendances and scan QR
        $this->getJson('/api/v1/modules/hr/employee-attendances')->assertOk();
        $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $employee->employee_attendance_code,
            'attendance_date' => '2026-12-12',
        ])->assertCreated();

        // Cannot create/edit/delete manual attendance records without input_absensi
        $this->postJson('/api/v1/modules/hr/employee-attendances', [])->assertForbidden();

        // Superadmin sees Scanner Absensi in the CHO permissions catalog
        actingAsErpUser();
        $permsRes = $this->getJson('/api/v1/modules/cho/permissions')->assertOk();
        $names = collect($permsRes->json('data'))->pluck('name')->all();
        expect($names)->toContain(\App\Enums\MenuPermission::CHO_SCANNER_ABSENSI->value);
    });

    it('supports searchable employee_name and search filters with wildcard escaping and cache bypass', function () {
        $company = Company::factory()->create(['name' => 'PT. Attendance Search']);
        $nadia = Employee::factory()->create([
            'company_id' => $company->id,
            'name' => 'Nadia 100% Analis',
        ]);
        $budi = Employee::factory()->create([
            'company_id' => $company->id,
            'name' => 'Budi Santoso',
        ]);

        $nadiaAtt = EmployeeAttendance::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $nadia->id,
            'attendance_date' => '2026-12-10',
            'notes' => 'Shift lab pagi',
        ]);
        $budiAtt = EmployeeAttendance::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $budi->id,
            'attendance_date' => '2026-12-10',
            'notes' => 'Nadia titip sampel',
        ]);

        // Warm unfiltered list cache first to verify ?employee_name= bypasses cache
        $this->getJson('/api/v1/modules/hr/employee-attendances')
            ->assertOk()
            ->assertJsonCount(2, 'data');
        expect(Cache::has(EmployeeAttendanceService::CACHE_KEY_LIST))->toBeTrue();

        // filter[employee_name] searches only employee.name (does not match Budi's notes mentioning Nadia)
        $this->getJson('/api/v1/modules/hr/employee-attendances?filter[employee_name]=nadia')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $nadiaAtt->id);

        // Flat legacy alias ?employee_name= also works and escapes LIKE wildcards literally
        $this->getJson('/api/v1/modules/hr/employee-attendances?employee_name='.urlencode('100%'))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $nadiaAtt->id);

        // Whitespace-only employee_name is ignored cleanly
        $this->getJson('/api/v1/modules/hr/employee-attendances?filter[employee_name]=%20%20%20')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        // filter[search] matches employee.name, employee_attendance_code, and notes
        $this->getJson('/api/v1/modules/hr/employee-attendances?filter[search]=nadia')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->getJson('/api/v1/modules/hr/employee-attendances?filter[search]='.urlencode((string) $budi->employee_attendance_code))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $budiAtt->id);
    });

    it('rejects QR scan attendance with "HRD belum assign shift" when employee has no active shift assignment, while allowing explicit shift override', function () {
        $company = Company::factory()->create(['name' => 'PT. Shift Guard']);
        $employee = Employee::factory()->create([
            'company_id' => $company->id,
            'name' => 'Rina Belum Shift',
            'employee_attendance_code' => 'RINA-NOSHIFT',
        ]);

        // 1. No shift assignment at all -> 422 "HRD belum assign shift"
        $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $employee->employee_attendance_code,
            'attendance_date' => '2026-12-16',
            'scanned_at' => '2026-12-16 08:00:00',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['employee_shift_id'])
            ->assertJsonPath('errors.employee_shift_id.0', 'HRD belum assign shift');

        expect(EmployeeAttendance::query()->where('employee_id', $employee->id)->exists())->toBeFalse();

        // 2. Shift assignment exists only outside attendance_date -> 422 "HRD belum assign shift"
        $shift = EmployeeShift::factory()->create([
            'company_id' => $company->id,
            'start_time' => '08:00:00',
            'end_time' => '17:00:00',
            'grace_period_minutes' => 15,
        ]);
        EmployeeShiftAssignment::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $employee->id,
            'employee_shift_id' => $shift->id,
            'effective_date' => '2026-12-20',
            'end_date' => null,
        ]);

        $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $employee->employee_attendance_code,
            'attendance_date' => '2026-12-16',
            'scanned_at' => '2026-12-16 08:00:00',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['employee_shift_id'])
            ->assertJsonPath('errors.employee_shift_id.0', 'HRD belum assign shift');

        // 3. Explicit employee_shift_id override succeeds even when no assignment covers the date
        $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $employee->employee_attendance_code,
            'employee_shift_id' => $shift->id,
            'attendance_date' => '2026-12-16',
            'scanned_at' => '2026-12-16 08:05:00',
        ])->assertCreated()
            ->assertJsonPath('meta.action', 'clock_in')
            ->assertJsonPath('data.employee_shift_id', $shift->id);
    });

    it('closes yesterday open clock-in within MAX_OVERNIGHT_SCAN_HOURS (12h) for overnight shifts, and flags missing clock-out past 12h without altering status', function () {
        $company = Company::factory()->create(['name' => 'PT. Overnight Scan']);
        $eveningShift = EmployeeShift::factory()->create([
            'company_id' => $company->id,
            'start_time' => '18:00:00',
            'end_time' => '06:00:00',
            'grace_period_minutes' => 15,
            'is_overnight' => true,
        ]);

        // 1. Assigned overnight shift: clock in Dec 14 22:00, scan out Dec 15 06:00 (8h <= 12h) even with attendance_date=2026-12-15
        $earlyOvernight = Employee::factory()->create([
            'company_id' => $company->id,
            'name' => 'Andi Shift Malam',
            'employee_attendance_code' => 'ANDI-OVN',
        ]);
        EmployeeShiftAssignment::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $earlyOvernight->id,
            'employee_shift_id' => $eveningShift->id,
            'effective_date' => '2026-12-01',
        ]);

        $day1In = $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $earlyOvernight->employee_attendance_code,
            'attendance_date' => '2026-12-14',
            'scanned_at' => '2026-12-14 22:00:00',
        ])->assertCreated()
            ->assertJsonPath('meta.action', 'clock_in')
            ->assertJsonPath('data.employee_shift_id', $eveningShift->id)
            ->assertJsonPath('data.attendance_date', '2026-12-14')
            ->assertJsonPath('data.status', AttendanceStatusEnum::LATE->value);

        $day1Id = $day1In->json('data.id');

        $day2Out = $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $earlyOvernight->employee_attendance_code,
            'attendance_date' => '2026-12-15',
            'scanned_at' => '2026-12-15 06:00:00',
        ])->assertOk()
            ->assertJsonPath('meta.action', 'clock_out')
            ->assertJsonPath('data.id', $day1Id)
            ->assertJsonPath('data.attendance_date', '2026-12-14')
            ->assertJsonPath('data.overtime_minutes', 0)
            ->assertJsonPath('data.is_missing_clock_out', false)
            ->assertJsonPath('data.status', AttendanceStatusEnum::LATE->value);

        expect($day2Out->json('data.clock_out_at'))->not->toBeNull();

        // 2. Exact 12h boundary closes previous day (18:00 -> 06:00 next day)
        $boundaryEmp = Employee::factory()->create([
            'company_id' => $company->id,
            'name' => 'Bima Batas 12J',
            'employee_attendance_code' => 'BIMA-12H',
        ]);
        EmployeeShiftAssignment::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $boundaryEmp->id,
            'employee_shift_id' => $eveningShift->id,
            'effective_date' => '2026-12-01',
        ]);

        $boundaryIn = $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $boundaryEmp->employee_attendance_code,
            'scanned_at' => '2026-12-14 18:00:00',
        ])->assertCreated();

        $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $boundaryEmp->employee_attendance_code,
            'attendance_date' => '2026-12-15',
            'scanned_at' => '2026-12-15 06:00:00',
        ])->assertOk()
            ->assertJsonPath('meta.action', 'clock_out')
            ->assertJsonPath('data.id', $boundaryIn->json('data.id'));

        // 3. Assigned overnight shift closes previous day and computes overtime
        $nightShift = EmployeeShift::factory()->create([
            'company_id' => $company->id,
            'start_time' => '22:00:00',
            'end_time' => '06:00:00',
            'grace_period_minutes' => 10,
            'is_overnight' => true,
        ]);
        $nightEmp = Employee::factory()->create([
            'company_id' => $company->id,
            'name' => 'Citra Shift Malam',
            'employee_attendance_code' => 'CITRA-NIGHT',
        ]);
        EmployeeShiftAssignment::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $nightEmp->id,
            'employee_shift_id' => $nightShift->id,
            'effective_date' => '2026-12-01',
        ]);

        $nightIn = $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $nightEmp->employee_attendance_code,
            'scanned_at' => '2026-12-14 22:05:00',
        ])->assertCreated()
            ->assertJsonPath('data.employee_shift_id', $nightShift->id)
            ->assertJsonPath('data.late_minutes', 0);

        $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $nightEmp->employee_attendance_code,
            'attendance_date' => '2026-12-15',
            'scanned_at' => '2026-12-15 06:30:00',
        ])->assertOk()
            ->assertJsonPath('meta.action', 'clock_out')
            ->assertJsonPath('data.id', $nightIn->json('data.id'))
            ->assertJsonPath('data.overtime_minutes', 30);

        // 4. Forgot to check out (> 12h elapsed): next scan starts a new day, leaves yesterday open with is_missing_clock_out = true
        $forgotEmp = Employee::factory()->create([
            'company_id' => $company->id,
            'name' => 'Dedi Lupa Pulang',
            'employee_attendance_code' => 'DEDI-FORGOT',
        ]);
        EmployeeShiftAssignment::factory()->create([
            'company_id' => $company->id,
            'employee_id' => $forgotEmp->id,
            'employee_shift_id' => $eveningShift->id,
            'effective_date' => '2026-12-01',
        ]);

        $forgotDay1 = $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $forgotEmp->employee_attendance_code,
            'scanned_at' => '2026-12-14 18:00:00',
        ])->assertCreated();
        $forgotDay1Id = $forgotDay1->json('data.id');

        $this->travelTo(\Carbon\CarbonImmutable::parse('2026-12-15 06:05:00', config('app.timezone')));

        // 12h 5m later -> > 12h, starts new clock-in on Dec 15
        $forgotDay2 = $this->postJson('/api/v1/modules/hr/employee-attendances/scan', [
            'employee_attendance_code' => $forgotEmp->employee_attendance_code,
            'attendance_date' => '2026-12-15',
            'scanned_at' => '2026-12-15 06:05:00',
        ])->assertCreated()
            ->assertJsonPath('meta.action', 'clock_in')
            ->assertJsonPath('data.attendance_date', '2026-12-15')
            ->assertJsonPath('data.is_missing_clock_out', false);

        expect($forgotDay2->json('data.id'))->not->toBe($forgotDay1Id);

        // Day 1 remains open (clock_out_at = null), keeps status=present, and reports is_missing_clock_out = true past 12h
        $this->getJson("/api/v1/modules/hr/employee-attendances/{$forgotDay1Id}")
            ->assertOk()
            ->assertJsonPath('data.clock_out_at', null)
            ->assertJsonPath('data.status', AttendanceStatusEnum::PRESENT->value)
            ->assertJsonPath('data.is_missing_clock_out', true);

        // filter[missing_clock_out]=1 isolates only the forgotten record
        $this->getJson('/api/v1/modules/hr/employee-attendances?filter[missing_clock_out]=1')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $forgotDay1Id);

        $this->travelBack();
    });
});
