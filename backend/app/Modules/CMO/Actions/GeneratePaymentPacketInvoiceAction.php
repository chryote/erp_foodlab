<?php

namespace App\Modules\CMO\Actions;

use App\Enums\PaymentInvoiceStatus;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketInvoice;
use App\Models\PaymentPacketItem;
use App\Modules\CMO\Services\CmoService;
use App\Modules\CMO\Services\PaymentPacketInvoiceService;
use App\Modules\CMO\Services\PaymentPacketService;
use App\Support\CompanyOwnerScope;
use App\Support\InputNormalizer;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class GeneratePaymentPacketInvoiceAction
{
    /**
     * @param  array<string, mixed>  $attributes
     */
    public function execute(PaymentPacket $paymentPacket, array $attributes = []): PaymentPacketInvoice
    {
        /** @var PaymentPacketInvoice $invoice */
        $invoice = DB::transaction(function () use ($paymentPacket, $attributes): PaymentPacketInvoice {
            $lockedPacket = PaymentPacket::query()
                ->with([
                    'defaultPackage.packet',
                    'defaultPackage.company',
                    'defaultPackage.packetVendor',
                    'expedition',
                ])
                ->whereNull('deleted_at')
                ->lockForUpdate()
                ->findOrFail($paymentPacket->getKey());

            $defaultPackage = $lockedPacket->defaultPackage;
            if ($defaultPackage === null) {
                throw ValidationException::withMessages([
                    'default_package_id' => ['Paket default tidak ditemukan atau sudah dihapus.'],
                ]);
            }

            $ownerId = (int) $lockedPacket->company_owner_id;
            $packagePrice = round((float) ($defaultPackage->price ?? 0), 2);
            $additionalItemsTotal = round((float) PaymentPacketItem::query()
                ->where('payment_packet_id', $lockedPacket->getKey())
                ->where('is_addition', true)
                ->whereNull('deleted_at')
                ->sum('total'), 2);
            $deliveryFee = round((float) ($lockedPacket->expedition?->delivery_fee ?? 0), 2);

            $grossAmount = extension_loaded('bcmath')
                ? (float) bcadd(
                    bcadd(number_format($packagePrice, 2, '.', ''), number_format($additionalItemsTotal, 2, '.', ''), 2),
                    number_format($deliveryFee, 2, '.', ''),
                    2
                )
                : round($packagePrice + $additionalItemsTotal + $deliveryFee, 2);

            $packageName = InputNormalizer::text(
                (string) ($defaultPackage->packet?->name ?: $defaultPackage->brand_name)
            ) ?? $defaultPackage->brand_name;

            $existingPending = PaymentPacketInvoice::query()
                ->where('payment_packet_id', $lockedPacket->getKey())
                ->where('payment_status', PaymentInvoiceStatus::Pending->value)
                ->whereNull('deleted_at')
                ->lockForUpdate()
                ->latest('id')
                ->first();

            $bank = array_key_exists('bank', $attributes)
                ? InputNormalizer::nullableText($attributes['bank'] !== null ? (string) $attributes['bank'] : null)
                : null;
            $vaNumber = array_key_exists('va_number', $attributes)
                ? InputNormalizer::nullableText($attributes['va_number'] !== null ? (string) $attributes['va_number'] : null)
                : null;

            if ($existingPending !== null) {
                $existingPending->update([
                    'default_package_id' => (int) $defaultPackage->getKey(),
                    'default_package_name' => $packageName,
                    'default_package_price' => $packagePrice,
                    'additional_items_total' => $additionalItemsTotal,
                    'expedition_delivery_fee' => $deliveryFee,
                    'gross_amount' => $grossAmount,
                    ...(array_key_exists('bank', $attributes) ? ['bank' => $bank] : []),
                    ...(array_key_exists('va_number', $attributes) ? ['va_number' => $vaNumber] : []),
                ]);

                return $existingPending;
            }

            $orderId = sprintf(
                'INV-CMO-%d-%s',
                $lockedPacket->getKey(),
                strtoupper(Str::random(6))
            );

            return PaymentPacketInvoice::query()->create([
                'order_id' => $orderId,
                'company_owner_id' => $ownerId,
                'payment_packet_id' => (int) $lockedPacket->getKey(),
                'default_package_id' => (int) $defaultPackage->getKey(),
                'default_package_name' => $packageName,
                'default_package_price' => $packagePrice,
                'additional_items_total' => $additionalItemsTotal,
                'expedition_delivery_fee' => $deliveryFee,
                'payment_status' => PaymentInvoiceStatus::Pending->value,
                'gross_amount' => $grossAmount,
                'bank' => $bank,
                'va_number' => $vaNumber,
                'expires_at' => now()->addDay(),
                'paid_at' => null,
            ]);
        });

        $ownerId = (int) $invoice->company_owner_id;
        CompanyOwnerScope::forgetListCache(PaymentPacketInvoiceService::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(PaymentPacketService::CACHE_KEY_LIST, $ownerId);
        Cache::forget(CmoService::CACHE_KEY);

        return $invoice->refresh()->load([
            'companyOwner',
            'paymentPacket',
            'defaultPackage.packet',
            'defaultPackage.company',
            'defaultPackage.packetVendor',
        ]);
    }
}
