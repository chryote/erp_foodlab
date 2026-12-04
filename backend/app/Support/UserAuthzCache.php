<?php

namespace App\Support;

use App\Enums\MenuPermission;
use App\Models\User;
use Illuminate\Support\Facades\Cache;

/**
 * Caches each user's effective Spatie roles and menu permissions so warm
 * authorization checks execute with zero SQL queries.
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

    /**
     * @return array{roles: list<string>, permissions: list<string>, is_superadmin: bool}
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
                } else {
                    $permissions = $user->getAllPermissions()
                        ->pluck('name')
                        ->map(static fn ($name): string => (string) $name)
                        ->unique()
                        ->values()
                        ->all();
                }

                return [
                    'roles' => $roles,
                    'permissions' => $permissions,
                    'is_superadmin' => $isSuperAdmin,
                ];
            }
        );
    }
}
