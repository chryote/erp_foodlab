<?php

namespace App\Http\Resources;

use App\Models\Company;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Spatie\Permission\Models\Role;

/** @mixin Role */
class RoleResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $isSuperAdmin = $this->name === User::SUPERADMIN_ROLE;

        if ($isSuperAdmin) {
            $companyIds = [];
        } elseif (array_key_exists('company_ids', $this->resource->getAttributes())) {
            $rawCompanyIds = $this->resource->getAttribute('company_ids');
            $companyIds = is_array($rawCompanyIds)
                ? array_values(array_map(static fn ($id): int => (int) $id, $rawCompanyIds))
                : [];
        } else {
            $companyIds = Company::query()
                ->join('role_has_companies', 'companies.id', '=', 'role_has_companies.company_id')
                ->where('role_has_companies.role_id', (int) $this->id)
                ->whereNull('companies.deleted_at')
                ->orderBy('companies.id')
                ->pluck('companies.id')
                ->map(static fn ($id): int => (int) $id)
                ->values()
                ->all();
        }

        return [
            'id' => (int) $this->id,
            'name' => $this->name,
            'guard_name' => $this->guard_name,
            'all_companies' => $isSuperAdmin,
            'company_ids' => $companyIds,
            'permissions' => $this->whenLoaded(
                'permissions',
                fn (): array => $this->permissions
                    ->pluck('name')
                    ->map(static fn ($name): string => (string) $name)
                    ->values()
                    ->all()
            ),
            'users_count' => $this->whenCounted('users', fn (): int => (int) $this->users_count),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
