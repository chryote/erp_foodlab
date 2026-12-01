<?php

namespace App\Models;

use App\Enums\PaymentInvoiceStatus;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class PaymentPacketInvoice extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'payment_packet_invoices';

    protected $fillable = [
        'order_id',
        'company_owner_id',
        'payment_packet_id',
        'default_package_id',
        'default_package_name',
        'default_package_price',
        'additional_items_total',
        'expedition_delivery_fee',
        'payment_status',
        'gross_amount',
        'bank',
        'va_number',
        'expires_at',
        'paid_at',
    ];

    protected $hidden = [
        'active_flag',
    ];

    protected function casts(): array
    {
        return [
            'company_owner_id' => 'integer',
            'payment_packet_id' => 'integer',
            'default_package_id' => 'integer',
            'default_package_price' => 'float',
            'additional_items_total' => 'float',
            'expedition_delivery_fee' => 'float',
            'payment_status' => PaymentInvoiceStatus::class,
            'gross_amount' => 'float',
            'expires_at' => 'datetime',
            'paid_at' => 'datetime',
        ];
    }

    public function companyOwner(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'company_owner_id');
    }

    public function paymentPacket(): BelongsTo
    {
        return $this->belongsTo(PaymentPacket::class, 'payment_packet_id');
    }

    public function defaultPackage(): BelongsTo
    {
        return $this->belongsTo(DefaultPackage::class, 'default_package_id');
    }
}
