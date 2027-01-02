<?php

namespace App\Modules\CHO\Actions;

use App\Enums\EmployeeType;
use App\Models\Employee;
use App\Models\EmployeePosition;
use App\Models\EmploymentStatus;
use App\Support\UserAuthzCache;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

/**
 * Creates an employee and optionally syncs nested documents atomically.
 */
class CreateEmployeeAction
{
    public function __construct(
        protected SyncEmployeeDocumentsAction $syncEmployeeDocuments,
        protected AssertEmployeeContextAction $assertEmployeeContext,
        protected SyncEmployeeUserAction $syncEmployeeUser,
    ) {}

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function execute(array $attributes): Employee
    {
        $documents = Arr::pull($attributes, 'documents');

        return DB::transaction(function () use ($attributes, $documents): Employee {
            $employeeType = $attributes['employee_type'] ?? EmployeeType::OFFICE->value;
            if ($employeeType === EmployeeType::OUTLET->value) {
                $attributes['is_full_attendance'] = false;

                if (empty($attributes['employee_position_id'])) {
                    $position = EmployeePosition::query()
                        ->whereNull('deleted_at')
                        ->whereRaw('LOWER(name) = ?', ['crew outlet'])
                        ->first();
                    if ($position === null) {
                        $position = EmployeePosition::query()->create([
                            'code' => 'CRW-OTL',
                            'name' => 'Crew Outlet',
                            'description' => 'Crew operasional outlet',
                        ]);
                    }
                    $attributes['employee_position_id'] = $position->getKey();
                }

                if (empty($attributes['employment_status_id'])) {
                    $status = EmploymentStatus::query()
                        ->whereNull('deleted_at')
                        ->whereRaw('LOWER(name) = ?', ['pegawai harian'])
                        ->first();
                    if ($status === null) {
                        $status = EmploymentStatus::query()->create([
                            'code' => 'PH',
                            'name' => 'Pegawai Harian',
                            'description' => 'Karyawan harian outlet',
                        ]);
                    }
                    $attributes['employment_status_id'] = $status->getKey();
                }
            }

            $this->assertEmployeeContext->execute($attributes);

            $userId = $this->syncEmployeeUser->createForAttributes($attributes);
            if ($userId !== null) {
                $attributes['user_id'] = $userId;
            }

            $employee = Employee::query()->create($attributes);

            if (is_array($documents) && $documents !== []) {
                $this->syncEmployeeDocuments->execute($employee, $documents);
            }

            if ($employee->user_id !== null) {
                UserAuthzCache::forgetForUser((int) $employee->user_id);
            }

            return $employee;
        });
    }
}
