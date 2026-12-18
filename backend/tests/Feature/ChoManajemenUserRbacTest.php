<?php

use App\Enums\Agama;
use App\Enums\GolonganDarah;
use App\Enums\JenisDokumen;
use App\Enums\JenisKelamin;
use App\Enums\MenuPermission;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeePosition;
use App\Models\EmploymentStatus;
use App\Models\PayrollGrade;
use App\Models\TaxStatus;
use App\Models\User;
use App\Modules\CHO\Services\ChoRoleService;
use App\Modules\CHO\Services\ChoUserService;
use Database\Seeders\EnsureRbacSeeder;
use Database\Seeders\PermissionSeeder;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;

describe('Spatie Permission & CHO Manajemen User RBAC', function () {
    beforeEach(function () {
        Cache::flush();
        PermissionSeeder::seedDefaults();
    });

    it('creates a linked User with default password 123456789 for each employee, syncs updates, and blocks login when soft-deleted', function () {
        actingAsErpUser();

        $company = Company::factory()->create(['name' => 'PT. FoodLab Utama']);
        $position = EmployeePosition::factory()->create(['name' => 'Analis Pangan']);
        $status = EmploymentStatus::factory()->create(['name' => 'PKWTT']);
        $grade = PayrollGrade::factory()->create(['grade' => 1, 'sub_grade' => 'A']);
        $taxStatus = TaxStatus::factory()->create(['code' => 'TK/0', 'name' => 'TK/0']);

        $res = $this->postJson('/api/v1/modules/cho/employees', [
            'company_id' => $company->id,
            'employee_position_id' => $position->id,
            'employment_status_id' => $status->id,
            'payroll_grade_id' => $grade->id,
            'tax_status_id' => $taxStatus->id,
            'name' => 'Rina Kartika',
            'email' => 'rina.kartika@foodlab.test',
            'phone' => '081234567801',
            'photo_url' => 'https://cdn.foodlab.test/photos/rina.jpg',
            'nik_ktp' => '3273011504960099',
            'nickname' => 'Rina',
            'birth_place' => 'Bandung',
            'birth_date' => '1996-04-15',
            'gender' => JenisKelamin::PEREMPUAN->value,
            'religion' => Agama::ISLAM->value,
            'blood_type' => GolonganDarah::O->value,
            'mother_name' => 'Siti Aminah',
            'ktp_address' => 'Jl. Sukajadi No. 45, Bandung',
            'domicile_address' => 'Jl. Dago Asri No. 12, Bandung',
            'whatsapp_number' => '081234567801',
            'emergency_phone_number' => '081299998888',
            'instagram' => '@rina',
            'tiktok' => '@rinatt',
            'bpjs_ketenagakerjaan' => '19001234567',
            'bpjs_kesehatan' => '0001234567801',
            'npwp_number' => '9123456789012000',
            'documents' => [
                [
                    'document_type' => JenisDokumen::KTP->value,
                    'file_url' => 'https://cdn.foodlab.test/docs/rina-ktp.pdf',
                ],
            ],
        ])->assertCreated();

        $employeeId = (int) $res->json('data.id');
        $userId = (int) $res->json('data.user_id');
        expect($userId)->toBeGreaterThan(0);

        $linkedUser = User::query()->findOrFail($userId);
        expect($linkedUser->email)->toBe('rina.kartika@foodlab.test')
            ->and($linkedUser->name)->toBe('Rina Kartika')
            ->and(Hash::check('123456789', $linkedUser->password))->toBeTrue()
            ->and($linkedUser->hasRole('staff'))->toBeTrue();

        // Employee can log in using default password 123456789
        $loginRes = $this->postJson('/api/v1/auth/login', [
            'email' => 'rina.kartika@foodlab.test',
            'password' => '123456789',
        ])->assertOk()
            ->assertJsonPath('data.user.id', $userId)
            ->assertJsonPath('data.user.is_superadmin', false)
            ->assertJsonPath('data.user.employee.id', $employeeId)
            ->assertJsonPath('data.user.allowed_company_ids', [$company->id]);

        expect($loginRes->json('data.user.roles'))->toContain('staff')
            ->and($loginRes->json('data.user.permissions'))->toContain(MenuPermission::CHO_VIEW_KARYAWAN->value);

        // Updating employee name & email syncs to linked User
        actingAsErpUser();
        $this->patchJson("/api/v1/modules/cho/employees/{$employeeId}", [
            'name' => 'Rina Kartika, S.Tp.',
            'email' => 'rina.baru@foodlab.test',
        ])->assertOk();

        $linkedUser->refresh();
        expect($linkedUser->name)->toBe('Rina Kartika, S.Tp.')
            ->and($linkedUser->email)->toBe('rina.baru@foodlab.test');

        // Soft-deleting employee revokes tokens and prevents login
        $this->deleteJson("/api/v1/modules/cho/employees/{$employeeId}")->assertOk();

        $this->postJson('/api/v1/auth/login', [
            'email' => 'rina.baru@foodlab.test',
            'password' => '123456789',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['email']);
    });

    it('restricts password changes strictly to superadmin role and enforces role permissions across menu routes', function () {
        $superadmin = User::factory()->create(['email' => 'boss@foodlab.test']);
        $superadmin->assignRole(User::SUPERADMIN_ROLE);

        // Create a CHO manager role (has kelola_user + kelola_role, NOT superadmin)
        $choManager = actingAsErpUserWithRole('cho_manager', [
            MenuPermission::CHO_KELOLA_USER->value,
            MenuPermission::CHO_KELOLA_ROLE->value,
        ]);

        $targetEmployeeUser = User::factory()->create([
            'name' => 'Target Karyawan',
            'email' => 'target@foodlab.test',
            'password' => Hash::make('123456789'),
        ]);
        $targetEmployeeUser->assignRole('staff');

        // Non-superadmin CHO manager CAN list users & roles and update user roles
        $this->getJson('/api/v1/modules/cho/users')
            ->assertOk()
            ->assertJsonPath('meta.cache_key', ChoUserService::CACHE_KEY_LIST);

        $this->getJson('/api/v1/modules/cho/roles')
            ->assertOk()
            ->assertJsonPath('meta.cache_key', ChoRoleService::CACHE_KEY_LIST);

        $this->putJson("/api/v1/modules/cho/users/{$targetEmployeeUser->id}", [
            'name' => 'Target Karyawan Updated',
            'email' => 'target@foodlab.test',
            'roles' => ['cfo'],
        ])->assertOk()
            ->assertJsonPath('data.roles.0', 'cfo');

        // Non-superadmin CHO manager CANNOT change password via dedicated endpoint or payload
        $this->putJson("/api/v1/modules/cho/users/{$targetEmployeeUser->id}/password", [
            'password' => 'newpass999',
        ])->assertForbidden();

        $this->putJson("/api/v1/modules/cho/users/{$targetEmployeeUser->id}", [
            'name' => 'Target Karyawan Updated',
            'email' => 'target@foodlab.test',
            'roles' => ['cfo'],
            'password' => 'newpass999',
        ])->assertForbidden();

        // Non-superadmin CANNOT assign superadmin role
        $this->putJson("/api/v1/modules/cho/users/{$targetEmployeeUser->id}", [
            'name' => 'Target Karyawan Updated',
            'email' => 'target@foodlab.test',
            'roles' => [User::SUPERADMIN_ROLE],
        ])->assertForbidden();

        // Non-superadmin CANNOT access CFO or CPO routes
        $this->getJson('/api/v1/modules/cfo/expense-items')->assertForbidden();
        $this->postJson('/api/v1/modules/cfo/companies', ['name' => 'Denied PT', 'series' => 1])->assertForbidden();
        $this->getJson('/api/v1/modules/cmo/payment-packets')->assertForbidden();

        // Switch to superadmin: CAN change target employee's password
        Sanctum::actingAs($superadmin);
        $this->putJson("/api/v1/modules/cho/users/{$targetEmployeeUser->id}/password", [
            'password' => 'secret-new-pass',
        ])->assertOk();

        // Old password fails; new password succeeds
        $this->postJson('/api/v1/auth/login', [
            'email' => 'target@foodlab.test',
            'password' => '123456789',
        ])->assertUnprocessable();

        $this->postJson('/api/v1/auth/login', [
            'email' => 'target@foodlab.test',
            'password' => 'secret-new-pass',
        ])->assertOk();

        // Verify permission-based access limits: targetEmployeeUser currently has 'cfo' role (all menu.cfo.*)
        Sanctum::actingAs($targetEmployeeUser->fresh());
        $this->getJson('/api/v1/modules/cfo/expense-items')->assertOk();
        $this->getJson('/api/v1/modules/cho/users')->assertForbidden();

        // Custom role with ONLY menu.cho.kelola_role & menu.cho.kelola_user -> updating role permissions invalidates authz cache immediately
        Sanctum::actingAs($superadmin);
        $roleRes = $this->postJson('/api/v1/modules/cho/roles', [
            'name' => 'ops_viewer',
            'permissions' => [MenuPermission::CFO_VIEW_OPERASIONAL->value],
        ])->assertCreated();
        $opsViewerRoleId = (int) $roleRes->json('data.id');

        $this->putJson("/api/v1/modules/cho/users/{$targetEmployeeUser->id}", [
            'name' => 'Target Karyawan Updated',
            'email' => 'target@foodlab.test',
            'roles' => ['ops_viewer'],
        ])->assertOk();

        Sanctum::actingAs($targetEmployeeUser->fresh());
        $this->getJson('/api/v1/modules/cfo/expense-items')->assertOk();
        $this->postJson('/api/v1/modules/cfo/expense-items', [])->assertForbidden();

        // Update ops_viewer role to remove CFO_VIEW_OPERASIONAL and grant CHO_KELOLA_USER
        Sanctum::actingAs($superadmin);
        $this->putJson("/api/v1/modules/cho/roles/{$opsViewerRoleId}", [
            'name' => 'ops_viewer',
            'permissions' => [MenuPermission::CHO_KELOLA_USER->value],
        ])->assertOk();

        Sanctum::actingAs($targetEmployeeUser->fresh());
        $this->getJson('/api/v1/modules/cfo/expense-items')->assertForbidden();
        $this->getJson('/api/v1/modules/cho/users')->assertOk();

        // Protecting system superadmin role & assigned roles from deletion
        Sanctum::actingAs($superadmin);
        $superRole = Role::query()->where('name', User::SUPERADMIN_ROLE)->firstOrFail();
        $this->deleteJson("/api/v1/modules/cho/roles/{$superRole->id}")->assertUnprocessable();
        $this->deleteJson("/api/v1/modules/cho/roles/{$opsViewerRoleId}")->assertUnprocessable();
    });

    it('runs EnsureRbacSeeder non-destructively and assigns superadmin to admin@foodlab.test when missing', function () {
        // Simulate an existing production DB before RBAC was seeded:
        // admin@foodlab.test exists with no roles, and staff role has customized permissions.
        DB::table('model_has_roles')->delete();
        DB::table('model_has_permissions')->delete();
        DB::table('role_has_permissions')->delete();
        Role::query()->delete();
        Permission::query()->delete();

        $admin = User::factory()->create([
            'name' => 'ERP Administrator',
            'email' => 'admin@foodlab.test',
        ]);

        $customPermission = Permission::findOrCreate(MenuPermission::CFO_VIEW_OPERASIONAL->value, 'web');
        $staffRole = Role::findOrCreate('staff', 'web');
        $staffRole->syncPermissions([$customPermission]);

        Artisan::call('db:seed', ['--class' => EnsureRbacSeeder::class, '--force' => true]);

        $admin->refresh();
        expect($admin->hasRole(User::SUPERADMIN_ROLE))->toBeTrue()
            ->and(Role::query()->where('name', 'cfo')->exists())->toBeTrue()
            ->and(Role::query()->where('name', User::SUPERADMIN_ROLE)->firstOrFail()->permissions()->count())
                ->toBe(count(MenuPermission::values()))
            ->and($staffRole->fresh()->permissions->pluck('name')->all())
                ->toBe([MenuPermission::CFO_VIEW_OPERASIONAL->value]);

        // Re-running EnsureRbacSeeder is idempotent and preserves intentional demotion when another superadmin exists.
        $otherSuperadmin = User::factory()->create(['email' => 'backup-admin@foodlab.test']);
        $otherSuperadmin->assignRole(User::SUPERADMIN_ROLE);
        $admin->syncRoles(['staff']);

        Artisan::call('db:seed', ['--class' => EnsureRbacSeeder::class, '--force' => true]);

        expect($admin->fresh()->getRoleNames()->all())->toBe(['staff']);
    });

    it('auto-generates unique first-word usernames, allows editing username and optional email, and syncs Pemegang Saham credentials', function () {
        actingAsErpUser();

        // Auto-generates first-word lowercase username when omitted, and increments suffix on collision
        $user1 = $this->postJson('/api/v1/modules/cho/users', [
            'name' => 'Budi Santoso',
            'email' => null,
            'roles' => ['staff'],
        ])->assertCreated()
            ->assertJsonPath('data.username', 'budi')
            ->assertJsonPath('data.email', null);

        $user2 = $this->postJson('/api/v1/modules/cho/users', [
            'name' => 'Budi Hartono',
            'roles' => ['staff'],
        ])->assertCreated()
            ->assertJsonPath('data.username', 'budi2');

        $user2Id = (int) $user2->json('data.id');

        // Rejects duplicate username (case-insensitive) and whitespace
        $this->putJson("/api/v1/modules/cho/users/{$user2Id}", [
            'name' => 'Budi Hartono',
            'username' => 'BUDI',
            'roles' => ['staff'],
        ])->assertUnprocessable()->assertJsonValidationErrors(['username']);

        $this->putJson("/api/v1/modules/cho/users/{$user2Id}", [
            'name' => 'Budi Hartono',
            'username' => 'budi hartono',
            'roles' => ['staff'],
        ])->assertUnprocessable()->assertJsonValidationErrors(['username']);

        // Allows editing username and email cleanly
        $this->putJson("/api/v1/modules/cho/users/{$user2Id}", [
            'name' => 'Budi Hartono',
            'username' => 'budih',
            'email' => 'budih@foodlab.test',
            'roles' => ['cfo'],
        ])->assertOk()
            ->assertJsonPath('data.username', 'budih')
            ->assertJsonPath('data.email', 'budih@foodlab.test');

        // Searchable by username
        $this->getJson('/api/v1/modules/cho/users?search=budih')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $user2Id);

        // Creating Pemegang Saham in CFO generates User with username, default password 123456789, and staff role
        $companyA = Company::factory()->create(['name' => 'PT. Slaras Nusa Foodlab']);
        $companyB = Company::factory()->create(['name' => 'PT. Foodlab Dua']);

        $cap1 = $this->postJson('/api/v1/modules/cfo/capital-companies', [
            'company_id' => $companyA->id,
            'stakeholder_name' => 'Rian Pratama',
            'capital' => 250000000,
        ])->assertCreated();

        $stakeholderUserId = (int) $cap1->json('data.user_id');
        expect($stakeholderUserId)->toBeGreaterThan(0);

        $stakeholderUser = User::query()->findOrFail($stakeholderUserId);
        expect($stakeholderUser->username)->toBe('rian')
            ->and($stakeholderUser->email)->toBeNull()
            ->and(Hash::check('123456789', $stakeholderUser->password))->toBeTrue()
            ->and($stakeholderUser->hasRole('staff'))->toBeTrue();

        // Adding same stakeholder_name in another company shares the same User account
        $cap2 = $this->postJson('/api/v1/modules/cfo/capital-companies', [
            'company_id' => $companyB->id,
            'stakeholder_name' => 'Rian Pratama',
            'capital' => 100000000,
        ])->assertCreated();

        expect((int) $cap2->json('data.user_id'))->toBe($stakeholderUserId);

        // Pemegang Saham can log in via username + default password 123456789
        $this->postJson('/api/v1/auth/login', [
            'email' => 'rian',
            'password' => '123456789',
        ])->assertOk()
            ->assertJsonPath('data.user.id', $stakeholderUserId)
            ->assertJsonPath('data.user.username', 'rian');

        // Pemegang Saham account can be edited through Manajemen User (CHO)
        actingAsErpUser();
        $this->putJson("/api/v1/modules/cho/users/{$stakeholderUserId}", [
            'name' => 'Rian Pratama',
            'username' => 'rian.owner',
            'email' => 'rian@foodlab.test',
            'roles' => ['staff', 'cfo'],
        ])->assertOk()
            ->assertJsonPath('data.username', 'rian.owner')
            ->assertJsonPath('data.email', 'rian@foodlab.test');

        // Cannot delete user while still linked to an active Pemegang Saham
        $this->deleteJson("/api/v1/modules/cho/users/{$stakeholderUserId}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['user']);

        // Soft-deleting all active Pemegang Saham records blocks login for that stakeholder
        $this->deleteJson('/api/v1/modules/cfo/capital-companies/'.$cap1->json('data.id'))->assertOk();
        $this->postJson('/api/v1/auth/login', [
            'email' => 'rian.owner',
            'password' => '123456789',
        ])->assertOk();

        $this->deleteJson('/api/v1/modules/cfo/capital-companies/'.$cap2->json('data.id'))->assertOk();
        $this->postJson('/api/v1/auth/login', [
            'email' => 'rian.owner',
            'password' => '123456789',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['email']);
    });

    it('restricts company list and active company switching by role company_ids while superadmin retains full access', function () {
        $companyA = Company::factory()->create(['name' => 'PT. FoodLab Alpha', 'series' => 1]);
        $companyB = Company::factory()->create(['name' => 'PT. FoodLab Beta', 'series' => 1]);
        $companyC = Company::factory()->create(['name' => 'PT. FoodLab Gamma', 'series' => 2]);

        $superadmin = actingAsErpUser();

        // Superadmin sees all companies and has allowed_company_ids = null
        $this->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.is_superadmin', true)
            ->assertJsonPath('data.allowed_company_ids', null);
        $this->getJson('/api/v1/modules/cfo/companies')->assertOk()->assertJsonCount(3, 'data');
        $this->getJson('/api/v1/modules/cho/role-companies')->assertOk()->assertJsonCount(3, 'data');

        // Create two roles with distinct company privileges
        $roleAlphaRes = $this->postJson('/api/v1/modules/cho/roles', [
            'name' => 'branch_alpha',
            'permissions' => [MenuPermission::CFO_VIEW_OPERASIONAL->value],
            'company_ids' => [$companyA->id],
        ])->assertCreated()
            ->assertJsonPath('data.all_companies', false)
            ->assertJsonPath('data.company_ids', [$companyA->id]);

        $roleAlphaId = (int) $roleAlphaRes->json('data.id');

        $this->postJson('/api/v1/modules/cho/roles', [
            'name' => 'branch_gamma',
            'permissions' => [MenuPermission::CFO_VIEW_ASET->value],
            'company_ids' => [$companyC->id],
        ])->assertCreated()
            ->assertJsonPath('data.company_ids', [$companyC->id]);

        $this->postJson('/api/v1/modules/cho/roles', [
            'name' => 'no_company_role',
            'permissions' => [MenuPermission::CFO_VIEW_OPERASIONAL->value],
            'company_ids' => [],
        ])->assertCreated()
            ->assertJsonPath('data.company_ids', []);

        // User with no_company_role sees 0 companies and is blocked from switching
        $emptyUser = User::factory()->create(['name' => 'No Company User']);
        $emptyUser->assignRole('no_company_role');
        Sanctum::actingAs($emptyUser);

        $this->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.allowed_company_ids', []);
        $this->getJson('/api/v1/modules/cfo/companies')->assertOk()->assertJsonCount(0, 'data');
        $this->postJson('/api/v1/active-company', ['company_id' => $companyA->id])->assertForbidden();

        // User with branch_alpha only sees companyA and can only switch to companyA
        $alphaUser = User::factory()->create([
            'name' => 'Alpha User',
            'username' => 'alphauser',
            'password' => Hash::make('123456789'),
        ]);
        $alphaUser->assignRole('branch_alpha');

        // Warm company cache as superadmin first to ensure filtered cache returns only allowed companies
        Sanctum::actingAs($superadmin);
        $this->getJson('/api/v1/modules/cfo/companies')->assertOk()->assertJsonCount(3, 'data');

        Sanctum::actingAs($alphaUser);
        $this->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.allowed_company_ids', [$companyA->id]);

        $this->getJson('/api/v1/modules/cfo/companies')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $companyA->id);

        $this->getJson('/api/v1/modules/cfo/companies?page=1&per_page=10')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.total', 1);

        $this->postJson('/api/v1/active-company', ['company_id' => $companyA->id])->assertOk();
        $this->postJson('/api/v1/active-company', ['company_id' => $companyB->id])->assertForbidden();

        $this->withHeader('X-Active-Company-Id', (string) $companyA->id)
            ->getJson('/api/v1/modules/cfo/expense-items')
            ->assertOk();

        $this->withHeader('X-Active-Company-Id', (string) $companyB->id)
            ->getJson('/api/v1/modules/cfo/expense-items')
            ->assertForbidden();

        // Updating role company_ids immediately updates UserAuthzCache
        Sanctum::actingAs($superadmin);
        $this->putJson("/api/v1/modules/cho/roles/{$roleAlphaId}", [
            'name' => 'branch_alpha',
            'permissions' => [MenuPermission::CFO_VIEW_OPERASIONAL->value],
            'company_ids' => [$companyB->id],
        ])->assertOk()
            ->assertJsonPath('data.company_ids', [$companyB->id]);

        Sanctum::actingAs($alphaUser->fresh());
        $this->getJson('/api/v1/modules/cfo/companies')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $companyB->id);
        $this->postJson('/api/v1/active-company', ['company_id' => $companyA->id])->assertForbidden();
        $this->postJson('/api/v1/active-company', ['company_id' => $companyB->id])->assertOk();

        // Assigning multiple roles grants the union of their allowed companies
        $alphaUser->assignRole('branch_gamma');
        Sanctum::actingAs($superadmin);
        $this->putJson("/api/v1/modules/cho/users/{$alphaUser->id}", [
            'name' => 'Alpha User',
            'username' => 'alphauser',
            'roles' => ['branch_alpha', 'branch_gamma'],
        ])->assertOk();

        Sanctum::actingAs($alphaUser->fresh());
        $this->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.allowed_company_ids', [$companyB->id, $companyC->id]);
        $this->getJson('/api/v1/modules/cfo/companies')->assertOk()->assertJsonCount(2, 'data');
    });

    it('automatically grants a newly created employee default RBAC access to their employee company_id, unions with role companies, and isolates other companies', function () {
        actingAsErpUser();

        $companyA = Company::factory()->create(['name' => 'PT. FoodLab Cabang A', 'series' => 1]);
        $companyB = Company::factory()->create(['name' => 'PT. FoodLab Cabang B', 'series' => 1]);
        $position = EmployeePosition::factory()->create(['name' => 'Analis Cabang']);
        $status = EmploymentStatus::factory()->create(['name' => 'PKWTT']);
        $grade = PayrollGrade::factory()->create(['grade' => 1, 'sub_grade' => 'B']);
        $taxStatus = TaxStatus::factory()->create(['code' => 'TK/1', 'name' => 'TK/1']);

        $createRes = $this->postJson('/api/v1/modules/cho/employees', [
            'company_id' => $companyA->id,
            'employee_position_id' => $position->id,
            'employment_status_id' => $status->id,
            'payroll_grade_id' => $grade->id,
            'tax_status_id' => $taxStatus->id,
            'name' => 'Siti Cabang A',
            'email' => 'siti.a@foodlab.test',
            'phone' => '081234567899',
            'photo_url' => 'https://cdn.foodlab.test/photos/siti.jpg',
            'nik_ktp' => '3273011504960088',
            'nickname' => 'Siti',
            'birth_place' => 'Bandung',
            'birth_date' => '1996-04-15',
            'gender' => JenisKelamin::PEREMPUAN->value,
            'religion' => Agama::ISLAM->value,
            'blood_type' => GolonganDarah::A->value,
            'mother_name' => 'Aminah',
            'ktp_address' => 'Jl. Merdeka No. 1',
            'domicile_address' => 'Jl. Merdeka No. 1',
            'whatsapp_number' => '081234567899',
            'emergency_phone_number' => '081299998877',
            'instagram' => '@siti',
            'tiktok' => '@sititt',
            'bpjs_ketenagakerjaan' => '19001234588',
            'bpjs_kesehatan' => '0001234567888',
            'npwp_number' => '9123456789012888',
            'documents' => [
                [
                    'document_type' => JenisDokumen::KTP->value,
                    'file_url' => 'https://cdn.foodlab.test/docs/siti-ktp.pdf',
                ],
            ],
        ])->assertCreated();

        $employeeId = (int) $createRes->json('data.id');
        $linkedUser = User::query()->findOrFail((int) $createRes->json('data.user_id'));

        // Even though 'staff' has no role_has_companies entries, the employee sees only companyA
        Sanctum::actingAs($linkedUser);
        $this->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.allowed_company_ids', [$companyA->id]);
        $this->getJson('/api/v1/modules/cfo/companies')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $companyA->id);
        $this->postJson('/api/v1/active-company', ['company_id' => $companyA->id])->assertOk();
        $this->postJson('/api/v1/active-company', ['company_id' => $companyB->id])->assertForbidden();

        // Adding a role with companyB grants the union [companyA, companyB]
        actingAsErpUser();
        $this->postJson('/api/v1/modules/cho/roles', [
            'name' => 'cabang_b_viewer',
            'permissions' => [MenuPermission::CFO_VIEW_OPERASIONAL->value],
            'company_ids' => [$companyB->id],
        ])->assertCreated();

        $this->putJson("/api/v1/modules/cho/users/{$linkedUser->id}", [
            'name' => 'Siti Cabang A',
            'username' => $linkedUser->username,
            'email' => 'siti.a@foodlab.test',
            'roles' => ['staff', 'cabang_b_viewer'],
        ])->assertOk();

        Sanctum::actingAs($linkedUser->fresh());
        $this->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.allowed_company_ids', [$companyA->id, $companyB->id]);
        $this->postJson('/api/v1/active-company', ['company_id' => $companyB->id])->assertOk();

        // Transferring the employee's company_id to companyB updates UserAuthzCache immediately
        actingAsErpUser();
        $this->putJson("/api/v1/modules/cho/users/{$linkedUser->id}", [
            'name' => 'Siti Cabang A',
            'username' => $linkedUser->username,
            'email' => 'siti.a@foodlab.test',
            'roles' => ['staff'],
        ])->assertOk();

        $this->patchJson("/api/v1/modules/cho/employees/{$employeeId}", [
            'company_id' => $companyB->id,
        ])->assertOk();

        Sanctum::actingAs($linkedUser->fresh());
        $this->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.allowed_company_ids', [$companyB->id]);
        $this->postJson('/api/v1/active-company', ['company_id' => $companyA->id])->assertForbidden();
        $this->postJson('/api/v1/active-company', ['company_id' => $companyB->id])->assertOk();
    });
});
