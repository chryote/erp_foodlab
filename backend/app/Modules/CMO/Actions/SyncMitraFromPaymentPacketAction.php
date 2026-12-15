<?php

namespace App\Modules\CMO\Actions;

use App\Enums\PaymentInvoiceStatus;
use App\Enums\PaymentType;
use App\Models\Mitra;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketContract;
use App\Models\PaymentPacketInvoice;
use App\Modules\CMO\Services\CmoService;
use App\Modules\CMO\Services\MitraService;
use App\Modules\CMO\Support\PacketDocumentCodeGenerator;
use App\Support\CompanyOwnerScope;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class SyncMitraFromPaymentPacketAction
{
    /**
     * @var list<string>
     */
    public const QUALIFIED_PAYMENT_TYPES = [
        PaymentType::Pelunasan->value,
        PaymentType::LangsungLunas->value,
    ];

    public function execute(PaymentPacket|int $paymentPacket, bool $createIfMissing = true): ?Mitra
    {
        return DB::transaction(
            fn (): ?Mitra => $this->syncInsideTransaction($paymentPacket, $createIfMissing)
        );
    }

    public function syncInsideTransaction(PaymentPacket|int $paymentPacket, bool $createIfMissing = true): ?Mitra
    {
        $packetId = $paymentPacket instanceof PaymentPacket
            ? (int) $paymentPacket->getKey()
            : (int) $paymentPacket;

        if ($packetId <= 0) {
            return null;
        }

        $packet = PaymentPacket::query()
            ->withTrashed()
            ->with(['provinsi', 'kabupatenKota'])
            ->lockForUpdate()
            ->find($packetId);

        if ($packet === null) {
            return null;
        }

        $existing = Mitra::query()
            ->where('payment_packet_id', $packet->getKey())
            ->whereNull('deleted_at')
            ->lockForUpdate()
            ->first();

        $paymentTypeValue = $packet->payment_type instanceof PaymentType
            ? $packet->payment_type->value
            : (string) $packet->payment_type;

        $isQualifiedType = $packet->deleted_at === null
            && ! (bool) $packet->is_reorder
            && in_array($paymentTypeValue, self::QUALIFIED_PAYMENT_TYPES, true);

        $paidInvoice = null;
        $signedContract = null;

        if ($isQualifiedType) {
            $paidInvoice = PaymentPacketInvoice::query()
                ->where('payment_packet_id', $packet->getKey())
                ->where('payment_status', PaymentInvoiceStatus::Paid->value)
                ->whereNull('deleted_at')
                ->sharedLock()
                ->latest('id')
                ->first();

            $signedContract = PaymentPacketContract::query()
                ->where('payment_packet_id', $packet->getKey())
                ->where('is_signed', true)
                ->whereNull('deleted_at')
                ->sharedLock()
                ->latest('id')
                ->first();
        }

        $isQualified = $isQualifiedType && $paidInvoice !== null && $signedContract !== null;
        $ownerId = (int) $packet->company_owner_id;

        if (! $isQualified) {
            if ($existing !== null) {
                $existing->delete();
                $this->forgetCaches($ownerId);
            }

            return null;
        }

        if ($existing === null && ! $createIfMissing) {
            return null;
        }

        $attributes = [
            'company_owner_id' => $ownerId,
            'payment_packet_id' => (int) $packet->getKey(),
            'default_package_id' => (int) $packet->default_package_id,
            'payment_packet_invoice_id' => (int) $paidInvoice->getKey(),
            'payment_packet_contract_id' => (int) $signedContract->getKey(),
            'payment_type' => $paymentTypeValue,
            'is_reorder' => (bool) $packet->is_reorder,
            'nik' => $packet->nik,
            'name' => $packet->name,
            'jenis_kelamin' => $packet->jenis_kelamin,
            'email' => $packet->email,
            'phone_number' => $packet->phone_number,
            'wa_number' => $packet->wa_number,
            'send_address' => $packet->send_address,
            'provinsi_id' => (int) $packet->provinsi_id,
            'kabupaten_kota_id' => (int) $packet->kabupaten_kota_id,
            'kecamatan_id' => (int) $packet->kecamatan_id,
            'kelurahan_id' => (int) $packet->kelurahan_id,
            'latitude_longitude' => $packet->latitude_longitude,
            'paid_at' => $paidInvoice->paid_at ?? $paidInvoice->updated_at ?? now(),
            'contract_signed_at' => $signedContract->signed_at ?? $signedContract->updated_at ?? now(),
        ];

        if ($existing !== null) {
            if ($existing->mitra_code === null || trim((string) $existing->mitra_code) === '') {
                $attributes['mitra_code'] = app(PacketDocumentCodeGenerator::class)->generateMitraCode($packet);
            }
            $existing->update($attributes);
            $this->forgetCaches($ownerId);

            return $existing;
        }

        $attributes['mitra_code'] = app(PacketDocumentCodeGenerator::class)->generateMitraCode($packet);
        $created = Mitra::query()->create($attributes);
        $this->forgetCaches($ownerId);

        return $created;
    }

    private function forgetCaches(int $ownerId): void
    {
        CompanyOwnerScope::forgetListCache(MitraService::CACHE_KEY_LIST, $ownerId);
        Cache::forget(CmoService::CACHE_KEY);
    }
}
