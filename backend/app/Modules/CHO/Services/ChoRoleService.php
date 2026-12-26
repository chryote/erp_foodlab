<?php

namespace App\Modules\CHO\Services;

use App\Enums\MenuPermission;
use App\Models\Company;
use App\Models\User;
use App\Support\CompanyAccessGuard;
use App\Support\IndexQuery;
use App\Support\InputNormalizer;
use App\Support\UserAuthzCache;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class ChoRoleService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cho:roles:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = ['permissions'];

    /**
     * @return LengthAwarePaginator|Collection<int, Role>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations($this->query($request), $request, self::RELATIONS);

        if (IndexQuery::isPaginated($request)) {
            $paginator = IndexQuery::paginate($query, $request);
            $this->attachCompanyIds($paginator);

            return $paginator;
        }

        if (IndexQuery::isCacheable($request)) {
            return Cache::remember(self::CACHE_KEY_LIST, 60, function () use ($query): Collection {
                $roles = $query->get();
                $this->attachCompanyIds($roles);

                return $roles;
            });
        }

        $roles = $query->get();
        $this->attachCompanyIds($roles);

        return $roles;
    }

    /**
     * @return Collection<int, Company>
     */
    public function listAssignableCompanies(?User $actor = null): Collection
    {
        $query = Company::query()
            ->orderBy('series')
            ->orderBy('name')
            ->orderBy('id');

        CompanyAccessGuard::scopeQuery($query, 'id', $actor);

        return $query->get();
    }

    /**
     * @return list<array{name: string, label: string, module_code: string, menu_code: string, route: string}>
     */
    public function listPermissions(): array
    {
        return MenuPermission::catalog();
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createRole(array $attributes, ?User $actor = null): Role
    {
        $name = strtolower(InputNormalizer::text((string) $attributes['name']) ?? '');
        $permissionNames = array_values(array_unique(array_map('strval', $attributes['permissions'] ?? [])));
        $companyIds = array_values(array_unique(array_map('intval', $attributes['company_ids'] ?? [])));

        if ($actor !== null) {
            $this->assertActorCanManageRoleSpec($actor, $name, $permissionNames, $companyIds);
        }

        $role = DB::transaction(function () use ($name, $permissionNames, $companyIds): Role {
            $duplicate = Role::query()
                ->where('guard_name', 'web')
                ->whereRaw('LOWER(name) = ?', [$name])
                ->sharedLock()
                ->exists();

            if ($duplicate) {
                throw ValidationException::withMessages([
                    'name' => ['Nama role sudah terdaftar.'],
                ]);
            }

            $created = Role::query()->create([
                'name' => $name,
                'guard_name' => 'web',
            ]);

            $permissions = $this->ensurePermissionsExist($permissionNames);
            $created->syncPermissions($permissions);
            $this->syncCompanies($created, $companyIds);

            return $created;
        });

        $this->forgetCaches();

        $loaded = $role->load(self::RELATIONS)->loadCount('users');
        $this->attachCompanyIds($loaded);

        return $loaded;
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateRole(Role $role, array $attributes, ?User $actor = null): Role
    {
        if ($actor !== null) {
            $authz = UserAuthzCache::resolve($actor);
            if (! $authz['is_superadmin']) {
                if ($role->name === User::SUPERADMIN_ROLE) {
                    throw new AuthorizationException('Hanya role superadmin yang dapat mengubah role superadmin.');
                }

                $targetName = array_key_exists('name', $attributes)
                    ? (strtolower(InputNormalizer::text((string) $attributes['name']) ?? ''))
                    : $role->name;
                $requestedPermissions = array_key_exists('permissions', $attributes)
                    ? array_values(array_unique(array_map('strval', $attributes['permissions'] ?? [])))
                    : [];
                $requestedCompanyIds = array_key_exists('company_ids', $attributes)
                    ? array_values(array_unique(array_map('intval', $attributes['company_ids'] ?? [])))
                    : [];

                $this->assertActorCanManageRoleSpec($actor, $targetName, $requestedPermissions, $requestedCompanyIds);
            }
        }

        $updated = DB::transaction(function () use ($role, $attributes): Role {
            $locked = Role::query()->lockForUpdate()->findOrFail($role->getKey());

            if (array_key_exists('name', $attributes)) {
                $targetName = strtolower(InputNormalizer::text((string) $attributes['name']) ?? '');

                if ($locked->name === User::SUPERADMIN_ROLE && $targetName !== User::SUPERADMIN_ROLE) {
                    throw ValidationException::withMessages([
                        'name' => ['Nama role superadmin tidak dapat diubah.'],
                    ]);
                }

                if ($targetName !== strtolower($locked->name)) {
                    $duplicate = Role::query()
                        ->where('guard_name', 'web')
                        ->whereRaw('LOWER(name) = ?', [$targetName])
                        ->whereKeyNot($locked->getKey())
                        ->sharedLock()
                        ->exists();

                    if ($duplicate) {
                        throw ValidationException::withMessages([
                            'name' => ['Nama role sudah terdaftar.'],
                        ]);
                    }
                    $locked->name = $targetName;
                    $locked->save();
                }
            }

            if (array_key_exists('permissions', $attributes)) {
                $permissionNames = $locked->name === User::SUPERADMIN_ROLE
                    ? MenuPermission::values()
                    : array_values(array_unique(array_map('strval', $attributes['permissions'] ?? [])));

                $permissions = $this->ensurePermissionsExist($permissionNames);
                $locked->syncPermissions($permissions);
            }

            if (array_key_exists('company_ids', $attributes) && $locked->name !== User::SUPERADMIN_ROLE) {
                $companyIds = array_values(array_unique(array_map('intval', $attributes['company_ids'] ?? [])));
                $this->syncCompanies($locked, $companyIds);
            }

            return $locked;
        });

        $this->forgetCaches();

        $loaded = $updated->refresh()->load(self::RELATIONS)->loadCount('users');
        $this->attachCompanyIds($loaded);

        return $loaded;
    }

    public function deleteRole(Role $role, ?User $actor = null): void
    {
        if ($actor !== null && ! UserAuthzCache::resolve($actor)['is_superadmin'] && $role->name === User::SUPERADMIN_ROLE) {
            throw new AuthorizationException('Hanya role superadmin yang dapat menghapus role superadmin.');
        }

        DB::transaction(function () use ($role): void {
            $locked = Role::query()->lockForUpdate()->findOrFail($role->getKey());

            if ($locked->name === User::SUPERADMIN_ROLE) {
                throw ValidationException::withMessages([
                    'role' => ['Role sistem superadmin tidak dapat dihapus.'],
                ]);
            }

            if ($locked->users()->exists()) {
                throw ValidationException::withMessages([
                    'role' => ['Role masih digunakan oleh satu atau lebih pengguna aktif.'],
                ]);
            }

            if (Schema::hasTable('role_has_companies')) {
                DB::table('role_has_companies')
                    ->where('role_id', $locked->getKey())
                    ->delete();
            }

            $locked->syncPermissions([]);
            $locked->delete();
        });

        $this->forgetCaches();
    }

    public function loadRoleWithCompanies(Role $role): Role
    {
        $loaded = $role->load(self::RELATIONS)->loadCount('users');
        $this->attachCompanyIds($loaded);

        return $loaded;
    }

    /**
     * @param  list<int>  $companyIds
     */
    private function syncCompanies(Role $role, array $companyIds): void
    {
        if (! Schema::hasTable('role_has_companies')) {
            return;
        }

        $roleId = (int) $role->getKey();
        DB::table('role_has_companies')->where('role_id', $roleId)->delete();

        if ($role->name === User::SUPERADMIN_ROLE || $companyIds === []) {
            return;
        }

        $activeIds = Company::query()
            ->whereNull('deleted_at')
            ->whereIn('id', $companyIds)
            ->sharedLock()
            ->pluck('id')
            ->map(static fn ($id): int => (int) $id)
            ->all();

        if (count($activeIds) !== count($companyIds)) {
            throw ValidationException::withMessages([
                'company_ids' => ['Salah satu perusahaan yang dipilih tidak ditemukan atau telah dihapus.'],
            ]);
        }

        $rows = array_map(
            static fn (int $companyId): array => [
                'role_id' => $roleId,
                'company_id' => $companyId,
            ],
            $activeIds
        );

        DB::table('role_has_companies')->insert($rows);
    }

    /**
     * @param  LengthAwarePaginator<int, Role>|Collection<int, Role>|Role  $target
     */
    private function attachCompanyIds(LengthAwarePaginator|Collection|Role $target): void
    {
        if (! Schema::hasTable('role_has_companies')) {
            return;
        }

        /** @var list<Role> $roles */
        $roles = $target instanceof Role
            ? [$target]
            : ($target instanceof LengthAwarePaginator ? $target->items() : $target->all());

        if ($roles === []) {
            return;
        }

        $roleIds = array_map(static fn (Role $r): int => (int) $r->getKey(), $roles);

        $rows = Company::query()
            ->join('role_has_companies', 'companies.id', '=', 'role_has_companies.company_id')
            ->whereNull('companies.deleted_at')
            ->whereIn('role_has_companies.role_id', $roleIds)
            ->orderBy('companies.id')
            ->get([
                'role_has_companies.role_id as pivot_role_id',
                'companies.id as pivot_company_id',
            ]);

        /** @var array<int, list<int>> $grouped */
        $grouped = [];
        foreach ($rows as $row) {
            $rId = (int) $row->getAttribute('pivot_role_id');
            $cId = (int) $row->getAttribute('pivot_company_id');
            $grouped[$rId][] = $cId;
        }

        foreach ($roles as $role) {
            $rId = (int) $role->getKey();
            $role->setAttribute(
                'company_ids',
                $role->name === User::SUPERADMIN_ROLE ? [] : ($grouped[$rId] ?? [])
            );
        }
    }

    /**
     * @param  list<string>  $permissionNames
     * @return Collection<int, Permission>
     */
    private function ensurePermissionsExist(array $permissionNames): Collection
    {
        if ($permissionNames === []) {
            return new Collection;
        }

        $permissions = new Collection;
        foreach ($permissionNames as $name) {
            if (MenuPermission::tryFrom($name) === null) {
                throw ValidationException::withMessages([
                    'permissions' => ["Permission '{$name}' tidak valid."],
                ]);
            }

            $permissions->push(
                Permission::findOrCreate($name, 'web')
            );
        }

        return $permissions;
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(Role::class, $request)
            ->withCount('users')
            ->allowedFilters([
                AllowedFilter::callback('search', function (Builder $query, mixed $value) use ($request): void {
                    IndexQuery::applySearch($query, $value, function (Builder $searchQuery, string $escaped): void {
                        IndexQuery::whereLike($searchQuery, 'name', $escaped);
                    }, request: $request);
                }),
            ])
            ->allowedSorts(['id', 'name', 'created_at'])
            ->allowedIncludes(self::RELATIONS)
            ->defaultSort('name', 'id');
    }

    /**
     * @param  list<string>  $permissionNames
     * @param  list<int>  $companyIds
     */
    private function assertActorCanManageRoleSpec(
        User $actor,
        string $roleName,
        array $permissionNames,
        array $companyIds
    ): void {
        $authz = UserAuthzCache::resolve($actor);
        if ($authz['is_superadmin']) {
            return;
        }

        if ($roleName === User::SUPERADMIN_ROLE) {
            throw new AuthorizationException('Hanya role superadmin yang dapat mengelola role superadmin.');
        }

        $disallowedPerms = array_diff($permissionNames, $authz['permissions']);
        if ($disallowedPerms !== []) {
            throw new AuthorizationException('Anda tidak dapat memberikan permission yang tidak Anda miliki.');
        }

        if ($companyIds !== [] && $authz['allowed_company_ids'] !== null) {
            $disallowedCompanies = array_diff($companyIds, $authz['allowed_company_ids']);
            if ($disallowedCompanies !== []) {
                throw new AuthorizationException('Anda tidak dapat memberikan akses ke perusahaan yang tidak Anda miliki.');
            }
        }
    }

    private function forgetCaches(): void
    {
        Cache::forget(self::CACHE_KEY_LIST);
        Cache::forget(ChoUserService::CACHE_KEY_LIST);
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        UserAuthzCache::bumpVersion();
    }
}
