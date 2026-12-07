<?php

namespace App\Models;

use App\Modules\CMO\Support\PacketDocumentCodeGenerator;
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
        'contract_code',
        'payment_packet_contract_document_id',
        'is_signed',
        'signed_at',
    ];

    protected $hidden = [
        'active_flag',
    ];

    protected static function booted(): void
    {
        static::creating(function (PaymentPacketContract $contract): void {
            if ($contract->contract_code !== null && trim((string) $contract->contract_code) !== '') {
                return;
            }

            $packet = $contract->relationLoaded('paymentPacket') && $contract->paymentPacket !== null
                ? $contract->paymentPacket
                : PaymentPacket::query()
                    ->withTrashed()
                    ->with(['provinsi', 'kabupatenKota'])
                    ->find($contract->payment_packet_id);

            $generator = app(PacketDocumentCodeGenerator::class);
            $contract->contract_code = $packet !== null
                ? $generator->generateContractCode($packet)
                : $generator->formatCode(PacketDocumentCodeGenerator::PREFIX_CONTRACT, null, null);
        });
    }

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

    public function signingToken(): string
    {
        return hash_hmac(
            'sha256',
            sprintf('contract:%d:packet:%d', (int) $this->id, (int) $this->payment_packet_id),
            (string) config('app.key')
        );
    }

    public function signingPath(): string
    {
        return sprintf('/contracts/%d/sign?token=%s', (int) $this->id, $this->signingToken());
    }

    public function isValidSigningToken(?string $token): bool
    {
        if ($token === null || trim($token) === '') {
            return false;
        }

        return hash_equals($this->signingToken(), trim($token));
    }
}
