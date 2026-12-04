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
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $allPermissionNames = MenuPermission::values();

        foreach ($allPermissionNames as $permissionName) {
            Permission::findOrCreate($permissionName, 'web');
        }

        $roleDefinitions = [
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

        foreach ($roleDefinitions as $roleName => $permissions) {
            $role = Role::findOrCreate($roleName, 'web');
            $role->syncPermissions($permissions);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
        UserAuthzCache::bumpVersion();
    }
}
