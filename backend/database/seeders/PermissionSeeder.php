<?php

namespace Database\Seeders;

use App\Enums\MenuPermission;
use App\Models\User;
use App\Support\UserAuthzCache;
use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class PermissionSeeder extends Seeder
{
    public function run(): void
    {
        self::seedDefaults();
    }

    public static function seedDefaults(): void
    {
        self::syncRoles(overwriteExistingRoles: true, assignAdminRole: false);
    }

    /**
     * Non-destructive, idempotent RBAC bootstrap for production deployments:
     * - Creates any missing MenuPermission entries and default roles without overwriting
     *   customized permissions on existing non-superadmin roles.
     * - Ensures admin@foodlab.test receives superadmin if it exists with no roles (or if no superadmin exists yet).
     */
    public static function ensureDefaults(): void
    {
        self::syncRoles(overwriteExistingRoles: false, assignAdminRole: true);
    }

    private static function syncRoles(bool $overwriteExistingRoles, bool $assignAdminRole): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $allPermissionNames = MenuPermission::values();

        foreach ($allPermissionNames as $permissionName) {
            Permission::findOrCreate($permissionName, 'web');
        }

        foreach (self::roleDefinitions($allPermissionNames) as $roleName => $permissions) {
            $existing = Role::query()
                ->where('name', $roleName)
                ->where('guard_name', 'web')
                ->first();

            if ($existing === null) {
                $role = Role::findOrCreate($roleName, 'web');
                $role->syncPermissions($permissions);
            } elseif ($overwriteExistingRoles || $roleName === User::SUPERADMIN_ROLE) {
                $existing->syncPermissions($permissions);
            }
        }

        if ($assignAdminRole) {
            self::ensureAdminSuperadminRole();
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
        UserAuthzCache::bumpVersion();
    }

    /**
     * @param  list<string>  $allPermissionNames
     * @return array<string, list<string>>
     */
    private static function roleDefinitions(array $allPermissionNames): array
    {
        return [
            User::SUPERADMIN_ROLE => $allPermissionNames,
            'cfo' => MenuPermission::valuesForModule('CFO'),
            'cho' => MenuPermission::valuesForModule('CHO'),
            'cpo' => MenuPermission::valuesForModule('CPO'),
            'cdo' => MenuPermission::valuesForModule('CDO'),
            'cmo' => MenuPermission::valuesForModule('CMO'),
            'staff' => [
                MenuPermission::CFO_VIEW_OPERASIONAL->value,
                MenuPermission::CFO_VIEW_ASET->value,
                MenuPermission::CHO_VIEW_KARYAWAN->value,
                MenuPermission::CHO_VIEW_PRESENSI->value,
                MenuPermission::CPO_VIEW_PAKET_AWAL->value,
            ],
        ];
    }

    private static function ensureAdminSuperadminRole(): void
    {
        $admin = User::query()
            ->whereRaw('LOWER(email) = ?', ['admin@foodlab.test'])
            ->first();

        if ($admin === null || $admin->hasRole(User::SUPERADMIN_ROLE)) {
            return;
        }

        $hasAnyRole = $admin->roles()->exists();
        $hasAnySuperadmin = User::role(User::SUPERADMIN_ROLE, 'web')->exists();

        if (! $hasAnyRole || ! $hasAnySuperadmin) {
            $admin->assignRole(User::SUPERADMIN_ROLE);
            UserAuthzCache::forgetForUser((int) $admin->getKey());
        }
    }
}
