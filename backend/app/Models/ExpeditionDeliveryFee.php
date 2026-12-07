<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class ExpeditionDeliveryFee extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'expedition_delivery_fees';

    protected $fillable = [
        'expedition_id',
        'provinsi_id',
        'kabupaten_kota_id',
        'min_weight',
        'max_weight',
        'delivery_fee',
        'estimasi',
    ];

    protected $hidden = [
        'active_flag',
    ];

    protected function casts(): array
    {
        return [
            'expedition_id' => 'integer',
            'provinsi_id' => 'integer',
            'kabupaten_kota_id' => 'integer',
            'min_weight' => 'float',
            'max_weight' => 'float',
            'delivery_fee' => 'float',
        ];
    }

    public function expedition(): BelongsTo
    {
        return $this->belongsTo(Expedition::class, 'expedition_id');
    }

    public function provinsi(): BelongsTo
    {
        return $this->belongsTo(Provinsi::class, 'provinsi_id');
    }

    public function kabupatenKota(): BelongsTo
    {
        return $this->belongsTo(KabupatenKota::class, 'kabupaten_kota_id');
    }
}
