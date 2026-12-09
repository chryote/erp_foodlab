<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Competitor extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'competitors';

    protected $fillable = [
        'name',
    ];

    protected $hidden = [
        'active_flag',
    ];

    public function places(): HasMany
    {
        return $this->hasMany(CompetitorPlace::class, 'competitor_id');
    }
}
