<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\EmployeeTeam;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<EmployeeTeam>
 */
class EmployeeTeamFactory extends Factory
{
    protected $model = EmployeeTeam::class;

    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'name' => 'Tim '.$this->faker->unique()->words(2, true),
        ];
    }
}
