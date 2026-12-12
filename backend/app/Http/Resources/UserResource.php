<?php

namespace App\Http\Resources;

use App\Enums\MenuPermission;
use App\Models\User;
use App\Support\UserAuthzCache;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin User */
class UserResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $roles = $this->relationLoaded('roles')
            ? $this->roles->pluck('name')->map(static fn ($name): string => (string) $name)->values()->all()
            : $this->getRoleNames()->map(static fn ($name): string => (string) $name)->values()->all();

        $isSuperAdmin = in_array(User::SUPERADMIN_ROLE, $roles, true);
        $allowedCompanyIds = $isSuperAdmin
            ? null
            : UserAuthzCache::resolve($this->resource)['allowed_company_ids'];

        if ($isSuperAdmin) {
            $permissions = MenuPermission::values();
        } elseif ($this->relationLoaded('roles') && $this->relationLoaded('permissions')) {
            $rolePermissions = $this->roles
                ->flatMap(static fn ($role) => $role->relationLoaded('permissions')
                    ? $role->permissions->pluck('name')
                    : $role->permissions()->pluck('name'));

            $permissions = $this->permissions
                ->pluck('name')
                ->merge($rolePermissions)
                ->map(static fn ($name): string => (string) $name)
                ->unique()
                ->values()
                ->all();
        } else {
            $permissions = $this->getAllPermissions()
                ->pluck('name')
                ->map(static fn ($name): string => (string) $name)
                ->unique()
                ->values()
                ->all();
        }

        return [
            'id' => (int) $this->id,
            'name' => $this->name,
            'username' => $this->username,
            'email' => $this->email,
            'roles' => $roles,
            'permissions' => $permissions,
            'is_superadmin' => $isSuperAdmin,
            'allowed_company_ids' => $allowedCompanyIds,
            'employee' => $this->whenLoaded('employee', function ($employee): ?array {
                if ($employee === null) {
                    return null;
                }

                return [
                    'id' => (int) $employee->id,
                    'company_id' => (int) $employee->company_id,
                    'name' => $employee->name,
                    'nik_ktp' => $employee->nik_ktp,
                    'employee_attendance_code' => $employee->employee_attendance_code,
                    'company' => $employee->relationLoaded('company') && $employee->company !== null
                        ? [
                            'id' => (int) $employee->company->id,
                            'name' => $employee->company->name,
                        ]
                        : null,
                    'employee_position' => $employee->relationLoaded('employeePosition') && $employee->employeePosition !== null
                        ? [
                            'id' => (int) $employee->employeePosition->id,
                            'name' => $employee->employeePosition->name,
                        ]
                        : null,
                ];
            }),
            'capital_companies' => $this->whenLoaded('capitalCompanies', function ($capitalCompanies): array {
                return $capitalCompanies
                    ->map(static function ($capital): array {
                        return [
                            'id' => (int) $capital->id,
                            'company_id' => (int) $capital->company_id,
                            'stakeholder_name' => $capital->stakeholder_name,
                            'company' => $capital->relationLoaded('company') && $capital->company !== null
                                ? [
                                    'id' => (int) $capital->company->id,
                                    'name' => $capital->company->name,
                                ]
                                : null,
                        ];
                    })
                    ->values()
                    ->all();
            }),
            'email_verified_at' => $this->email_verified_at?->toISOString(),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
