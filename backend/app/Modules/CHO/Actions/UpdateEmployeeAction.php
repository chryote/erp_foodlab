<?php

namespace App\Modules\CHO\Actions;

use App\Models\Employee;
use App\Support\UserAuthzCache;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

/**
 * Updates an employee with row locking and optionally syncs nested documents.
 */
class UpdateEmployeeAction
{
    public function __construct(
        protected SyncEmployeeDocumentsAction $syncEmployeeDocuments,
        protected AssertEmployeeContextAction $assertEmployeeContext,
        protected SyncEmployeeUserAction $syncEmployeeUser,
    ) {}

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function execute(Employee $employee, array $attributes): Employee
    {
        $hasDocuments = array_key_exists('documents', $attributes);
        $documents = Arr::pull($attributes, 'documents');

        return DB::transaction(function () use ($employee, $attributes, $hasDocuments, $documents): Employee {
            $locked = Employee::query()->lockForUpdate()->findOrFail($employee->getKey());
            $previousUserId = $locked->user_id !== null ? (int) $locked->user_id : null;
            $previousCompanyId = (int) $locked->company_id;

            $this->assertEmployeeContext->execute($attributes, $locked);

            if ($attributes !== []) {
                $locked->update($attributes);
            }

            if (array_key_exists('name', $attributes) || array_key_exists('email', $attributes) || $locked->user_id === null) {
                $this->syncEmployeeUser->syncForUpdatedEmployee($locked);
            }

            if ($hasDocuments && is_array($documents)) {
                $this->syncEmployeeDocuments->execute($locked, $documents);
            }

            $currentUserId = $locked->user_id !== null ? (int) $locked->user_id : null;
            if ($previousUserId !== null && $previousUserId !== $currentUserId) {
                UserAuthzCache::forgetForUser($previousUserId);
            }
            if ($currentUserId !== null && ($previousCompanyId !== (int) $locked->company_id || $previousUserId !== $currentUserId)) {
                UserAuthzCache::forgetForUser($currentUserId);
            }

            return $locked;
        });
    }
}
