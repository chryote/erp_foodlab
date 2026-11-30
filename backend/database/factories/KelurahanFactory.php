<?php

namespace Database\Factories;

use App\Models\Kecamatan;
use App\Models\Kelurahan;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Kelurahan>
 */
class KelurahanFactory extends Factory
{
    protected $model = Kelurahan::class;

    private static int $sequence = 1;

    public function definition(): array
    {
        $seq = self::$sequence++;

        return [
            'kecamatan_id' => Kecamatan::factory(),
            'code' => sprintf('KL%010d', $seq),
            'name' => 'Kelurahan '.$this->faker->unique()->streetName().' #'.$seq,
            'sum_population' => null,
        ];
    }
}
