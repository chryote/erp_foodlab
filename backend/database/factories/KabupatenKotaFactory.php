<?php

namespace Database\Factories;

use App\Enums\KabupatenKotaType;
use App\Models\KabupatenKota;
use App\Models\Provinsi;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<KabupatenKota>
 */
class KabupatenKotaFactory extends Factory
{
    protected $model = KabupatenKota::class;

    private static int $sequence = 1;

    public function definition(): array
    {
        $seq = self::$sequence++;
        $type = $seq % 2 === 0 ? KabupatenKotaType::Kota : KabupatenKotaType::Kabupaten;

        return [
            'provinsi_id' => Provinsi::factory(),
            'code' => sprintf('K%08d', $seq),
            'name' => $type->value.' '.$this->faker->unique()->city().' #'.$seq,
            'type' => $type,
            'sum_population' => $this->faker->numberBetween(50_000, 5_000_000),
        ];
    }
}
