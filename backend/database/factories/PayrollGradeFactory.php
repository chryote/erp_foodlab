<?php

namespace Database\Factories;

use App\Models\PayrollGrade;
use App\Modules\CHO\Services\PayrollGradeService;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PayrollGrade>
 */
class PayrollGradeFactory extends Factory
{
    protected $model = PayrollGrade::class;

    public function definition(): array
    {
        return [
            'grade' => $this->faker->numberBetween(1, 20),
            'sub_grade' => strtoupper($this->faker->unique()->bothify('?##')),
            'level_label' => $this->faker->randomElement([
                'staff, spv',
                'staff khusus, spv khusus',
                'manager',
            ]),
            'base_salary' => $this->faker->numberBetween(30, 150) * 100000,
            'position_allowance' => $this->faker->numberBetween(0, 30) * 100000,
            'total_gross' => fn (array $attributes): float => $this->computed($attributes)['total_gross'],
            'bpjs_kesehatan_company' => fn (array $attributes): float => $this->computed($attributes)['bpjs_kesehatan_company'],
            'bpjs_kesehatan_employee' => fn (array $attributes): float => $this->computed($attributes)['bpjs_kesehatan_employee'],
            'bpjs_ketenagakerjaan_company' => fn (array $attributes): float => $this->computed($attributes)['bpjs_ketenagakerjaan_company'],
            'bpjs_ketenagakerjaan_employee' => fn (array $attributes): float => $this->computed($attributes)['bpjs_ketenagakerjaan_employee'],
            'net_employee_received' => fn (array $attributes): float => $this->computed($attributes)['net_employee_received'],
            'total_company_cost' => fn (array $attributes): float => $this->computed($attributes)['total_company_cost'],
        ];
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, float>
     */
    private function computed(array $attributes): array
    {
        return PayrollGradeService::computeDerivedPayroll(
            (float) $attributes['base_salary'],
            (float) ($attributes['position_allowance'] ?? 0)
        );
    }
}
