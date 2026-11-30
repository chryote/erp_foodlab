<?php

namespace Database\Factories;

use App\Models\KabupatenKota;
use App\Models\Kecamatan;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Kecamatan>
 */
class KecamatanFactory extends Factory
{
    protected $model = Kecamatan::class;

    private static int $sequence = 1;

    public function definition(): array
    {
        $seq = self::$sequence++;

        return [
            'kabupaten_kota_id' => KabupatenKota::factory(),
            'code' => sprintf('KC%08d', $seq),
            'name' => 'Kecamatan '.$this->faker->unique()->streetName().' #'.$seq,
            'sum_population' => null,
        ];
    }
}
