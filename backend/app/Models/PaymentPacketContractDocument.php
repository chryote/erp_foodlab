<?php

namespace App\Models;

use App\Enums\ContractDocumentType;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class PaymentPacketContractDocument extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'payment_packet_contract_documents';

    protected $fillable = [
        'payment_packet_contract_id',
        'document_type',
        'file_url',
    ];

    protected $hidden = [
        'active_flag',
    ];

    protected function casts(): array
    {
        return [
            'payment_packet_contract_id' => 'integer',
            'document_type' => ContractDocumentType::class,
        ];
    }

    public function contract(): BelongsTo
    {
        return $this->belongsTo(PaymentPacketContract::class, 'payment_packet_contract_id');
    }
}
