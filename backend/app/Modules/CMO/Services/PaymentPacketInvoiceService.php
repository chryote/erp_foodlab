<?php

namespace App\Modules\CMO\Services;

use App\Enums\PaymentInvoiceStatus;
use App\Models\DefaultPackage;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketContract;
use App\Models\PaymentPacketInvoice;
use App\Models\PaymentPacketItem;
use App\Modules\CMO\Actions\SyncMitraFromPaymentPacketAction;
use App\Modules\CMO\Support\PacketDocumentCodeGenerator;
use App\Modules\CMO\Support\PaymentPacketEmailNotifier;
use App\Support\CompanyAccessGuard;
use App\Support\CompanyOwnerScope;
use App\Support\IndexQuery;
use App\Support\InputNormalizer;
use App\Support\WriteGuard;
use Carbon\Carbon;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class PaymentPacketInvoiceService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cmo:payment_packet_invoices:list';

    private const MAX_DECIMAL_18_2 = 9999999999999999.99;

    /**
     * @var array<int, string>
     */
    private const RELATIONS = [
        'companyOwner',
        'paymentPacket',
        'defaultPackage',
    ];

    /**
     * @return LengthAwarePaginator|Collection<int, PaymentPacketInvoice>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations($this->query($request), $request, self::RELATIONS);

        $ownerId = CompanyOwnerScope::applyListFilter($query->getEloquentBuilder(), $request);

        if (IndexQuery::isPaginated($request)) {
            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            /** @var Collection<int, PaymentPacketInvoice> $cached */
            $cached = Cache::remember(
                CompanyOwnerScope::listCacheKey(self::CACHE_KEY_LIST, $ownerId),
                60,
                fn () => $query->get()
            );

            return CompanyAccessGuard::filterCollection($cached, static fn (PaymentPacketInvoice $inv): int => (int) $inv->company_owner_id);
        }

        return $query->get();
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createPaymentPacketInvoice(array $attributes): PaymentPacketInvoice
    {
        $attributes = $this->normalizeAttributes($attributes);

        $companyOwnerId = CompanyOwnerScope::resolveId($attributes);
        if ($companyOwnerId === null) {
            throw ValidationException::withMessages([
                'company_owner_id' => ['Perusahaan pemilik wajib dipilih.'],
            ]);
        }
        CompanyAccessGuard::assertCanAccess($companyOwnerId);
        $attributes['company_owner_id'] = $companyOwnerId;

        $paymentPacketId = (int) ($attributes['payment_packet_id'] ?? 0);
        $defaultPackageId = (int) ($attributes['default_package_id'] ?? 0);

        $invoice = DB::transaction(function () use ($attributes, $companyOwnerId, $paymentPacketId, $defaultPackageId): PaymentPacketInvoice {
            ['paymentPacket' => $paymentPacket, 'defaultPackage' => $defaultPackage] = $this->assertActiveParentsAndHierarchy(
                $companyOwnerId,
                $paymentPacketId,
                $defaultPackageId
            );

            if (! array_key_exists('order_id', $attributes) || trim((string) $attributes['order_id']) === '') {
                $attributes['order_id'] = app(PacketDocumentCodeGenerator::class)->generateInvoiceOrderId($paymentPacket);
            }

            $this->assertOrderIdUnique($companyOwnerId, (string) $attributes['order_id']);

            if (! array_key_exists('default_package_name', $attributes) || $attributes['default_package_name'] === '') {
                $attributes['default_package_name'] = InputNormalizer::text((string) $defaultPackage->brand_name) ?? '';
            }

            if (! array_key_exists('default_package_price', $attributes)) {
                $attributes['default_package_price'] = (bool) $paymentPacket->is_reorder
                    ? 0.0
                    : round((float) ($defaultPackage->price ?? 0), 2);
            }

            if (! array_key_exists('additional_items_total', $attributes)) {
                $attributes['additional_items_total'] = round((float) PaymentPacketItem::query()
                    ->where('payment_packet_id', $paymentPacketId)
                    ->when(! (bool) $paymentPacket->is_reorder, static fn (Builder $q) => $q->where('is_addition', true))
                    ->whereNull('deleted_at')
                    ->sum('total'), 2);
            }

            if (! array_key_exists('expedition_delivery_fee', $attributes)) {
                $attributes['expedition_delivery_fee'] = app(ExpeditionDeliveryFeeService::class)
                    ->resolveDeliveryFeeForPacket($paymentPacket)['delivery_fee'];
            }

            if (! array_key_exists('payment_status', $attributes)) {
                $attributes['payment_status'] = PaymentInvoiceStatus::Pending->value;
            }

            $attributes = $this->withComputedGrossAmount($attributes);
            $attributes = $this->resolvePaymentTimestamps($attributes);

            $created = PaymentPacketInvoice::query()->create($attributes);
            $this->ensureContractForPaidInvoiceIfPaid($created);
            app(SyncMitraFromPaymentPacketAction::class)->syncInsideTransaction(
                (int) $created->payment_packet_id,
                createIfMissing: $this->isPaidInvoice($created)
            );

            return $created;
        });

        $this->forgetDependentCaches($companyOwnerId);

        $relations = $this->isPaidInvoice($invoice)
            ? [...self::RELATIONS, 'paymentPacket.contract.primaryDocument']
            : self::RELATIONS;

        $loaded = $invoice->load($relations);

        $notifier = app(PaymentPacketEmailNotifier::class);
        if ($this->isPaidInvoice($loaded)) {
            $notifier->sendContractSigningLink($loaded);
        } else {
            $notifier->sendInvoiceDetail($loaded);
        }

        return $loaded;
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updatePaymentPacketInvoice(PaymentPacketInvoice $invoice, array $attributes): PaymentPacketInvoice
    {
        CompanyAccessGuard::assertCanAccess((int) $invoice->company_owner_id);
        if (array_key_exists('company_owner_id', $attributes) && $attributes['company_owner_id'] !== null) {
            CompanyAccessGuard::assertCanAccess((int) $attributes['company_owner_id']);
        }
        $attributes = $this->normalizeAttributes($attributes);

        [
            'invoice' => $updated,
            'became_paid' => $becamePaid,
        ] = DB::transaction(function () use ($invoice, $attributes): array {
            $locked = PaymentPacketInvoice::query()->lockForUpdate()->findOrFail($invoice->getKey());
            $wasPaidBefore = $this->isPaidInvoice($locked);

            if (
                array_key_exists('company_owner_id', $attributes)
                && ($attributes['company_owner_id'] === null || (int) $attributes['company_owner_id'] !== (int) $locked->company_owner_id)
            ) {
                throw ValidationException::withMessages([
                    'company_owner_id' => ['Tidak dapat memindahkan kepemilikan invoice ke perusahaan lain.'],
                ]);
            }

            if (
                array_key_exists('payment_packet_id', $attributes)
                && (int) $attributes['payment_packet_id'] !== (int) $locked->payment_packet_id
            ) {
                throw ValidationException::withMessages([
                    'payment_packet_id' => ['Tidak dapat memindahkan invoice ke paket pembayaran lain.'],
                ]);
            }

            $ownerId = (int) $locked->company_owner_id;
            $packetId = (int) $locked->payment_packet_id;
            $targetPackageId = (int) ($attributes['default_package_id'] ?? $locked->default_package_id);

            $this->assertActiveParentsAndHierarchy($ownerId, $packetId, $targetPackageId);

            $targetOrderId = (string) ($attributes['order_id'] ?? $locked->order_id);
            $this->assertOrderIdUnique($ownerId, $targetOrderId, $locked->getKey());

            if (array_key_exists('expires_at', $attributes) && $attributes['expires_at'] !== null && $locked->created_at !== null) {
                if (Carbon::parse((string) $attributes['expires_at'])->lt($locked->created_at)) {
                    throw ValidationException::withMessages([
                        'expires_at' => ['Tanggal kedaluwarsa tidak boleh sebelum waktu pembuatan invoice.'],
                    ]);
                }
            }

            $attributes = $this->withComputedGrossAmount($attributes, $locked);
            $attributes = $this->resolvePaymentTimestamps($attributes, $locked);

            $locked->update($attributes);
            $this->ensureContractForPaidInvoiceIfPaid($locked);
            $becamePaid = ! $wasPaidBefore && $this->isPaidInvoice($locked);
            app(SyncMitraFromPaymentPacketAction::class)->syncInsideTransaction(
                (int) $locked->payment_packet_id,
                createIfMissing: $becamePaid
            );

            return [
                'invoice' => $locked,
                'became_paid' => $becamePaid,
            ];
        });

        $this->forgetDependentCaches((int) $updated->company_owner_id);

        $relations = $this->isPaidInvoice($updated)
            ? [...self::RELATIONS, 'paymentPacket.contract.primaryDocument']
            : self::RELATIONS;

        $loaded = $updated->refresh()->load($relations);
        if ($becamePaid) {
            app(PaymentPacketEmailNotifier::class)->sendContractSigningLink($loaded);
        }

        return $loaded;
    }

    public function deletePaymentPacketInvoice(PaymentPacketInvoice $invoice): void
    {
        CompanyAccessGuard::assertCanAccess((int) $invoice->company_owner_id);

        $ownerId = DB::transaction(function () use ($invoice): int {
            $locked = PaymentPacketInvoice::query()->lockForUpdate()->findOrFail($invoice->getKey());

            $ownerId = (int) $locked->company_owner_id;
            $packetId = (int) $locked->payment_packet_id;
            $locked->delete();

            app(SyncMitraFromPaymentPacketAction::class)->syncInsideTransaction(
                $packetId,
                createIfMissing: false
            );

            return $ownerId;
        });

        $this->forgetDependentCaches($ownerId);
    }

    /**
     * Apply a verified Midtrans status or webhook payload onto an invoice atomically.
     *
     * @param  array<string, mixed>  $midtransPayload
     */
    public function applyMidtransPayload(PaymentPacketInvoice $invoice, array $midtransPayload): PaymentPacketInvoice
    {
        $midtransClient = app(MidtransService::class);
        $mappedStatus = $midtransClient->mapTransactionStatus(
            (string) ($midtransPayload['transaction_status'] ?? 'pending'),
            isset($midtransPayload['fraud_status']) ? (string) $midtransPayload['fraud_status'] : null
        );
        $extracted = $midtransClient->extractBankAndVa($midtransPayload);
        $expiresAt = $midtransClient->parseMidtransTimestamp($midtransPayload['expiry_time'] ?? null);
        $settlementAt = $midtransClient->parseMidtransTimestamp(
            $midtransPayload['settlement_time'] ?? $midtransPayload['transaction_time'] ?? null
        );

        [
            'invoice' => $updated,
            'became_paid' => $becamePaid,
        ] = DB::transaction(function () use (
            $invoice,
            $mappedStatus,
            $extracted,
            $expiresAt,
            $settlementAt
        ): array {
            $locked = PaymentPacketInvoice::query()
                ->whereNull('deleted_at')
                ->lockForUpdate()
                ->findOrFail($invoice->getKey());

            $wasPaidBefore = $this->isPaidInvoice($locked);
            $currentStatus = $locked->payment_status instanceof PaymentInvoiceStatus
                ? $locked->payment_status
                : PaymentInvoiceStatus::tryFrom((string) $locked->payment_status);

            // Prevent webhook replay or out-of-order callbacks from downgrading a paid invoice
            // or reverting terminal states back to pending.
            if ($wasPaidBefore && $mappedStatus !== PaymentInvoiceStatus::Paid) {
                return [
                    'invoice' => $locked,
                    'became_paid' => false,
                ];
            }

            if (
                in_array($currentStatus, [PaymentInvoiceStatus::Expired, PaymentInvoiceStatus::Void, PaymentInvoiceStatus::Failed], true)
                && $mappedStatus === PaymentInvoiceStatus::Pending
            ) {
                return [
                    'invoice' => $locked,
                    'became_paid' => false,
                ];
            }

            $updateData = [
                'payment_status' => $mappedStatus->value,
            ];

            if ($extracted['bank'] !== null && ($locked->bank === null || $locked->bank === '')) {
                $updateData['bank'] = $extracted['bank'];
            }
            if ($extracted['va_number'] !== null && ($locked->va_number === null || $locked->va_number === '')) {
                $updateData['va_number'] = $extracted['va_number'];
            }
            if ($expiresAt !== null) {
                $updateData['expires_at'] = $expiresAt;
            }
            if ($mappedStatus === PaymentInvoiceStatus::Paid && $locked->paid_at === null) {
                $updateData['paid_at'] = $settlementAt ?? now();
            }

            $locked->update($updateData);
            $this->ensureContractForPaidInvoiceIfPaid($locked);
            $becamePaid = ! $wasPaidBefore && $this->isPaidInvoice($locked);
            app(SyncMitraFromPaymentPacketAction::class)->syncInsideTransaction(
                (int) $locked->payment_packet_id,
                createIfMissing: $becamePaid
            );

            return [
                'invoice' => $locked,
                'became_paid' => $becamePaid,
            ];
        });

        $this->forgetDependentCaches((int) $updated->company_owner_id);

        $relations = $this->isPaidInvoice($updated)
            ? [...self::RELATIONS, 'paymentPacket.contract.primaryDocument']
            : self::RELATIONS;

        $loaded = $updated->refresh()->load($relations);
        if ($becamePaid) {
            app(PaymentPacketEmailNotifier::class)->sendContractSigningLink($loaded);
        }

        return $loaded;
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(PaymentPacketInvoice::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('company_owner_id'),
                AllowedFilter::exact('payment_packet_id'),
                AllowedFilter::exact('default_package_id'),
                AllowedFilter::exact('payment_status'),
                ...$this->likeFilters(['order_id', 'default_package_name', 'bank', 'va_number']),
                AllowedFilter::callback('search', function (Builder $query, mixed $value) use ($request): void {
                    IndexQuery::applySearch($query, $value, function (Builder $searchQuery, string $escaped): void {
                        $searchQuery->where(function (Builder $likeQuery) use ($escaped): void {
                            IndexQuery::whereLike($likeQuery, 'order_id', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'default_package_name', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'bank', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'va_number', $escaped);
                        });
                    }, request: $request);
                }),
            ])
            ->allowedSorts([
                'id',
                'order_id',
                'gross_amount',
                'payment_status',
                'expires_at',
                'paid_at',
                'created_at',
                'updated_at',
            ])
            ->allowedIncludes(self::RELATIONS)
            ->defaultSort('-created_at', '-id');
    }

    /**
     * @param  list<string>  $columns
     * @return list<AllowedFilter>
     */
    private function likeFilters(array $columns): array
    {
        return array_map(
            static fn (string $column): AllowedFilter => AllowedFilter::callback($column, function (Builder $query, mixed $value) use ($column): void {
                if (is_array($value)) {
                    return;
                }

                $escaped = IndexQuery::escapeLike($value);
                if ($escaped === null) {
                    return;
                }

                IndexQuery::whereLike($query, $column, $escaped);
            }),
            $columns
        );
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function normalizeAttributes(array $attributes): array
    {
        foreach (['order_id', 'default_package_name'] as $field) {
            if (array_key_exists($field, $attributes) && $attributes[$field] !== null) {
                $attributes[$field] = InputNormalizer::text((string) $attributes[$field]) ?? '';
            }
        }

        foreach (['bank', 'va_number'] as $nullableField) {
            if (array_key_exists($nullableField, $attributes)) {
                $attributes[$nullableField] = $attributes[$nullableField] !== null
                    ? InputNormalizer::nullableText((string) $attributes[$nullableField])
                    : null;
            }
        }

        foreach (['company_owner_id', 'payment_packet_id', 'default_package_id'] as $intField) {
            if (array_key_exists($intField, $attributes) && $attributes[$intField] !== null) {
                $attributes[$intField] = (int) $attributes[$intField];
            }
        }

        foreach (['default_package_price', 'additional_items_total', 'expedition_delivery_fee'] as $decimalField) {
            if (array_key_exists($decimalField, $attributes) && $attributes[$decimalField] !== null) {
                $attributes[$decimalField] = round((float) $attributes[$decimalField], 2);
            }
        }

        if (array_key_exists('gross_amount', $attributes)) {
            if ($attributes['gross_amount'] === null) {
                unset($attributes['gross_amount']);
            } else {
                $attributes['gross_amount'] = round((float) $attributes['gross_amount'], 2);
            }
        }

        return $attributes;
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function withComputedGrossAmount(array $attributes, ?PaymentPacketInvoice $existing = null): array
    {
        if (array_key_exists('gross_amount', $attributes)) {
            $gross = (float) $attributes['gross_amount'];
            if ($gross < 0 || $gross > self::MAX_DECIMAL_18_2) {
                throw ValidationException::withMessages([
                    'gross_amount' => ['The gross amount is out of range for decimal(18,2).'],
                ]);
            }

            return $attributes;
        }

        $shouldCompute = $existing === null
            || array_key_exists('default_package_price', $attributes)
            || array_key_exists('additional_items_total', $attributes)
            || array_key_exists('expedition_delivery_fee', $attributes);

        if (! $shouldCompute) {
            return $attributes;
        }

        $packagePrice = (float) ($attributes['default_package_price'] ?? $existing?->default_package_price ?? 0);
        $additionalItemsTotal = (float) ($attributes['additional_items_total'] ?? $existing?->additional_items_total ?? 0);
        $deliveryFee = (float) ($attributes['expedition_delivery_fee'] ?? $existing?->expedition_delivery_fee ?? 0);

        if (extension_loaded('bcmath')) {
            $computedStr = bcadd(
                bcadd(number_format($packagePrice, 2, '.', ''), number_format($additionalItemsTotal, 2, '.', ''), 2),
                number_format($deliveryFee, 2, '.', ''),
                2
            );
            if (bccomp($computedStr, '9999999999999999.99', 2) === 1) {
                throw ValidationException::withMessages([
                    'gross_amount' => ['The computed gross amount exceeds the maximum supported decimal(18,2) amount.'],
                ]);
            }
            $gross = (float) $computedStr;
        } else {
            $gross = round($packagePrice + $additionalItemsTotal + $deliveryFee, 2);
            if ($gross > self::MAX_DECIMAL_18_2) {
                throw ValidationException::withMessages([
                    'gross_amount' => ['The computed gross amount exceeds the maximum supported decimal(18,2) amount.'],
                ]);
            }
        }

        $attributes['gross_amount'] = $gross;

        return $attributes;
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function resolvePaymentTimestamps(array $attributes, ?PaymentPacketInvoice $existing = null): array
    {
        $rawStatus = $attributes['payment_status']
            ?? ($existing?->payment_status instanceof \BackedEnum
                ? $existing->payment_status->value
                : $existing?->payment_status);

        if ($rawStatus instanceof \BackedEnum) {
            $rawStatus = $rawStatus->value;
        }

        if ($rawStatus === PaymentInvoiceStatus::Paid->value) {
            if (array_key_exists('paid_at', $attributes) && $attributes['paid_at'] === null) {
                throw ValidationException::withMessages([
                    'paid_at' => ['Tanggal pembayaran wajib diisi ketika status pembayaran lunas.'],
                ]);
            }

            $existingPaidAt = $existing?->paid_at;
            if (! array_key_exists('paid_at', $attributes) && $existingPaidAt === null) {
                $attributes['paid_at'] = now();
            }
        }

        return $attributes;
    }

    /**
     * @return array{paymentPacket: PaymentPacket, defaultPackage: DefaultPackage}
     */
    private function assertActiveParentsAndHierarchy(
        int $companyOwnerId,
        int $paymentPacketId,
        int $defaultPackageId
    ): array {
        CompanyOwnerScope::assertActiveOwner($companyOwnerId, true);

        $paymentPacket = PaymentPacket::query()
            ->with(['expedition', 'provinsi', 'kabupatenKota'])
            ->whereNull('deleted_at')
            ->sharedLock()
            ->find($paymentPacketId);

        if ($paymentPacket === null) {
            throw ValidationException::withMessages([
                'payment_packet_id' => ['The selected payment packet is invalid or has been deleted.'],
            ]);
        }

        if ((int) $paymentPacket->company_owner_id !== $companyOwnerId) {
            throw ValidationException::withMessages([
                'payment_packet_id' => ['Paket pembayaran tidak sesuai dengan perusahaan pemilik yang dipilih.'],
            ]);
        }

        $defaultPackage = DefaultPackage::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->find($defaultPackageId);

        if ($defaultPackage === null) {
            throw ValidationException::withMessages([
                'default_package_id' => ['The selected default package is invalid or has been deleted.'],
            ]);
        }

        if (
            $defaultPackage->company_owner_id !== null
            && (int) $defaultPackage->company_owner_id !== $companyOwnerId
        ) {
            throw ValidationException::withMessages([
                'default_package_id' => ['Paket default tidak sesuai dengan perusahaan pemilik yang dipilih.'],
            ]);
        }

        if ((int) $defaultPackage->id !== (int) $paymentPacket->default_package_id) {
            throw ValidationException::withMessages([
                'default_package_id' => ['Paket default harus sesuai dengan paket pembayaran yang dipilih.'],
            ]);
        }

        return [
            'paymentPacket' => $paymentPacket,
            'defaultPackage' => $defaultPackage,
        ];
    }

    private function assertOrderIdUnique(int $companyOwnerId, string $orderId, mixed $ignoreKey = null): void
    {
        WriteGuard::assertUniqueActive(
            PaymentPacketInvoice::query(),
            'order_id',
            $orderId,
            ['company_owner_id' => $companyOwnerId],
            'order_id',
            'Order ID sudah digunakan untuk perusahaan ini.',
            $ignoreKey,
            true
        );
    }

    private function isPaidInvoice(PaymentPacketInvoice $invoice): bool
    {
        $status = $invoice->payment_status instanceof PaymentInvoiceStatus
            ? $invoice->payment_status
            : PaymentInvoiceStatus::tryFrom((string) $invoice->payment_status);

        return $status === PaymentInvoiceStatus::Paid;
    }

    private function ensureContractForPaidInvoiceIfPaid(PaymentPacketInvoice $invoice): void
    {
        if (! $this->isPaidInvoice($invoice)) {
            return;
        }

        $packet = $invoice->relationLoaded('paymentPacket') && $invoice->paymentPacket !== null
            ? $invoice->paymentPacket
            : PaymentPacket::query()
                ->with(['provinsi', 'kabupatenKota'])
                ->find($invoice->payment_packet_id);

        if ($packet === null || (bool) $packet->is_reorder) {
            return;
        }

        $existing = PaymentPacketContract::query()
            ->where('payment_packet_id', $invoice->payment_packet_id)
            ->whereNull('deleted_at')
            ->lockForUpdate()
            ->first();

        if ($existing === null) {
            $generator = app(PacketDocumentCodeGenerator::class);
            $contractCode = $generator->generateContractCode($packet);

            PaymentPacketContract::query()->create([
                'payment_packet_id' => (int) $invoice->payment_packet_id,
                'contract_code' => $contractCode,
                'payment_packet_contract_document_id' => null,
                'is_signed' => false,
                'signed_at' => null,
            ]);
        }
    }

    private function forgetDependentCaches(?int $ownerId = null): void
    {
        CompanyOwnerScope::forgetListCache(self::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(PaymentPacketService::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(PaymentPacketContractService::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(PaymentPacketContractDocumentService::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(MitraService::CACHE_KEY_LIST, $ownerId);
        Cache::forget(CmoService::CACHE_KEY);
    }
}
