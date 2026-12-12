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

        $choRole = Role::query()
            ->where('name', 'cho')
            ->where('guard_name', 'web')
            ->first();

        if ($choRole !== null && $choRole->hasPermissionTo(MenuPermission::CHO_INPUT_ABSENSI->value)) {
            $scannerPerm = Permission::findOrCreate(MenuPermission::CHO_SCANNER_ABSENSI->value, 'web');
            if (! $choRole->hasPermissionTo($scannerPerm)) {
                $choRole->givePermissionTo($scannerPerm);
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
