<?php

namespace App\Support;

use App\Enums\MenuPermission;
use App\Models\Company;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schema;

/**
 * Caches each user's effective Spatie roles, menu permissions, and allowed
 * company IDs so warm authorization checks execute with zero SQL queries.
 */
final class UserAuthzCache
{
    private const VERSION_KEY = 'erp_foodlab:authz:version';

    public static function version(): int
    {
        return (int) Cache::get(self::VERSION_KEY, 1);
    }

    public static function cacheKeyForUser(int $userId): string
    {
        return sprintf('erp_foodlab:authz:v%d:user:%d', self::version(), $userId);
    }

    public static function forgetForUser(int $userId): void
    {
        Cache::forget(self::cacheKeyForUser($userId));
    }

    public static function bumpVersion(): void
    {
        Cache::put(self::VERSION_KEY, self::version() + 1, now()->addDays(7));
    }

    public static function canAccessCompany(User $user, int $companyId): bool
    {
        $authz = self::resolve($user);
        if ($authz['is_superadmin'] || $authz['allowed_company_ids'] === null) {
            return true;
        }

        return in_array($companyId, $authz['allowed_company_ids'], true);
    }

    /**
     * @return array{roles: list<string>, permissions: list<string>, is_superadmin: bool, allowed_company_ids: list<int>|null}
     */
    public static function resolve(User $user): array
    {
        $userId = (int) $user->getKey();

        return Cache::remember(
            self::cacheKeyForUser($userId),
            60,
            static function () use ($user): array {
                $user->loadMissing(['roles.permissions', 'permissions']);

                $roles = $user->roles
                    ->pluck('name')
                    ->map(static fn ($name): string => (string) $name)
                    ->values()
                    ->all();

                $isSuperAdmin = in_array(User::SUPERADMIN_ROLE, $roles, true);

                if ($isSuperAdmin) {
                    $permissions = MenuPermission::values();
                    $allowedCompanyIds = null;
                } else {
                    $permissions = $user->getAllPermissions()
                        ->pluck('name')
                        ->map(static fn ($name): string => (string) $name)
                        ->unique()
                        ->values()
                        ->all();

                    $roleIds = $user->roles
                        ->pluck('id')
                        ->map(static fn ($id): int => (int) $id)
                        ->values()
                        ->all();

                    if ($roleIds === [] || ! Schema::hasTable('role_has_companies')) {
                        $allowedCompanyIds = [];
                    } else {
                        $allowedCompanyIds = Company::query()
                            ->join('role_has_companies', 'companies.id', '=', 'role_has_companies.company_id')
                            ->whereIn('role_has_companies.role_id', $roleIds)
                            ->whereNull('companies.deleted_at')
                            ->distinct()
                            ->orderBy('companies.id')
                            ->pluck('companies.id')
                            ->map(static fn ($id): int => (int) $id)
                            ->values()
                            ->all();
                    }
                }

                return [
                    'roles' => $roles,
                    'permissions' => $permissions,
                    'is_superadmin' => $isSuperAdmin,
                    'allowed_company_ids' => $allowedCompanyIds,
                ];
            }
        );
    }
}
