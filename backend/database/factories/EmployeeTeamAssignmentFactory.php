<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeTeam;
use App\Models\EmployeeTeamAssignment;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<EmployeeTeamAssignment>
 */
class EmployeeTeamAssignmentFactory extends Factory
{
    protected $model = EmployeeTeamAssignment::class;

    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'employee_team_id' => function (array $attributes): int {
                return EmployeeTeam::factory()->create([
                    'company_id' => $attributes['company_id'],
                ])->id;
            },
            'employee_id' => function (array $attributes): int {
                return Employee::factory()->create([
                    'company_id' => $attributes['company_id'],
                ])->id;
            },
        ];
    }
}
