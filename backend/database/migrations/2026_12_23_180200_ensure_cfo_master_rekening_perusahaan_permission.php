<?php

use App\Enums\MenuPermission;
use App\Support\UserAuthzCache;
use Database\Seeders\PermissionSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    public function up(): void
    {
        if (
            ! Schema::hasTable('permissions')
            || ! Schema::hasTable('roles')
            || ! Schema::hasTable('model_has_roles')
            || ! Schema::hasTable('role_has_permissions')
            || ! Schema::hasTable('users')
        ) {
            return;
        }

        PermissionSeeder::ensureDefaults();

        $cfoRole = Role::query()
            ->where('name', 'cfo')
            ->where('guard_name', 'web')
            ->first();

        if ($cfoRole !== null && $cfoRole->hasPermissionTo(MenuPermission::CFO_PERUSAHAAN->value)) {
            $bankAccountPerm = Permission::findOrCreate(
                MenuPermission::CFO_MASTER_REKENING_PERUSAHAAN->value,
                'web'
            );
            if (! $cfoRole->hasPermissionTo($bankAccountPerm)) {
                $cfoRole->givePermissionTo($bankAccountPerm);
            }
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
        Cache::forget('erp_foodlab:cho:roles:list');
        Cache::forget('erp_foodlab:cho:users:list');
        UserAuthzCache::bumpVersion();
    }

    public function down(): void
    {
        // Intentionally left blank: non-destructive RBAC sync.
    }
};
