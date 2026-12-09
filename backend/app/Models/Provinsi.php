<?php

namespace App\Models;

use App\Enums\IslandGroup;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Provinsi extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'provinsi';

    protected $fillable = [
        'code',
        'name',
        'shorthand',
        'island_group',
        'sum_population',
    ];

    protected $hidden = [
        'active_flag',
    ];

    protected function casts(): array
    {
        return [
            'island_group' => IslandGroup::class,
            'sum_population' => 'integer',
        ];
    }

    public function kabupatenKotas(): HasMany
    {
        return $this->hasMany(KabupatenKota::class);
    }

    public function expeditionDeliveryFees(): HasMany
    {
        return $this->hasMany(ExpeditionDeliveryFee::class);
    }

    public function paymentPackets(): HasMany
    {
        return $this->hasMany(PaymentPacket::class);
    }
}
