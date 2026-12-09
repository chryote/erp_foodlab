<?php

namespace Database\Factories;

use App\Models\Competitor;
use App\Models\CompetitorPlace;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<CompetitorPlace>
 */
class CompetitorPlaceFactory extends Factory
{
    protected $model = CompetitorPlace::class;

    private static int $sequence = 1;

    public function definition(): array
    {
        $seq = self::$sequence++;

        return [
            'competitor_id' => Competitor::factory(),
            'google_place_id' => 'place-'.$seq.'-'.$this->faker->unique()->lexify('??????'),
            'name' => 'Outlet Kompetitor #'.$seq,
            'address' => $this->faker->address(),
            'latitude' => -6.917464,
            'longitude' => 107.619123,
            'rating' => 4.5,
            'user_ratings_total' => 42,
            'business_status' => 'OPERATIONAL',
            'price_level' => null,
            'open_now' => true,
            'weekday_hours' => ['Senin: 08.00–22.00'],
            'plus_code' => null,
            'types' => ['cafe'],
            'maps_url' => 'https://maps.google.com/?query_place_id=place-'.$seq,
            'provinsi_name' => 'Jawa Barat',
            'kabupaten_name' => 'Kota Bandung',
            'kecamatan_name' => 'Coblong',
            'kelurahan_name' => 'Dago',
        ];
    }
}
