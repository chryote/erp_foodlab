<?php

namespace Database\Factories;

use App\Enums\HolidaySource;
use App\Models\Holiday;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Holiday>
 */
class HolidayFactory extends Factory
{
    protected $model = Holiday::class;

    private static int $sequence = 0;

    public function definition(): array
    {
        $seq = self::$sequence++;
        $date = CarbonImmutable::create(2026, 1, 1)->addDays($seq);

        return [
            'holiday_date' => $date->format('Y-m-d'),
            'name' => 'Hari Libur Nasional #'.($seq + 1),
            'year' => $date->year,
            'month' => $date->month,
            'source' => HolidaySource::MANUAL,
            'external_uid' => null,
            'notes' => null,
        ];
    }
}
