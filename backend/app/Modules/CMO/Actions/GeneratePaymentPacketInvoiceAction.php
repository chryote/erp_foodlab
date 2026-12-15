<?php

namespace App\Modules\CMO\Actions;

use App\Enums\PaymentInvoiceStatus;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketInvoice;
use App\Models\PaymentPacketItem;
use App\Modules\CMO\Services\CmoService;
use App\Modules\CMO\Services\ExpeditionDeliveryFeeService;
use App\Modules\CMO\Services\MidtransService;
use App\Modules\CMO\Services\PaymentPacketInvoiceService;
use App\Modules\CMO\Services\PaymentPacketService;
use App\Modules\CMO\Support\PacketDocumentCodeGenerator;
use App\Modules\CMO\Support\PaymentPacketEmailNotifier;
use App\Support\CompanyOwnerScope;
use App\Support\InputNormalizer;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class GeneratePaymentPacketInvoiceAction
{
    public function __construct(
        protected MidtransService $midtransClient,
        protected ExpeditionDeliveryFeeService $deliveryFeeService,
        protected PacketDocumentCodeGenerator $codeGenerator,
    ) {}

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function execute(PaymentPacket $paymentPacket, array $attributes = []): PaymentPacketInvoice
    {
        $snapshotPacket = PaymentPacket::query()
            ->with([
                'defaultPackage.packet',
                'defaultPackage.company',
                'defaultPackage.packetVendor',
                'expedition',
                'provinsi',
                'kabupatenKota',
            ])
            ->whereNull('deleted_at')
            ->findOrFail($paymentPacket->getKey());

        $defaultPackage = $snapshotPacket->defaultPackage;
        if ($defaultPackage === null) {
            throw ValidationException::withMessages([
                'default_package_id' => ['Paket default tidak ditemukan atau sudah dihapus.'],
            ]);
        }

        $existingPaid = $this->findLatestPaidInvoice((int) $snapshotPacket->getKey());
        if ($existingPaid !== null) {
            return $this->loadInvoiceRelations($existingPaid, includeContract: true);
        }

        [
            'package_price' => $packagePrice,
            'additional_items_total' => $additionalItemsTotal,
            'delivery_fee' => $deliveryFee,
            'gross_amount' => $grossAmount,
        ] = $this->resolveInvoiceAmounts($snapshotPacket, $defaultPackage);

        $existingPending = PaymentPacketInvoice::query()
            ->where('payment_packet_id', $snapshotPacket->getKey())
            ->where('payment_status', PaymentInvoiceStatus::Pending->value)
            ->whereNull('deleted_at')
            ->latest('id')
            ->first();

        $hasExplicitBank = array_key_exists('bank', $attributes)
            && InputNormalizer::nullableText($attributes['bank'] !== null ? (string) $attributes['bank'] : null) !== null;
        $requestedBank = $hasExplicitBank
            ? InputNormalizer::nullableText((string) $attributes['bank'])
            : null;

        $hasExplicitVa = array_key_exists('va_number', $attributes)
            && InputNormalizer::nullableText($attributes['va_number'] !== null ? (string) $attributes['va_number'] : null) !== null;
        $explicitVa = $hasExplicitVa
            ? InputNormalizer::nullableText((string) $attributes['va_number'])
            : null;

        $useMidtrans = ! array_key_exists('use_midtrans', $attributes)
            || filter_var($attributes['use_midtrans'], FILTER_VALIDATE_BOOLEAN);
        $forceRegenerate = array_key_exists('force_regenerate', $attributes)
            && filter_var($attributes['force_regenerate'], FILTER_VALIDATE_BOOLEAN);

        $needsNewOrderId = $existingPending === null || $forceRegenerate;
        if ($existingPending !== null && ! $needsNewOrderId && $existingPending->va_number !== null) {
            $amountChanged = abs((float) $existingPending->gross_amount - $grossAmount) > 0.009;
            $bankChanged = $requestedBank !== null
                && strtoupper($requestedBank) !== strtoupper((string) ($existingPending->bank ?? ''));
            $isExpired = $existingPending->expires_at !== null && $existingPending->expires_at->isPast();
            if ($amountChanged || $bankChanged || $isExpired) {
                $needsNewOrderId = true;
            }
        }

        $targetOrderId = $needsNewOrderId
            ? $this->buildOrderId($snapshotPacket)
            : $existingPending->order_id;

        $chargeResult = null;
        $shouldCharge = $useMidtrans
            && ! $hasExplicitVa
            && $grossAmount >= 1
            && $this->midtransClient->shouldChargeAutomatically()
            && ($existingPending === null || $needsNewOrderId || $existingPending->va_number === null);

        if ($shouldCharge) {
            $chargeResult = $this->midtransClient->chargeBankTransfer(
                $targetOrderId,
                $grossAmount,
                $requestedBank ?? $existingPending?->bank,
                [
                    'name' => $snapshotPacket->name,
                    'email' => $snapshotPacket->email,
                    'phone' => $snapshotPacket->phone_number,
                ]
            );
        }

        [
            'invoice' => $invoice,
            'mutated' => $mutated,
            'should_notify' => $shouldNotify,
        ] = DB::transaction(function () use (
            $paymentPacket,
            $attributes,
            $requestedBank,
            $explicitVa,
            $needsNewOrderId,
            $targetOrderId,
            $chargeResult
        ): array {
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

            $existingPaid = $this->findLatestPaidInvoice((int) $lockedPacket->getKey(), lockForUpdate: true);
            if ($existingPaid !== null) {
                return [
                    'invoice' => $existingPaid,
                    'mutated' => false,
                    'should_notify' => false,
                ];
            }

            $ownerId = (int) $lockedPacket->company_owner_id;
            [
                'package_price' => $packagePrice,
                'additional_items_total' => $additionalItemsTotal,
                'delivery_fee' => $deliveryFee,
                'gross_amount' => $grossAmount,
            ] = $this->resolveInvoiceAmounts($lockedPacket, $defaultPackage);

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

            $defaultBank = strtoupper($this->midtransClient->normalizeBank(null));
            $resolvedBank = $chargeResult['bank'] ?? $requestedBank ?? $existingPending?->bank ?? $defaultBank;
            $resolvedVa = $chargeResult['va_number'] ?? $explicitVa;
            $expiryMinutes = max(1, (int) config('midtrans.expiry_minutes', 10));
            $resolvedExpiresAt = $chargeResult['expires_at'] ?? now()->addMinutes($expiryMinutes);

            if ($existingPending !== null) {
                $updateData = [
                    'default_package_id' => (int) $defaultPackage->getKey(),
                    'default_package_name' => $packageName,
                    'default_package_price' => $packagePrice,
                    'additional_items_total' => $additionalItemsTotal,
                    'expedition_delivery_fee' => $deliveryFee,
                    'gross_amount' => $grossAmount,
                ];

                if ($needsNewOrderId && $chargeResult !== null) {
                    $updateData['order_id'] = $targetOrderId;
                    $updateData['expires_at'] = $resolvedExpiresAt;
                }

                if ($chargeResult !== null) {
                    $updateData['bank'] = $resolvedBank;
                    $updateData['va_number'] = $resolvedVa;
                    $updateData['expires_at'] = $resolvedExpiresAt;
                } else {
                    if (array_key_exists('bank', $attributes)) {
                        $updateData['bank'] = $requestedBank;
                    }
                    if (array_key_exists('va_number', $attributes)) {
                        $updateData['va_number'] = $explicitVa;
                    }
                }

                $existingPending->update($updateData);

                return [
                    'invoice' => $existingPending,
                    'mutated' => true,
                    'should_notify' => $needsNewOrderId,
                ];
            }

            $created = PaymentPacketInvoice::query()->create([
                'order_id' => $targetOrderId,
                'company_owner_id' => $ownerId,
                'payment_packet_id' => (int) $lockedPacket->getKey(),
                'default_package_id' => (int) $defaultPackage->getKey(),
                'default_package_name' => $packageName,
                'default_package_price' => $packagePrice,
                'additional_items_total' => $additionalItemsTotal,
                'expedition_delivery_fee' => $deliveryFee,
                'payment_status' => PaymentInvoiceStatus::Pending->value,
                'gross_amount' => $grossAmount,
                'bank' => $resolvedBank,
                'va_number' => $resolvedVa,
                'expires_at' => $resolvedExpiresAt,
                'paid_at' => null,
            ]);

            return [
                'invoice' => $created,
                'mutated' => true,
                'should_notify' => true,
            ];
        });

        if (! $mutated) {
            return $this->loadInvoiceRelations($invoice, includeContract: true);
        }

        $ownerId = (int) $invoice->company_owner_id;
        CompanyOwnerScope::forgetListCache(PaymentPacketInvoiceService::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(PaymentPacketService::CACHE_KEY_LIST, $ownerId);
        Cache::forget(CmoService::CACHE_KEY);

        $loadedInvoice = $this->loadInvoiceRelations($invoice->refresh());

        if ($shouldNotify) {
            app(PaymentPacketEmailNotifier::class)->sendInvoiceDetail($loadedInvoice);
        }

        return $loadedInvoice;
    }

    private function findLatestPaidInvoice(int $paymentPacketId, bool $lockForUpdate = false): ?PaymentPacketInvoice
    {
        $query = PaymentPacketInvoice::query()
            ->where('payment_packet_id', $paymentPacketId)
            ->where('payment_status', PaymentInvoiceStatus::Paid->value)
            ->whereNull('deleted_at')
            ->latest('id');

        if ($lockForUpdate) {
            $query->lockForUpdate();
        }

        return $query->first();
    }

    private function loadInvoiceRelations(PaymentPacketInvoice $invoice, bool $includeContract = false): PaymentPacketInvoice
    {
        $relations = [
            'companyOwner',
            'paymentPacket.expedition',
            'defaultPackage.packet',
            'defaultPackage.company',
            'defaultPackage.packetVendor',
        ];

        if ($includeContract) {
            $relations[] = 'paymentPacket.contract.primaryDocument';
        }

        return $invoice->load($relations);
    }

    private function computeGrossAmount(float $packagePrice, float $additionalItemsTotal, float $deliveryFee): float
    {
        if (extension_loaded('bcmath')) {
            return (float) bcadd(
                bcadd(number_format($packagePrice, 2, '.', ''), number_format($additionalItemsTotal, 2, '.', ''), 2),
                number_format($deliveryFee, 2, '.', ''),
                2
            );
        }

        return round($packagePrice + $additionalItemsTotal + $deliveryFee, 2);
    }

    /**
     * @return array{package_price: float, additional_items_total: float, delivery_fee: float, gross_amount: float}
     */
    private function resolveInvoiceAmounts(PaymentPacket $packet, \App\Models\DefaultPackage $defaultPackage): array
    {
        $isReorder = (bool) $packet->is_reorder;
        $packagePrice = $isReorder ? 0.0 : round((float) ($defaultPackage->price ?? 0), 2);

        $itemsQuery = PaymentPacketItem::query()
            ->where('payment_packet_id', $packet->getKey())
            ->whereNull('deleted_at');

        if (! $isReorder) {
            $itemsQuery->where('is_addition', true);
        }

        $additionalItemsTotal = round((float) $itemsQuery->sum('total'), 2);
        $deliveryFee = $this->resolvePacketDeliveryFee($packet);
        $grossAmount = $this->computeGrossAmount($packagePrice, $additionalItemsTotal, $deliveryFee);

        return [
            'package_price' => $packagePrice,
            'additional_items_total' => $additionalItemsTotal,
            'delivery_fee' => $deliveryFee,
            'gross_amount' => $grossAmount,
        ];
    }

    private function resolvePacketDeliveryFee(PaymentPacket $packet): float
    {
        return $this->deliveryFeeService->resolveDeliveryFeeForPacket($packet)['delivery_fee'];
    }

    private function buildOrderId(PaymentPacket $packet): string
    {
        return $this->codeGenerator->generateInvoiceOrderId($packet);
    }
}
