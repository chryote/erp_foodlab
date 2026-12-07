<?php

namespace Database\Factories;

use App\Models\Expedition;
use App\Models\ExpeditionDeliveryFee;
use App\Models\Provinsi;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ExpeditionDeliveryFee>
 */
class ExpeditionDeliveryFeeFactory extends Factory
{
    protected $model = ExpeditionDeliveryFee::class;

    public function definition(): array
    {
        return [
            'expedition_id' => Expedition::factory(),
            'provinsi_id' => Provinsi::factory(),
            'kabupaten_kota_id' => null,
            'min_weight' => 0.00,
            'max_weight' => 10.00,
            'delivery_fee' => round($this->faker->randomFloat(2, 20000, 150000), 2),
            'estimasi' => '1-3',
        ];
    }
}
