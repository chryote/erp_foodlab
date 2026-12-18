<?php

namespace App\Models;

use App\Enums\PaymentType;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class PaymentPacket extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'payment_packets';

    protected $fillable = [
        'company_owner_id',
        'default_package_id',
        'expedition_id',
        'payment_type',
        'is_reorder',
        'nik',
        'name',
        'jenis_kelamin',
        'email',
        'phone_number',
        'wa_number',
        'send_address',
        'outlet_address',
        'provinsi_id',
        'kabupaten_kota_id',
        'kecamatan_id',
        'kelurahan_id',
        'latitude_longitude',
    ];

    protected $attributes = [
        'is_reorder' => false,
    ];

    protected $hidden = [
        'active_flag',
    ];

    protected function casts(): array
    {
        return [
            'company_owner_id' => 'integer',
            'default_package_id' => 'integer',
            'expedition_id' => 'integer',
            'payment_type' => PaymentType::class,
            'is_reorder' => 'boolean',
            'provinsi_id' => 'integer',
            'kabupaten_kota_id' => 'integer',
            'kecamatan_id' => 'integer',
            'kelurahan_id' => 'integer',
        ];
    }

    public function companyOwner(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'company_owner_id');
    }

    public function defaultPackage(): BelongsTo
    {
        return $this->belongsTo(DefaultPackage::class, 'default_package_id');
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

    public function kecamatan(): BelongsTo
    {
        return $this->belongsTo(Kecamatan::class, 'kecamatan_id');
    }

    public function kelurahan(): BelongsTo
    {
        return $this->belongsTo(Kelurahan::class, 'kelurahan_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(PaymentPacketItem::class, 'payment_packet_id');
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(PaymentPacketInvoice::class, 'payment_packet_id')
            ->orderByDesc('id');
    }

    public function contract(): HasOne
    {
        return $this->hasOne(PaymentPacketContract::class, 'payment_packet_id');
    }

    public function mitra(): HasOne
    {
        return $this->hasOne(Mitra::class, 'payment_packet_id');
    }
}
