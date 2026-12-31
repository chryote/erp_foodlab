<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Brand extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'brands';

    protected $fillable = [
        'name',
    ];

    protected $hidden = [
        'active_flag',
    ];

    public function outlets(): HasMany
    {
        return $this->hasMany(Outlet::class, 'brand_id');
    }
}
