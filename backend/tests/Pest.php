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
function actingAsErpUserWithRole(string $roleName, array $permissions = [], array $companyIds = []): User
{
    $user = User::factory()->create();
    $role = Role::findOrCreate($roleName, 'web');

    $permissionModels = [];
    foreach ($permissions as $permissionName) {
        $permissionModels[] = Permission::findOrCreate($permissionName, 'web');
    }
    $role->syncPermissions($permissionModels);

    if ($companyIds !== [] && Schema::hasTable('role_has_companies')) {
        \Illuminate\Support\Facades\DB::table('role_has_companies')->where('role_id', $role->getKey())->delete();
        \Illuminate\Support\Facades\DB::table('role_has_companies')->insert(
            array_map(
                static fn (int $companyId): array => [
                    'role_id' => (int) $role->getKey(),
                    'company_id' => $companyId,
                ],
                array_values(array_unique(array_map('intval', $companyIds)))
            )
        );
        \App\Support\UserAuthzCache::bumpVersion();
    }

    $user->assignRole($role);
    Sanctum::actingAs($user);

    return $user;
}
