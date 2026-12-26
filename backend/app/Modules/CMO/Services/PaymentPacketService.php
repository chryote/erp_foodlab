<?php

namespace App\Modules\CMO\Services;

use App\Enums\PaymentType;
use App\Models\DefaultPackage;
use App\Models\Expedition;
use App\Models\KabupatenKota;
use App\Models\Kecamatan;
use App\Models\Kelurahan;
use App\Models\Mitra;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketInvoice;
use App\Models\Provinsi;
use App\Modules\CMO\Actions\GeneratePaymentPacketInvoiceAction;
use App\Modules\CMO\Actions\SyncMitraFromPaymentPacketAction;
use App\Modules\CMO\Actions\SyncPaymentPacketItemsAction;
use App\Support\CompanyAccessGuard;
use App\Support\CompanyOwnerScope;
use App\Support\IndexQuery;
use App\Support\InputNormalizer;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class PaymentPacketService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cmo:payment_packets:list';

    private const CACHE_KEY_PAYMENT_PACKET_ITEMS_LIST = 'erp_foodlab:cmo:payment_packet_items:list';

    private const CACHE_KEY_PAYMENT_PACKET_INVOICES_LIST = 'erp_foodlab:cmo:payment_packet_invoices:list';

    private const CACHE_KEY_PAYMENT_PACKET_CONTRACTS_LIST = 'erp_foodlab:cmo:payment_packet_contracts:list';

    private const CACHE_KEY_PAYMENT_PACKET_CONTRACT_DOCS_LIST = 'erp_foodlab:cmo:payment_packet_contract_documents:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = [
        'companyOwner',
        'defaultPackage',
        'expedition',
        'provinsi',
        'kabupatenKota',
        'kecamatan',
        'kelurahan',
    ];

    public function __construct(
        protected SyncPaymentPacketItemsAction $syncPaymentPacketItemsAction,
        protected GeneratePaymentPacketInvoiceAction $generatePaymentPacketInvoiceAction,
    ) {}

    /**
     * @return LengthAwarePaginator|Collection<int, PaymentPacket>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations($this->query($request), $request, self::RELATIONS);

        $ownerId = CompanyOwnerScope::applyListFilter($query->getEloquentBuilder(), $request);

        if (IndexQuery::isPaginated($request)) {
            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            /** @var Collection<int, PaymentPacket> $cached */
            $cached = Cache::remember(
                CompanyOwnerScope::listCacheKey(self::CACHE_KEY_LIST, $ownerId),
                60,
                fn () => $query->get()
            );

            return CompanyAccessGuard::filterCollection($cached, static fn (PaymentPacket $p): int => (int) $p->company_owner_id);
        }

        return $query->get();
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createPaymentPacket(array $attributes): PaymentPacket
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

        $paymentPacket = DB::transaction(function () use ($attributes, $companyOwnerId): PaymentPacket {
            $this->assertActiveParentsAndHierarchy(
                $companyOwnerId,
                (int) ($attributes['default_package_id'] ?? 0),
                isset($attributes['expedition_id']) ? (int) $attributes['expedition_id'] : null,
                (int) ($attributes['provinsi_id'] ?? 0),
                (int) ($attributes['kabupaten_kota_id'] ?? 0),
                (int) ($attributes['kecamatan_id'] ?? 0),
                (int) ($attributes['kelurahan_id'] ?? 0),
            );

            return PaymentPacket::query()->create($attributes);
        });

        $this->forgetDependentCaches($companyOwnerId);

        return $paymentPacket->load(self::RELATIONS);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updatePaymentPacket(PaymentPacket $paymentPacket, array $attributes): PaymentPacket
    {
        $attributes = $this->normalizeAttributes($attributes);
        $oldOwnerId = (int) $paymentPacket->company_owner_id;
        CompanyAccessGuard::assertCanAccess($oldOwnerId);
        if (array_key_exists('company_owner_id', $attributes) && $attributes['company_owner_id'] !== null) {
            CompanyAccessGuard::assertCanAccess((int) $attributes['company_owner_id']);
        }

        $updated = DB::transaction(function () use ($paymentPacket, $attributes): PaymentPacket {
            $locked = PaymentPacket::query()->lockForUpdate()->findOrFail($paymentPacket->getKey());

            if (array_key_exists('company_owner_id', $attributes) && $attributes['company_owner_id'] === null) {
                throw ValidationException::withMessages([
                    'company_owner_id' => ['Perusahaan pemilik wajib dipilih.'],
                ]);
            }

            $lockedOwnerId = (int) $locked->company_owner_id;
            $targetOwnerId = CompanyOwnerScope::resolveId($attributes, $locked);
            if ($targetOwnerId === null) {
                throw ValidationException::withMessages([
                    'company_owner_id' => ['Perusahaan pemilik wajib dipilih.'],
                ]);
            }

            if (array_key_exists('company_owner_id', $attributes)) {
                $attributes['company_owner_id'] = $targetOwnerId;
            }

            if ($targetOwnerId !== $lockedOwnerId && $this->hasActiveChildren($locked)) {
                throw ValidationException::withMessages([
                    'company_owner_id' => ['Tidak dapat memindahkan kepemilikan paket pembayaran yang masih memiliki data turunan aktif.'],
                ]);
            }

            $targetPackageId = (int) ($attributes['default_package_id'] ?? $locked->default_package_id);
            $targetExpeditionId = array_key_exists('expedition_id', $attributes)
                ? ($attributes['expedition_id'] !== null ? (int) $attributes['expedition_id'] : null)
                : ($locked->expedition_id !== null ? (int) $locked->expedition_id : null);
            $targetProvinsiId = (int) ($attributes['provinsi_id'] ?? $locked->provinsi_id);
            $targetKabupatenId = (int) ($attributes['kabupaten_kota_id'] ?? $locked->kabupaten_kota_id);
            $targetKecamatanId = (int) ($attributes['kecamatan_id'] ?? $locked->kecamatan_id);
            $targetKelurahanId = (int) ($attributes['kelurahan_id'] ?? $locked->kelurahan_id);

            $this->assertActiveParentsAndHierarchy(
                $targetOwnerId,
                $targetPackageId,
                $targetExpeditionId,
                $targetProvinsiId,
                $targetKabupatenId,
                $targetKecamatanId,
                $targetKelurahanId,
            );

            $oldPaymentType = $locked->payment_type instanceof PaymentType
                ? $locked->payment_type->value
                : (string) $locked->payment_type;
            $oldIsReorder = (bool) $locked->is_reorder;

            $locked->update($attributes);

            $newPaymentType = $locked->payment_type instanceof PaymentType
                ? $locked->payment_type->value
                : (string) $locked->payment_type;
            $newIsReorder = (bool) $locked->is_reorder;

            app(SyncMitraFromPaymentPacketAction::class)->syncInsideTransaction(
                $locked,
                createIfMissing: ($newPaymentType !== $oldPaymentType) || ($oldIsReorder && ! $newIsReorder)
            );

            return $locked;
        });

        $newOwnerId = (int) $updated->company_owner_id;
        $this->forgetDependentCaches($oldOwnerId);
        if ($newOwnerId !== $oldOwnerId) {
            $this->forgetDependentCaches($newOwnerId);
        }

        return $updated->refresh()->load(self::RELATIONS);
    }

    public function deletePaymentPacket(PaymentPacket $paymentPacket): void
    {
        CompanyAccessGuard::assertCanAccess((int) $paymentPacket->company_owner_id);

        $ownerId = DB::transaction(function () use ($paymentPacket): int {
            $locked = PaymentPacket::query()->lockForUpdate()->findOrFail($paymentPacket->getKey());

            $this->softDeleteDependentChildren($locked);

            $ownerId = (int) $locked->company_owner_id;
            $locked->delete();

            return $ownerId;
        });

        $this->forgetDependentCaches($ownerId);
    }

    /**
     * @param  list<array{item_id: int, is_addition: bool, quantity: int, price: float}>  $rows
     */
    public function syncItems(PaymentPacket $paymentPacket, array $rows): PaymentPacket
    {
        return $this->syncPaymentPacketItemsAction->execute($paymentPacket, $rows);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function generateInvoice(PaymentPacket $paymentPacket, array $attributes = []): PaymentPacketInvoice
    {
        return $this->generatePaymentPacketInvoiceAction->execute($paymentPacket, $attributes);
    }

    private function query(Request $request): QueryBuilder
    {
        $query = IndexQuery::make(PaymentPacket::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('company_owner_id'),
                AllowedFilter::exact('default_package_id'),
                AllowedFilter::exact('expedition_id'),
                AllowedFilter::exact('payment_type'),
                AllowedFilter::callback('is_reorder', function (Builder $query, mixed $value): void {
                    $parsed = filter_var($value, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
                    if ($parsed !== null) {
                        $query->where('is_reorder', $parsed);
                    }
                }),
                AllowedFilter::exact('provinsi_id'),
                AllowedFilter::exact('kabupaten_kota_id'),
                AllowedFilter::exact('kecamatan_id'),
                AllowedFilter::exact('kelurahan_id'),
                ...$this->likeFilters(['nik', 'name', 'email', 'phone_number', 'wa_number']),
                AllowedFilter::callback('brand_name', function (Builder $query, mixed $value): void {
                    if (is_array($value)) {
                        return;
                    }

                    $trimmed = InputNormalizer::nullableText((string) $value);
                    if ($trimmed === null) {
                        return;
                    }

                    $query->whereHas('defaultPackage', static function (Builder $dpQuery) use ($trimmed): void {
                        $dpQuery->whereRaw('LOWER(brand_name) = ?', [mb_strtolower($trimmed)]);
                    });
                }),
                AllowedFilter::callback('search', function (Builder $query, mixed $value) use ($request): void {
                    IndexQuery::applySearch($query, $value, function (Builder $searchQuery, string $escaped): void {
                        $searchQuery->where(function (Builder $likeQuery) use ($escaped): void {
                            IndexQuery::whereLike($likeQuery, 'name', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'nik', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'email', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'phone_number', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'wa_number', $escaped);
                        });
                    }, request: $request);
                }),
            ])
            ->allowedSorts(['id', 'name', 'payment_type', 'created_at', 'updated_at'])
            ->defaultSort('-created_at', '-id');

        $availableIncludes = array_values(array_filter([
            ...self::RELATIONS,
            'defaultPackage.company',
            'defaultPackage.packetVendor',
            'defaultPackage.packetCategory',
            'defaultPackage.packet',
            'defaultPackage.itemPacket',
            'defaultPackage.ingredients',
            'defaultPackage.ingredients.item',
            'expedition.deliveryFees',
            class_exists('App\\Models\\PaymentPacketItem') ? 'items' : null,
            class_exists('App\\Models\\PaymentPacketItem') ? 'items.item' : null,
            class_exists('App\\Models\\PaymentPacketInvoice') ? 'invoices' : null,
            class_exists('App\\Models\\PaymentPacketInvoice') ? 'invoices.defaultPackage' : null,
            class_exists('App\\Models\\PaymentPacketContract') ? 'contract' : null,
            class_exists('App\\Models\\PaymentPacketContract') ? 'contract.primaryDocument' : null,
            class_exists('App\\Models\\PaymentPacketContract') ? 'contract.documents' : null,
            class_exists('App\\Models\\Mitra') ? 'mitra' : null,
        ]));

        $query->allowedIncludes($availableIncludes);

        return $query;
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
        foreach (['nik', 'name', 'jenis_kelamin', 'phone_number', 'send_address'] as $field) {
            if (array_key_exists($field, $attributes) && $attributes[$field] !== null) {
                $attributes[$field] = InputNormalizer::text((string) $attributes[$field]) ?? '';
            }
        }

        foreach (['email', 'wa_number', 'outlet_address', 'latitude_longitude'] as $nullableField) {
            if (array_key_exists($nullableField, $attributes)) {
                $normalizedValue = $attributes[$nullableField] !== null
                    ? InputNormalizer::nullableText((string) $attributes[$nullableField])
                    : null;

                $attributes[$nullableField] = $nullableField === 'email' && $normalizedValue !== null
                    ? mb_strtolower($normalizedValue)
                    : $normalizedValue;
            }
        }

        foreach (['company_owner_id', 'default_package_id', 'provinsi_id', 'kabupaten_kota_id', 'kecamatan_id', 'kelurahan_id'] as $intField) {
            if (array_key_exists($intField, $attributes) && $attributes[$intField] !== null) {
                $attributes[$intField] = (int) $attributes[$intField];
            }
        }

        if (array_key_exists('expedition_id', $attributes)) {
            $attributes['expedition_id'] = $attributes['expedition_id'] !== null
                ? (int) $attributes['expedition_id']
                : null;
        }

        if (array_key_exists('is_reorder', $attributes)) {
            $attributes['is_reorder'] = filter_var($attributes['is_reorder'], FILTER_VALIDATE_BOOLEAN);
        }

        return $attributes;
    }

    private function assertActiveParentsAndHierarchy(
        int $companyOwnerId,
        int $defaultPackageId,
        ?int $expeditionId,
        int $provinsiId,
        int $kabupatenKotaId,
        int $kecamatanId,
        int $kelurahanId
    ): void {
        CompanyOwnerScope::assertActiveOwner($companyOwnerId, true);

        $defaultPackage = DefaultPackage::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->find($defaultPackageId);

        if ($defaultPackage === null) {
            throw ValidationException::withMessages([
                'default_package_id' => ['The selected default package is invalid or has been deleted.'],
            ]);
        }

        if ($defaultPackage->company_owner_id !== null && (int) $defaultPackage->company_owner_id !== $companyOwnerId) {
            throw ValidationException::withMessages([
                'default_package_id' => ['Paket default tidak sesuai dengan perusahaan pemilik yang dipilih.'],
            ]);
        }

        if ($expeditionId !== null) {
            $expedition = Expedition::query()
                ->whereNull('deleted_at')
                ->sharedLock()
                ->find($expeditionId);

            if ($expedition === null) {
                throw ValidationException::withMessages([
                    'expedition_id' => ['The selected expedition is invalid or has been deleted.'],
                ]);
            }

            if ($expedition->company_owner_id !== null && (int) $expedition->company_owner_id !== $companyOwnerId) {
                throw ValidationException::withMessages([
                    'expedition_id' => ['Ekspedisi tidak sesuai dengan perusahaan pemilik yang dipilih.'],
                ]);
            }
        }

        $provinsiExists = Provinsi::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->whereKey($provinsiId)
            ->exists();

        if (! $provinsiExists) {
            throw ValidationException::withMessages([
                'provinsi_id' => ['The selected provinsi is invalid or has been deleted.'],
            ]);
        }

        $kabupaten = KabupatenKota::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->find($kabupatenKotaId);

        if ($kabupaten === null) {
            throw ValidationException::withMessages([
                'kabupaten_kota_id' => ['The selected kabupaten/kota is invalid or has been deleted.'],
            ]);
        }

        if ((int) $kabupaten->provinsi_id !== $provinsiId) {
            throw ValidationException::withMessages([
                'kabupaten_kota_id' => ['Kabupaten/Kota yang dipilih tidak berada di bawah Provinsi tersebut.'],
            ]);
        }

        $kecamatan = Kecamatan::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->find($kecamatanId);

        if ($kecamatan === null) {
            throw ValidationException::withMessages([
                'kecamatan_id' => ['The selected kecamatan is invalid or has been deleted.'],
            ]);
        }

        if ((int) $kecamatan->kabupaten_kota_id !== $kabupatenKotaId) {
            throw ValidationException::withMessages([
                'kecamatan_id' => ['Kecamatan yang dipilih tidak berada di bawah Kabupaten/Kota tersebut.'],
            ]);
        }

        $kelurahan = Kelurahan::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->find($kelurahanId);

        if ($kelurahan === null) {
            throw ValidationException::withMessages([
                'kelurahan_id' => ['The selected kelurahan is invalid or has been deleted.'],
            ]);
        }

        if ((int) $kelurahan->kecamatan_id !== $kecamatanId) {
            throw ValidationException::withMessages([
                'kelurahan_id' => ['Kelurahan/Desa yang dipilih tidak berada di bawah Kecamatan tersebut.'],
            ]);
        }
    }

    private function hasActiveChildren(PaymentPacket $locked): bool
    {
        if (
            class_exists('App\\Models\\PaymentPacketItem')
            && Schema::hasTable('payment_packet_items')
            && method_exists($locked, 'items')
            && $locked->items()->whereNull('deleted_at')->sharedLock()->exists()
        ) {
            return true;
        }

        if (
            class_exists('App\\Models\\PaymentPacketInvoice')
            && Schema::hasTable('payment_packet_invoices')
            && method_exists($locked, 'invoices')
            && $locked->invoices()->whereNull('deleted_at')->sharedLock()->exists()
        ) {
            return true;
        }

        if (
            class_exists('App\\Models\\PaymentPacketContract')
            && Schema::hasTable('payment_packet_contracts')
            && method_exists($locked, 'contract')
            && $locked->contract()->whereNull('deleted_at')->sharedLock()->exists()
        ) {
            return true;
        }

        if (
            class_exists('App\\Models\\Mitra')
            && Schema::hasTable('mitras')
            && method_exists($locked, 'mitra')
            && $locked->mitra()->whereNull('deleted_at')->sharedLock()->exists()
        ) {
            return true;
        }

        return false;
    }

    private function softDeleteDependentChildren(PaymentPacket $locked): void
    {
        if (
            class_exists('App\\Models\\Mitra')
            && Schema::hasTable('mitras')
        ) {
            Mitra::query()
                ->where('payment_packet_id', $locked->getKey())
                ->lockForUpdate()
                ->delete();
        }
        if (
            class_exists('App\\Models\\PaymentPacketItem')
            && Schema::hasTable('payment_packet_items')
        ) {
            $itemClass = 'App\\Models\\PaymentPacketItem';
            $itemClass::query()
                ->where('payment_packet_id', $locked->getKey())
                ->lockForUpdate()
                ->delete();
        }

        if (
            class_exists('App\\Models\\PaymentPacketInvoice')
            && Schema::hasTable('payment_packet_invoices')
        ) {
            $invoiceClass = 'App\\Models\\PaymentPacketInvoice';
            $invoiceClass::query()
                ->where('payment_packet_id', $locked->getKey())
                ->lockForUpdate()
                ->delete();
        }

        if (
            class_exists('App\\Models\\PaymentPacketContract')
            && Schema::hasTable('payment_packet_contracts')
        ) {
            $contractClass = 'App\\Models\\PaymentPacketContract';
            $contractIds = $contractClass::query()
                ->where('payment_packet_id', $locked->getKey())
                ->lockForUpdate()
                ->pluck('id')
                ->all();

            if (
                $contractIds !== []
                && class_exists('App\\Models\\PaymentPacketContractDocument')
                && Schema::hasTable('payment_packet_contract_documents')
            ) {
                $docClass = 'App\\Models\\PaymentPacketContractDocument';
                $docClass::query()
                    ->whereIn('payment_packet_contract_id', $contractIds)
                    ->lockForUpdate()
                    ->delete();
            }

            if ($contractIds !== []) {
                $contractClass::query()
                    ->whereIn('id', $contractIds)
                    ->delete();
            }
        }
    }

    private function forgetDependentCaches(?int $ownerId = null): void
    {
        CompanyOwnerScope::forgetListCache(self::CACHE_KEY_LIST, $ownerId);
        Cache::forget(CmoService::CACHE_KEY);
        CompanyOwnerScope::forgetListCache(self::CACHE_KEY_PAYMENT_PACKET_ITEMS_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(self::CACHE_KEY_PAYMENT_PACKET_INVOICES_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(self::CACHE_KEY_PAYMENT_PACKET_CONTRACTS_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(self::CACHE_KEY_PAYMENT_PACKET_CONTRACT_DOCS_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(MitraService::CACHE_KEY_LIST, $ownerId);
    }
}
