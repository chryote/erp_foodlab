<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class CompetitorPlace extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'competitor_places';

    protected $fillable = [
        'competitor_id',
        'google_place_id',
        'name',
        'address',
        'latitude',
        'longitude',
        'rating',
        'user_ratings_total',
        'business_status',
        'price_level',
        'open_now',
        'weekday_hours',
        'plus_code',
        'types',
        'maps_url',
        'provinsi_name',
        'kabupaten_name',
        'kecamatan_name',
        'kelurahan_name',
    ];

    protected $hidden = [
        'active_flag',
    ];

    protected function casts(): array
    {
        return [
            'competitor_id' => 'integer',
            'latitude' => 'float',
            'longitude' => 'float',
            'rating' => 'float',
            'user_ratings_total' => 'integer',
            'open_now' => 'boolean',
            'weekday_hours' => 'array',
            'types' => 'array',
        ];
    }

    public function competitor(): BelongsTo
    {
        return $this->belongsTo(Competitor::class, 'competitor_id');
    }
}
