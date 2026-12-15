<?php

namespace App\Models;

use App\Enums\PaymentType;
use App\Modules\CMO\Support\PacketDocumentCodeGenerator;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class Mitra extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'mitras';

    protected $fillable = [
        'company_owner_id',
        'payment_packet_id',
        'default_package_id',
        'payment_packet_invoice_id',
        'payment_packet_contract_id',
        'mitra_code',
        'payment_type',
        'is_reorder',
        'nik',
        'name',
        'jenis_kelamin',
        'email',
        'phone_number',
        'wa_number',
        'send_address',
        'provinsi_id',
        'kabupaten_kota_id',
        'kecamatan_id',
        'kelurahan_id',
        'latitude_longitude',
        'paid_at',
        'contract_signed_at',
    ];

    protected $attributes = [
        'is_reorder' => false,
    ];

    protected $hidden = [
        'active_flag',
    ];

    protected static function booted(): void
    {
        static::creating(function (Mitra $mitra): void {
            if ($mitra->mitra_code !== null && trim((string) $mitra->mitra_code) !== '') {
                return;
            }

            $packet = $mitra->relationLoaded('paymentPacket') && $mitra->paymentPacket !== null
                ? $mitra->paymentPacket
                : PaymentPacket::query()
                    ->withTrashed()
                    ->with(['provinsi', 'kabupatenKota'])
                    ->find($mitra->payment_packet_id);

            $generator = app(PacketDocumentCodeGenerator::class);
            $mitra->mitra_code = $packet !== null
                ? $generator->generateMitraCode($packet)
                : $generator->formatCode(PacketDocumentCodeGenerator::PREFIX_MITRA, null, null);
        });
    }

    protected function casts(): array
    {
        return [
            'company_owner_id' => 'integer',
            'payment_packet_id' => 'integer',
            'default_package_id' => 'integer',
            'payment_packet_invoice_id' => 'integer',
            'payment_packet_contract_id' => 'integer',
            'payment_type' => PaymentType::class,
            'is_reorder' => 'boolean',
            'provinsi_id' => 'integer',
            'kabupaten_kota_id' => 'integer',
            'kecamatan_id' => 'integer',
            'kelurahan_id' => 'integer',
            'paid_at' => 'datetime',
            'contract_signed_at' => 'datetime',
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

    public function paymentPacketInvoice(): BelongsTo
    {
        return $this->belongsTo(PaymentPacketInvoice::class, 'payment_packet_invoice_id');
    }

    public function paymentPacketContract(): BelongsTo
    {
        return $this->belongsTo(PaymentPacketContract::class, 'payment_packet_contract_id');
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
}
