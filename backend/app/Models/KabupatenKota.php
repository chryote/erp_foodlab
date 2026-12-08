<?php

namespace App\Models;

use App\Enums\KabupatenKotaType;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class KabupatenKota extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'kabupaten_kotas';

    protected $fillable = [
        'provinsi_id',
        'code',
        'name',
        'shorthand',
        'type',
        'sum_population',
    ];

    protected $hidden = [
        'active_flag',
    ];

    protected function casts(): array
    {
        return [
            'provinsi_id' => 'integer',
            'type' => KabupatenKotaType::class,
            'sum_population' => 'integer',
        ];
    }

    public function provinsi(): BelongsTo
    {
        return $this->belongsTo(Provinsi::class);
    }

    public function kecamatans(): HasMany
    {
        return $this->hasMany(Kecamatan::class);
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
