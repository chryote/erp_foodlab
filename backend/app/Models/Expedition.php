<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Expedition extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'expeditions';

    protected $fillable = [
        'company_owner_id',
        'name',
        /** @deprecated Use ExpeditionDeliveryFee (expedition_delivery_fees) per province/kabupaten & weight range. */
        'delivery_fee',
    ];

    protected $hidden = [
        'active_flag',
    ];

    protected function casts(): array
    {
        return [
            'company_owner_id' => 'integer',
            'delivery_fee' => 'float',
        ];
    }

    public function companyOwner(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'company_owner_id');
    }

    public function paymentPackets(): HasMany
    {
        return $this->hasMany(PaymentPacket::class, 'expedition_id');
    }

    public function deliveryFees(): HasMany
    {
        return $this->hasMany(ExpeditionDeliveryFee::class, 'expedition_id');
    }
}
