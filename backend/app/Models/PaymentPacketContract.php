<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class PaymentPacketContract extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'payment_packet_contracts';

    protected $fillable = [
        'payment_packet_id',
        'payment_packet_contract_document_id',
        'is_signed',
        'signed_at',
    ];

    protected $hidden = [
        'active_flag',
    ];

    protected function casts(): array
    {
        return [
            'payment_packet_id' => 'integer',
            'payment_packet_contract_document_id' => 'integer',
            'is_signed' => 'boolean',
            'signed_at' => 'datetime',
        ];
    }

    public function paymentPacket(): BelongsTo
    {
        return $this->belongsTo(PaymentPacket::class, 'payment_packet_id');
    }

    public function primaryDocument(): BelongsTo
    {
        return $this->belongsTo(PaymentPacketContractDocument::class, 'payment_packet_contract_document_id');
    }

    public function documents(): HasMany
    {
        return $this->hasMany(PaymentPacketContractDocument::class, 'payment_packet_contract_id');
    }
}
