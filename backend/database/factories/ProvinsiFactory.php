<?php

namespace Database\Factories;

use App\Models\Provinsi;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Provinsi>
 */
class ProvinsiFactory extends Factory
{
    protected $model = Provinsi::class;

    private static int $sequence = 1;

    public function definition(): array
    {
        $seq = self::$sequence++;

        return [
            'code' => sprintf('P%08d', $seq),
            'name' => 'Provinsi '.$this->faker->unique()->state().' #'.$seq,
            'sum_population' => $this->faker->numberBetween(500_000, 50_000_000),
        ];
    }
}
