<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\Outlet;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Outlet>
 */
class OutletFactory extends Factory
{
    protected $model = Outlet::class;

    private static int $sequence = 1;

    public function definition(): array
    {
        $seq = self::$sequence++;

        return [
            'company_id' => Company::factory(),
            'code' => sprintf('OUT-%03d', $seq),
            'name' => $this->faker->unique()->city().' #'.$seq,
            'address' => $this->faker->streetAddress(),
            'is_active' => true,
        ];
    }
}
