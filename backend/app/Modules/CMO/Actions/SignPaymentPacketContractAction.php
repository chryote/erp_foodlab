<?php

namespace App\Modules\CMO\Actions;

use App\Enums\ContractDocumentType;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketContract;
use App\Models\PaymentPacketContractDocument;
use App\Modules\CMO\Services\CmoService;
use App\Modules\CMO\Services\MitraService;
use App\Modules\CMO\Services\PaymentPacketContractDocumentService;
use App\Modules\CMO\Services\PaymentPacketContractService;
use App\Modules\CMO\Services\PaymentPacketService;
use App\Support\CompanyOwnerScope;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SignPaymentPacketContractAction
{
    private const MAX_SIGNATURE_BYTES = 2097152; // 2 MB

    public function execute(PaymentPacketContract $contract, string $signatureDataUrl): PaymentPacketContract
    {
        $binary = $this->decodeSignaturePng($signatureDataUrl);

        $disk = (string) config('documents.disk', 'public');
        $visibility = (string) config('documents.visibility', 'public');
        $relativePath = sprintf('contracts/%d/signature-%s.png', (int) $contract->getKey(), Str::uuid()->toString());

        $stored = Storage::disk($disk)->put($relativePath, $binary, ['visibility' => $visibility]);
        if ($stored === false) {
            throw ValidationException::withMessages([
                'signature_data_url' => ['Gagal menyimpan gambar tanda tangan kontrak.'],
            ]);
        }

        $fileUrl = $disk === 'public'
            ? '/storage/'.ltrim($relativePath, '/')
            : Storage::disk($disk)->url($relativePath);

        try {
            $ownerId = DB::transaction(function () use ($contract, $fileUrl): ?int {
                $locked = PaymentPacketContract::query()
                    ->whereNull('deleted_at')
                    ->lockForUpdate()
                    ->findOrFail($contract->getKey());

                if ($locked->is_signed) {
                    throw ValidationException::withMessages([
                        'is_signed' => ['Kontrak ini sudah ditandatangani sebelumnya.'],
                    ]);
                }

                $packet = PaymentPacket::query()
                    ->whereNull('deleted_at')
                    ->sharedLock()
                    ->find($locked->payment_packet_id);

                if ($packet === null) {
                    throw ValidationException::withMessages([
                        'payment_packet_id' => ['Paket pembayaran untuk kontrak ini sudah tidak aktif.'],
                    ]);
                }

                $existingDoc = PaymentPacketContractDocument::query()
                    ->where('payment_packet_contract_id', $locked->getKey())
                    ->where('document_type', ContractDocumentType::SuratPerjanjian->value)
                    ->whereNull('deleted_at')
                    ->lockForUpdate()
                    ->first();

                if ($existingDoc !== null) {
                    $existingDoc->update(['file_url' => $fileUrl]);
                    $document = $existingDoc;
                } else {
                    $document = PaymentPacketContractDocument::query()->create([
                        'payment_packet_contract_id' => (int) $locked->getKey(),
                        'document_type' => ContractDocumentType::SuratPerjanjian->value,
                        'file_url' => $fileUrl,
                    ]);
                }

                $locked->update([
                    'payment_packet_contract_document_id' => $locked->payment_packet_contract_document_id ?? $document->getKey(),
                    'is_signed' => true,
                    'signed_at' => now(),
                ]);

                app(SyncMitraFromPaymentPacketAction::class)->syncInsideTransaction($packet, createIfMissing: true);

                return (int) $packet->company_owner_id;
            });
        } catch (\Throwable $exception) {
            Storage::disk($disk)->delete($relativePath);
            throw $exception;
        }

        CompanyOwnerScope::forgetListCache(PaymentPacketContractService::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(PaymentPacketContractDocumentService::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(PaymentPacketService::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(MitraService::CACHE_KEY_LIST, $ownerId);
        Cache::forget(CmoService::CACHE_KEY);

        return $contract->refresh()->load([
            'primaryDocument',
            'paymentPacket.companyOwner',
            'paymentPacket.defaultPackage.company',
            'paymentPacket.defaultPackage.packetVendor',
            'paymentPacket.defaultPackage.packet',
            'paymentPacket.expedition',
            'paymentPacket.provinsi',
            'paymentPacket.kabupatenKota',
            'paymentPacket.kecamatan',
            'paymentPacket.kelurahan',
            'paymentPacket.invoices',
        ]);
    }

    private function decodeSignaturePng(string $dataUrl): string
    {
        $trimmed = trim($dataUrl);
        if (! str_starts_with($trimmed, 'data:image/png;base64,')) {
            throw ValidationException::withMessages([
                'signature_data_url' => ['Format tanda tangan harus berupa gambar PNG yang valid.'],
            ]);
        }

        $base64 = substr($trimmed, strlen('data:image/png;base64,'));
        $binary = base64_decode($base64, true);
        if ($binary === false || strlen($binary) < 64) {
            throw ValidationException::withMessages([
                'signature_data_url' => ['Data tanda tangan kosong atau rusak. Silakan gambar tanda tangan terlebih dahulu.'],
            ]);
        }

        if (strlen($binary) > self::MAX_SIGNATURE_BYTES) {
            throw ValidationException::withMessages([
                'signature_data_url' => ['Ukuran file tanda tangan melebihi batas 2 MB.'],
            ]);
        }

        $imageInfo = @getimagesizefromstring($binary);
        if ($imageInfo === false || ($imageInfo['mime'] ?? '') !== 'image/png') {
            throw ValidationException::withMessages([
                'signature_data_url' => ['Tanda tangan harus berupa file PNG yang valid.'],
            ]);
        }

        return $binary;
    }
}
