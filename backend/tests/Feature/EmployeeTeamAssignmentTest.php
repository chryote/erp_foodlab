<?php

use App\Enums\MenuPermission;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeTeam;
use App\Models\EmployeeTeamAssignment;
use App\Modules\CHO\Services\EmployeeTeamAssignmentService;
use App\Modules\CHO\Services\EmployeeTeamService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

describe('EmployeeTeam & EmployeeTeamAssignment CHO module', function () {
    beforeEach(function () {
        Cache::flush();
        actingAsErpUser();
    });

    it('supports Team CRUD and EmployeeTeamAssignment CRUD, filtering, sorting, includes, active_company, and warm zero-query cache', function () {
        $companyA = Company::factory()->create(['name' => 'PT. Foodlab Alpha']);
        $companyB = Company::factory()->create(['name' => 'PT. Foodlab Beta']);

        $empA1 = Employee::factory()->create(['company_id' => $companyA->id, 'name' => 'Nadia Putri']);
        $empA2 = Employee::factory()->create(['company_id' => $companyA->id, 'name' => 'Budi Santoso']);
        $empB1 = Employee::factory()->create(['company_id' => $companyB->id, 'name' => 'Citra Lestari']);

        // 1. Create Teams in Company A & Company B
        $teamA1Res = $this->postJson('/api/v1/modules/cho/employee-teams', [
            'company_id' => $companyA->id,
            'name' => 'Tim Laboratorium Kimia',
        ])->assertCreated()
            ->assertJsonStructure([
                'data' => [
                    'id',
                    'company_id',
                    'name',
                    'assignments_count',
                    'company',
                    'created_at',
                    'updated_at',
                    'deleted_at',
                ],
            ])
            ->assertJsonMissingPath('data.active_flag')
            ->assertJsonPath('data.company_id', $companyA->id)
            ->assertJsonPath('data.name', 'Tim Laboratorium Kimia');

        $teamA1Id = (int) $teamA1Res->json('data.id');

        $teamA2Res = $this->postJson('/api/v1/modules/cho/employee-teams', [
            'company_id' => $companyA->id,
            'name' => 'Tim Mikrobiologi',
        ])->assertCreated();
        $teamA2Id = (int) $teamA2Res->json('data.id');

        $teamB1 = EmployeeTeam::factory()->create([
            'company_id' => $companyB->id,
            'name' => 'Tim Operasional Beta',
        ]);

        // 2. Assign empA1 to teamA1 and empB1 to teamB1
        $assignA1Res = $this->postJson('/api/v1/modules/cho/employee-team-assignments', [
            'company_id' => $companyA->id,
            'employee_team_id' => $teamA1Id,
            'employee_id' => $empA1->id,
        ])->assertCreated()
            ->assertJsonStructure([
                'data' => [
                    'id',
                    'company_id',
                    'employee_team_id',
                    'employee_id',
                    'company',
                    'employee_team',
                    'employee',
                    'created_at',
                    'updated_at',
                    'deleted_at',
                ],
            ])
            ->assertJsonMissingPath('data.active_flag')
            ->assertJsonPath('data.company_id', $companyA->id)
            ->assertJsonPath('data.employee_team_id', $teamA1Id)
            ->assertJsonPath('data.employee_id', $empA1->id)
            ->assertJsonPath('data.employee.name', 'Nadia Putri')
            ->assertJsonPath('data.employee_team.name', 'Tim Laboratorium Kimia');

        $assignA1Id = (int) $assignA1Res->json('data.id');

        $assignB1 = EmployeeTeamAssignment::factory()->create([
            'company_id' => $companyB->id,
            'employee_team_id' => $teamB1->id,
            'employee_id' => $empB1->id,
        ]);

        // 3. Unfiltered list populates cache & warm cache uses 0 queries
        expect(Cache::has(EmployeeTeamService::CACHE_KEY_LIST))->toBeFalse();
        expect(Cache::has(EmployeeTeamAssignmentService::CACHE_KEY_LIST))->toBeFalse();

        $this->getJson('/api/v1/modules/cho/employee-teams')
            ->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('meta.cache_key', EmployeeTeamService::CACHE_KEY_LIST);

        $this->getJson('/api/v1/modules/cho/employee-team-assignments')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.cache_key', EmployeeTeamAssignmentService::CACHE_KEY_LIST);

        expect(Cache::has(EmployeeTeamService::CACHE_KEY_LIST))->toBeTrue();
        expect(Cache::has(EmployeeTeamAssignmentService::CACHE_KEY_LIST))->toBeTrue();

        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->getJson('/api/v1/modules/cho/employee-teams')->assertOk();
        $this->getJson('/api/v1/modules/cho/employee-team-assignments')->assertOk();
        $warmQueries = DB::getQueryLog();
        DB::disableQueryLog();
        expect($warmQueries)->toHaveCount(0);

        // 4. Filter by company_id, employee_team_id, employee_id, search (including whitespace), and active_company=1
        $this->getJson("/api/v1/modules/cho/employee-teams?filter[company_id]={$companyA->id}&sort=-name")
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $teamA2Id)
            ->assertJsonPath('data.1.id', $teamA1Id);

        $this->getJson('/api/v1/modules/cho/employee-teams?filter[search]=Kimia')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $teamA1Id);

        $this->getJson('/api/v1/modules/cho/employee-teams?filter[search]=%20%20%20')
            ->assertOk()
            ->assertJsonCount(3, 'data');

        $this->getJson("/api/v1/modules/cho/employee-team-assignments?filter[company_id]={$companyA->id}&filter[employee_team_id]={$teamA1Id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $assignA1Id);

        $this->getJson("/api/v1/modules/cho/employee-team-assignments?filter[employee_id]={$empB1->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $assignB1->id);

        $this->getJson('/api/v1/modules/cho/employee-team-assignments?filter[search]=Nadia')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $assignA1Id);

        $this->getJson('/api/v1/modules/cho/employee-teams?active_company=1', ['X-Active-Company-Id' => (string) $companyA->id])
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->getJson('/api/v1/modules/cho/employee-team-assignments?active_company=1', ['X-Active-Company-Id' => (string) $companyA->id])
            ->assertOk()
            ->assertJsonCount(1, 'data');

        // 5. Show, PUT/PATCH rename team, and PATCH move employee to another team
        $this->getJson("/api/v1/modules/cho/employee-teams/{$teamA1Id}")
            ->assertOk()
            ->assertJsonPath('data.assignments_count', 1);

        $this->patchJson("/api/v1/modules/cho/employee-teams/{$teamA1Id}", [
            'name' => 'Tim   Kimia   Pangan',
        ])->assertOk()
            ->assertJsonPath('data.name', 'Tim Kimia Pangan');

        $this->patchJson("/api/v1/modules/cho/employee-team-assignments/{$assignA1Id}", [
            'employee_team_id' => $teamA2Id,
        ])->assertOk()
            ->assertJsonPath('data.employee_team_id', $teamA2Id);

        $this->getJson("/api/v1/modules/cho/employee-team-assignments/{$assignA1Id}")
            ->assertOk()
            ->assertJsonPath('data.employee_team_id', $teamA2Id);

        // 6. Unassign (DELETE assignment) -> employee can be assigned again
        $this->deleteJson("/api/v1/modules/cho/employee-team-assignments/{$assignA1Id}")->assertOk();
        $this->assertSoftDeleted('employee_team_assignments', ['id' => $assignA1Id]);

        $reassignedRes = $this->postJson('/api/v1/modules/cho/employee-team-assignments', [
            'company_id' => $companyA->id,
            'employee_team_id' => $teamA1Id,
            'employee_id' => $empA1->id,
        ])->assertCreated();
        $reassignedId = (int) $reassignedRes->json('data.id');

        // 7. Assign empA2 to teamA2, then delete teamA2 -> soft-deletes teamA2 and its assignment so empA2 is available again
        $assignA2Res = $this->postJson('/api/v1/modules/cho/employee-team-assignments', [
            'company_id' => $companyA->id,
            'employee_team_id' => $teamA2Id,
            'employee_id' => $empA2->id,
        ])->assertCreated();
        $assignA2Id = (int) $assignA2Res->json('data.id');

        $this->deleteJson("/api/v1/modules/cho/employee-teams/{$teamA2Id}")->assertOk();
        $this->assertSoftDeleted('employee_teams', ['id' => $teamA2Id]);
        $this->assertSoftDeleted('employee_team_assignments', ['id' => $assignA2Id]);

        // Re-create team with same name after soft-delete succeeds
        $this->postJson('/api/v1/modules/cho/employee-teams', [
            'company_id' => $companyA->id,
            'name' => 'Tim Mikrobiologi',
        ])->assertCreated();

        // Clean up empA1 assignment
        $this->deleteJson("/api/v1/modules/cho/employee-team-assignments/{$reassignedId}")->assertOk();
    });

    it('enforces validation rules, active uniqueness, cross-company isolation, and delete/company-change guards', function () {
        $companyA = Company::factory()->create(['name' => 'PT. Guard Alpha']);
        $companyB = Company::factory()->create(['name' => 'PT. Guard Beta']);

        $empA = Employee::factory()->create(['company_id' => $companyA->id, 'name' => 'Ahmad']);
        $empB = Employee::factory()->create(['company_id' => $companyB->id, 'name' => 'Sari']);

        $teamA = EmployeeTeam::factory()->create(['company_id' => $companyA->id, 'name' => 'Tim Produksi']);
        $teamB = EmployeeTeam::factory()->create(['company_id' => $companyB->id, 'name' => 'Tim Produksi']);

        // Case & whitespace duplicate team name in same company rejected (422)
        $this->postJson('/api/v1/modules/cho/employee-teams', [
            'company_id' => $companyA->id,
            'name' => '  tim   PRODUKSI ',
        ])->assertUnprocessable()->assertJsonValidationErrors(['name']);

        // Cross-company team/employee mismatch rejected (422)
        $this->postJson('/api/v1/modules/cho/employee-team-assignments', [
            'company_id' => $companyA->id,
            'employee_team_id' => $teamB->id,
            'employee_id' => $empA->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['employee_team_id']);

        $this->postJson('/api/v1/modules/cho/employee-team-assignments', [
            'company_id' => $companyA->id,
            'employee_team_id' => $teamA->id,
            'employee_id' => $empB->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['employee_id']);

        // Assign empA to teamA
        $assignment = EmployeeTeamAssignment::factory()->create([
            'company_id' => $companyA->id,
            'employee_team_id' => $teamA->id,
            'employee_id' => $empA->id,
        ]);

        // Duplicate active assignment for same employee in same company rejected (422)
        $teamA2 = EmployeeTeam::factory()->create(['company_id' => $companyA->id, 'name' => 'Tim QC']);
        $this->postJson('/api/v1/modules/cho/employee-team-assignments', [
            'company_id' => $companyA->id,
            'employee_team_id' => $teamA2->id,
            'employee_id' => $empA->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['employee_id']);

        // Cannot change company_id of team with active assignments
        $this->patchJson("/api/v1/modules/cho/employee-teams/{$teamA->id}", [
            'company_id' => $companyB->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['company_id']);

        // Cannot delete employee or change employee company_id while assigned to a team
        $this->patchJson("/api/v1/modules/cho/employees/{$empA->id}", [
            'company_id' => $companyB->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['company_id']);

        $this->deleteJson("/api/v1/modules/cho/employees/{$empA->id}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['employee']);

        // Soft-deleted team cannot be assigned to
        $teamA2->delete();
        $empA2 = Employee::factory()->create(['company_id' => $companyA->id, 'name' => 'Bima']);
        $this->postJson('/api/v1/modules/cho/employee-team-assignments', [
            'company_id' => $companyA->id,
            'employee_team_id' => $teamA2->id,
            'employee_id' => $empA2->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['employee_team_id']);

        // Idempotency-Key returns same response on replay
        $idempotencyKey = 'team-create-001';
        $first = $this->withHeader('Idempotency-Key', $idempotencyKey)
            ->postJson('/api/v1/modules/cho/employee-teams', [
                'company_id' => $companyA->id,
                'name' => 'Tim Idempotent',
            ])->assertCreated();

        $replay = $this->withHeader('Idempotency-Key', $idempotencyKey)
            ->postJson('/api/v1/modules/cho/employee-teams', [
                'company_id' => $companyA->id,
                'name' => 'Tim Idempotent',
            ])->assertCreated();

        expect($replay->json('data.id'))->toBe($first->json('data.id'));

        // Clean up assignment so test completes cleanly
        $assignment->delete();
    });

    it('enforces RBAC permissions on employee-teams and employee-team-assignments endpoints', function () {
        $company = Company::factory()->create();
        $employee = Employee::factory()->create(['company_id' => $company->id]);

        // Viewer with only VIEW_KARYAWAN can read, cannot write
        actingAsErpUserWithRole('cho_viewer', [MenuPermission::CHO_VIEW_KARYAWAN->value], [$company->id]);
        $this->getJson('/api/v1/modules/cho/employee-teams')->assertOk();
        $this->getJson('/api/v1/modules/cho/employee-team-assignments')->assertOk();
        $this->postJson('/api/v1/modules/cho/employee-teams', [
            'company_id' => $company->id,
            'name' => 'Tim Blocked',
        ])->assertForbidden();

        // User with CHO_TIM_KARYAWAN can read employees, teams, and mutate teams/assignments
        actingAsErpUserWithRole('team_manager', [MenuPermission::CHO_TIM_KARYAWAN->value], [$company->id]);
        $this->getJson('/api/v1/modules/cho/employees?active_company=1')->assertOk();

        $teamRes = $this->postJson('/api/v1/modules/cho/employee-teams', [
            'company_id' => $company->id,
            'name' => 'Tim Analis',
        ])->assertCreated();

        $this->postJson('/api/v1/modules/cho/employee-team-assignments', [
            'company_id' => $company->id,
            'employee_team_id' => $teamRes->json('data.id'),
            'employee_id' => $employee->id,
        ])->assertCreated();
    });
});
