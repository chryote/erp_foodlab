<?php

namespace Database\Factories;

use App\Models\Brand;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Brand>
 */
class BrandFactory extends Factory
{
    protected $model = Brand::class;

    private static int $sequence = 1;

    public function definition(): array
    {
        return [
            'name' => 'Brand '.(self::$sequence++).' '.$this->faker->unique()->word(),
        ];
    }
}
