<?php

namespace App\Models;

use App\Enums\HolidaySource;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Holiday extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'holidays';

    protected $fillable = [
        'holiday_date',
        'name',
        'year',
        'month',
        'source',
        'external_uid',
        'notes',
    ];

    protected $hidden = [
        'active_flag',
    ];

    protected function casts(): array
    {
        return [
            'holiday_date' => 'date:Y-m-d',
            'year' => 'integer',
            'month' => 'integer',
            'source' => HolidaySource::class,
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (Holiday $holiday): void {
            if ($holiday->holiday_date !== null) {
                $date = $holiday->holiday_date instanceof \DateTimeInterface
                    ? CarbonImmutable::instance($holiday->holiday_date)
                    : CarbonImmutable::parse((string) $holiday->holiday_date);

                $holiday->year = $date->year;
                $holiday->month = $date->month;
            }

            if ($holiday->source === null) {
                $holiday->source = HolidaySource::MANUAL;
            }
        });
    }
}
