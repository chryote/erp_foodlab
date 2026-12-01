<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class PaymentPacketItem extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'payment_packet_items';

    protected $fillable = [
        'payment_packet_id',
        'item_id',
        'is_addition',
        'quantity',
        'price',
        'total',
    ];

    protected $hidden = [
        'active_flag',
    ];

    protected function casts(): array
    {
        return [
            'payment_packet_id' => 'integer',
            'item_id' => 'integer',
            'is_addition' => 'boolean',
            'quantity' => 'integer',
            'price' => 'float',
            'total' => 'float',
        ];
    }

    public function paymentPacket(): BelongsTo
    {
        return $this->belongsTo(PaymentPacket::class, 'payment_packet_id');
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(Item::class, 'item_id');
    }
}
