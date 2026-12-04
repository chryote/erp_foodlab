<?php

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

pest()->extend(TestCase::class)
    ->use(RefreshDatabase::class)
    ->in('Feature');

pest()->extend(TestCase::class)
    ->in('Unit');

function actingAsErpUser(): User
{
    $user = User::factory()->create();

    if (Schema::hasTable('roles')) {
        $role = Role::findOrCreate(User::SUPERADMIN_ROLE, 'web');
        $user->assignRole($role);
    }

    Sanctum::actingAs($user);

    return $user;
}

/**
 * @param  list<string>  $permissions
 */
function actingAsErpUserWithRole(string $roleName, array $permissions = []): User
{
    $user = User::factory()->create();
    $role = Role::findOrCreate($roleName, 'web');

    $permissionModels = [];
    foreach ($permissions as $permissionName) {
        $permissionModels[] = Permission::findOrCreate($permissionName, 'web');
    }
    $role->syncPermissions($permissionModels);

    $user->assignRole($role);
    Sanctum::actingAs($user);

    return $user;
}
