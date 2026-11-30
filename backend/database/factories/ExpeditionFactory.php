<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\Expedition;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Expedition>
 */
class ExpeditionFactory extends Factory
{
    protected $model = Expedition::class;

    private static int $sequence = 1;

    public function definition(): array
    {
        $seq = self::$sequence++;

        return [
            'company_owner_id' => Company::factory(),
            'name' => 'Ekspedisi '.ucfirst($this->faker->unique()->words(2, true)).' #'.$seq,
            'delivery_fee' => round($this->faker->randomFloat(2, 5000, 50000), 2),
        ];
    }
}
