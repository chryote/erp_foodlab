<?php

namespace App\Modules\CHO\Services;

use App\Enums\MenuPermission;
use App\Models\User;
use App\Support\IndexQuery;
use App\Support\InputNormalizer;
use App\Support\UserAuthzCache;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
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
            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            return Cache::remember(self::CACHE_KEY_LIST, 60, fn () => $query->get());
        }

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
    public function createRole(array $attributes): Role
    {
        $name = strtolower(InputNormalizer::text((string) $attributes['name']) ?? '');
        $permissionNames = array_values(array_unique(array_map('strval', $attributes['permissions'] ?? [])));

        $role = DB::transaction(function () use ($name, $permissionNames): Role {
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

            return $created;
        });

        $this->forgetCaches();

        return $role->load(self::RELATIONS)->loadCount('users');
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateRole(Role $role, array $attributes): Role
    {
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

            return $locked;
        });

        $this->forgetCaches();

        return $updated->refresh()->load(self::RELATIONS)->loadCount('users');
    }

    public function deleteRole(Role $role): void
    {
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

            $locked->syncPermissions([]);
            $locked->delete();
        });

        $this->forgetCaches();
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

    private function forgetCaches(): void
    {
        Cache::forget(self::CACHE_KEY_LIST);
        Cache::forget(ChoUserService::CACHE_KEY_LIST);
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        UserAuthzCache::bumpVersion();
    }
}
