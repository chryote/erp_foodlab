<?php

namespace App\Modules\CPO\Services;

use App\Models\DefaultPackage;
use App\Models\ItemPacket;
use App\Models\Packet;
use App\Models\PacketCategory;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketInvoice;
use App\Modules\CPO\Actions\SaveDefaultPackageWizardAction;
use App\Support\CompanyAccessGuard;
use App\Support\CompanyOwnerScope;
use App\Support\ExclusiveOwner;
use App\Support\IndexQuery;
use App\Support\InputNormalizer;
use App\Support\WriteGuard;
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

class DefaultPackageService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cpo:default_packages:list';

    private const CACHE_KEY_INGREDIENTS_LIST = 'erp_foodlab:cpo:ingredients:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = [
        'company',
        'packetVendor',
        'packetCategory',
        'packet',
        'itemPacket',
    ];

    public function __construct(
        protected SaveDefaultPackageWizardAction $saveDefaultPackageWizardAction,
    ) {}

    /**
     * @return LengthAwarePaginator|Collection<int, DefaultPackage>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations($this->query($request), $request, self::RELATIONS);

        $ownerId = CompanyOwnerScope::applyListFilter($query->getEloquentBuilder(), $request, allowNull: true);

        if (IndexQuery::isPaginated($request)) {
            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            /** @var Collection<int, DefaultPackage> $cached */
            $cached = Cache::remember(
                CompanyOwnerScope::listCacheKey(self::CACHE_KEY_LIST, $ownerId),
                60,
                fn () => $query->get()
            );

            return CompanyAccessGuard::filterCollection(
                $cached,
                static fn (DefaultPackage $dp): ?int => $dp->company_owner_id !== null
                    ? (int) $dp->company_owner_id
                    : ($dp->company_id !== null ? (int) $dp->company_id : null),
                allowNull: true
            );
        }

        return $query->get();
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createDefaultPackage(array $attributes): DefaultPackage
    {
        $attributes['brand_name'] = InputNormalizer::text((string) $attributes['brand_name']) ?? '';
        $attributes['packet_category_id'] = (int) $attributes['packet_category_id'];
        $attributes['packet_id'] = isset($attributes['packet_id']) ? (int) $attributes['packet_id'] : null;
        $attributes['item_packet_id'] = isset($attributes['item_packet_id']) ? (int) $attributes['item_packet_id'] : null;
        $attributes['price'] = round((float) ($attributes['price'] ?? 0), 2);
        $attributes['weight'] = round((float) ($attributes['weight'] ?? 0), 2);

        $resolved = ExclusiveOwner::resolveForService($attributes);
        $companyId = $resolved['company_id'];
        $vendorId = $resolved['packet_vendor_id'];
        $attributes = $resolved['attributes'];

        $companyOwnerId = CompanyOwnerScope::resolveId($attributes) ?? $companyId;
        if ($companyOwnerId !== null) {
            $attributes['company_owner_id'] = $companyOwnerId;
        }

        $defaultPackage = DB::transaction(function () use ($attributes, $companyOwnerId, $companyId, $vendorId): DefaultPackage {
            CompanyOwnerScope::assertActiveOwner($companyOwnerId);

            $resolvedPacketId = $this->assertActiveParents(
                $companyId,
                $vendorId,
                $attributes['packet_category_id'],
                $attributes['packet_id'],
                $attributes['item_packet_id']
            );

            $attributes['packet_id'] = $resolvedPacketId;

            $this->assertCombinationUnique(
                $companyOwnerId,
                $attributes['brand_name'],
                $companyId,
                $vendorId,
                $attributes['packet_category_id'],
                $resolvedPacketId,
                $attributes['item_packet_id']
            );

            return DefaultPackage::query()->create($attributes);
        });

        $this->forgetDependentCaches($companyOwnerId);

        return $defaultPackage->load(self::RELATIONS);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateDefaultPackage(DefaultPackage $defaultPackage, array $attributes): DefaultPackage
    {
        if (array_key_exists('brand_name', $attributes)) {
            $attributes['brand_name'] = InputNormalizer::text((string) $attributes['brand_name']) ?? '';
        }

        if (array_key_exists('packet_category_id', $attributes)) {
            $attributes['packet_category_id'] = (int) $attributes['packet_category_id'];
        }

        foreach (['packet_id', 'item_packet_id'] as $nullableIntField) {
            if (array_key_exists($nullableIntField, $attributes)) {
                $attributes[$nullableIntField] = $attributes[$nullableIntField] !== null
                    ? (int) $attributes[$nullableIntField]
                    : null;
            }
        }

        if (array_key_exists('price', $attributes)) {
            $attributes['price'] = round((float) $attributes['price'], 2);
        }

        if (array_key_exists('weight', $attributes)) {
            $attributes['weight'] = round((float) $attributes['weight'], 2);
        }

        $oldOwnerId = $defaultPackage->company_owner_id !== null ? (int) $defaultPackage->company_owner_id : null;
        CompanyAccessGuard::assertCanAccess(
            $oldOwnerId ?? ($defaultPackage->company_id !== null ? (int) $defaultPackage->company_id : null),
            allowNull: true
        );

        $updated = DB::transaction(function () use ($defaultPackage, $attributes): DefaultPackage {
            $locked = DefaultPackage::query()->lockForUpdate()->findOrFail($defaultPackage->getKey());

            $resolved = ExclusiveOwner::resolveForService($attributes, $locked);
            $targetCompanyId = $resolved['company_id'];
            $targetVendorId = $resolved['packet_vendor_id'];
            $attributes = $resolved['attributes'];

            $targetOwnerId = CompanyOwnerScope::resolveId($attributes, $locked) ?? $targetCompanyId;
            if ($targetOwnerId !== null && array_key_exists('company_owner_id', $attributes)) {
                $attributes['company_owner_id'] = $targetOwnerId;
            }

            CompanyOwnerScope::assertActiveOwner($targetOwnerId);

            $targetBrandName = (string) ($attributes['brand_name'] ?? $locked->brand_name);
            $targetPacketCategoryId = (int) ($attributes['packet_category_id'] ?? $locked->packet_category_id);
            $targetPacketId = array_key_exists('packet_id', $attributes)
                ? $attributes['packet_id']
                : ($locked->packet_id !== null ? (int) $locked->packet_id : null);
            $targetItemPacketId = array_key_exists('item_packet_id', $attributes)
                ? $attributes['item_packet_id']
                : ($locked->item_packet_id !== null ? (int) $locked->item_packet_id : null);

            $resolvedPacketId = $this->assertActiveParents(
                $targetCompanyId,
                $targetVendorId,
                $targetPacketCategoryId,
                $targetPacketId,
                $targetItemPacketId
            );

            if ($resolvedPacketId !== null) {
                $attributes['packet_id'] = $resolvedPacketId;
            }

            $this->assertCombinationUnique(
                $targetOwnerId,
                $targetBrandName,
                $targetCompanyId,
                $targetVendorId,
                $targetPacketCategoryId,
                $resolvedPacketId,
                $targetItemPacketId,
                $locked->getKey()
            );

            $locked->update($attributes);

            return $locked;
        });

        $newOwnerId = $updated->company_owner_id !== null ? (int) $updated->company_owner_id : null;
        $this->forgetDependentCaches($oldOwnerId);
        if ($newOwnerId !== $oldOwnerId) {
            $this->forgetDependentCaches($newOwnerId);
        }

        return $updated->refresh()->load(self::RELATIONS);
    }

    public function deleteDefaultPackage(DefaultPackage $defaultPackage): void
    {
        CompanyAccessGuard::assertCanAccess(
            $defaultPackage->company_owner_id !== null
                ? (int) $defaultPackage->company_owner_id
                : ($defaultPackage->company_id !== null ? (int) $defaultPackage->company_id : null),
            allowNull: true
        );

        $ownerId = DB::transaction(function () use ($defaultPackage): ?int {
            $locked = DefaultPackage::query()->lockForUpdate()->findOrFail($defaultPackage->getKey());

            if (
                class_exists(PaymentPacket::class)
                && Schema::hasTable('payment_packets')
                && PaymentPacket::query()->where('default_package_id', $locked->getKey())->whereNull('deleted_at')->lockForUpdate()->exists()
            ) {
                throw ValidationException::withMessages([
                    'default_package' => ['Paket default masih digunakan oleh paket pembayaran aktif.'],
                ]);
            }

            if (
                class_exists(PaymentPacketInvoice::class)
                && Schema::hasTable('payment_packet_invoices')
                && PaymentPacketInvoice::query()->where('default_package_id', $locked->getKey())->whereNull('deleted_at')->lockForUpdate()->exists()
            ) {
                throw ValidationException::withMessages([
                    'default_package' => ['Paket default masih digunakan oleh invoice paket pembayaran aktif.'],
                ]);
            }

            self::cascadeIngredientsFor([$locked]);
            $ownerId = $locked->company_owner_id !== null ? (int) $locked->company_owner_id : null;
            $locked->delete();

            return $ownerId;
        });

        $this->forgetDependentCaches($ownerId);
    }

    /**
     * Soft-delete active default packages (and their ingredients if present) for given item_packet IDs.
     *
     * @param  array<int, int>  $itemPacketIds
     */
    public static function softDeleteForItemPacketIds(array $itemPacketIds): void
    {
        if ($itemPacketIds === [] || ! Schema::hasTable('default_packages')) {
            return;
        }

        $defaultPackages = DefaultPackage::query()
            ->whereIn('item_packet_id', $itemPacketIds)
            ->lockForUpdate()
            ->get();

        if ($defaultPackages->isEmpty()) {
            return;
        }

        self::cascadeIngredientsFor($defaultPackages->all());

        DefaultPackage::query()
            ->whereIn('id', $defaultPackages->pluck('id')->all())
            ->delete();
    }

    /**
     * Soft-delete active default packages (and their ingredients if present) for given packet IDs.
     *
     * @param  array<int, int>  $packetIds
     */
    public static function softDeleteForPacketIds(array $packetIds): void
    {
        if ($packetIds === [] || ! Schema::hasTable('default_packages')) {
            return;
        }

        $defaultPackages = DefaultPackage::query()
            ->whereIn('packet_id', $packetIds)
            ->lockForUpdate()
            ->get();

        if ($defaultPackages->isEmpty()) {
            return;
        }

        self::cascadeIngredientsFor($defaultPackages->all());

        DefaultPackage::query()
            ->whereIn('id', $defaultPackages->pluck('id')->all())
            ->delete();
    }

    /**
     * @param  iterable<int, DefaultPackage>  $defaultPackages
     */
    private static function cascadeIngredientsFor(iterable $defaultPackages): void
    {
        if (! class_exists('App\\Models\\Ingredient') || ! Schema::hasTable('ingredients')) {
            return;
        }

        foreach ($defaultPackages as $defaultPackage) {
            if (method_exists($defaultPackage, 'ingredients')) {
                $defaultPackage->ingredients()->delete();
            }
        }
    }

    private function query(Request $request): QueryBuilder
    {
        $query = IndexQuery::make(DefaultPackage::class, $request)
            ->allowedFilters([
                AllowedFilter::callback('brand_name', function (Builder $query, mixed $value): void {
                    if (is_array($value)) {
                        return;
                    }

                    $escaped = IndexQuery::escapeLike($value);
                    if ($escaped === null) {
                        return;
                    }

                    IndexQuery::whereLike($query, 'brand_name', $escaped);
                }),
                AllowedFilter::callback('search', function (Builder $query, mixed $value): void {
                    if (is_array($value)) {
                        return;
                    }

                    $escaped = IndexQuery::escapeLike($value);
                    if ($escaped === null) {
                        return;
                    }

                    $query->where(function (Builder $searchQuery) use ($escaped): void {
                        IndexQuery::whereLike($searchQuery, 'brand_name', $escaped);
                        $searchQuery->orWhereHas(
                            'packet',
                            fn (Builder $q) => IndexQuery::whereLike($q, 'name', $escaped)
                        );
                        $searchQuery->orWhereHas(
                            'company',
                            fn (Builder $q) => IndexQuery::whereLike($q, 'name', $escaped)
                        );
                        $searchQuery->orWhereHas(
                            'packetVendor',
                            fn (Builder $q) => IndexQuery::whereLike($q, 'name', $escaped)
                        );
                        $searchQuery->orWhereHas(
                            'packetCategory',
                            fn (Builder $q) => IndexQuery::whereLike($q, 'name', $escaped)
                        );
                    });
                }),
                AllowedFilter::exact('company_owner_id'),
                AllowedFilter::exact('company_id'),
                AllowedFilter::exact('packet_vendor_id'),
                IndexQuery::nullableBooleanFilter('has_company', 'company_id'),
                IndexQuery::nullableBooleanFilter('has_packet_vendor', 'packet_vendor_id'),
                AllowedFilter::callback('owner_type', function (Builder $query, mixed $value): void {
                    if (is_array($value)) {
                        return;
                    }

                    $normalized = strtolower(trim((string) $value));
                    if ($normalized === 'company') {
                        $query->whereNotNull('company_id');
                    } elseif (in_array($normalized, ['packet_vendor', 'vendor'], true)) {
                        $query->whereNotNull('packet_vendor_id');
                    }
                }),
                AllowedFilter::exact('packet_category_id'),
                AllowedFilter::exact('packet_id'),
                AllowedFilter::exact('item_packet_id'),
                AllowedFilter::callback('min_price', function (Builder $query, mixed $value): void {
                    if (is_array($value)) {
                        return;
                    }

                    $trimmed = trim((string) $value);
                    if ($trimmed === '' || ! is_numeric($trimmed)) {
                        return;
                    }

                    $query->where('price', '>=', round((float) $trimmed, 2));
                }),
                AllowedFilter::callback('max_price', function (Builder $query, mixed $value): void {
                    if (is_array($value)) {
                        return;
                    }

                    $trimmed = trim((string) $value);
                    if ($trimmed === '' || ! is_numeric($trimmed)) {
                        return;
                    }

                    $query->where('price', '<=', round((float) $trimmed, 2));
                }),
            ])
            ->allowedSorts(['id', 'company_owner_id', 'brand_name', 'company_id', 'packet_vendor_id', 'packet_id', 'price', 'weight', 'created_at'])
            ->defaultSort('brand_name', 'id');

        $availableIncludes = array_values(array_filter([
            'companyOwner',
            'company',
            'packetVendor',
            'packetCategory',
            'packet',
            'packet.itemPackets',
            'itemPacket',
            'itemPacket.packet',
            'itemPacket.item',
            class_exists('App\\Models\\Ingredient') ? 'ingredients' : null,
            class_exists('App\\Models\\Ingredient') ? 'ingredients.item' : null,
        ]));

        $query->allowedIncludes($availableIncludes);

        return $query;
    }

    private function assertActiveParents(
        ?int $companyId,
        ?int $packetVendorId,
        int $packetCategoryId,
        ?int $packetId,
        ?int $itemPacketId
    ): int {
        ExclusiveOwner::assertActiveOwner($companyId, $packetVendorId);

        if ($packetId === null && $itemPacketId === null) {
            throw ValidationException::withMessages([
                'item_packet_id' => ['Paket atau item paket wajib dipilih.'],
            ]);
        }

        if (! PacketCategory::query()->whereNull('deleted_at')->sharedLock()->whereKey($packetCategoryId)->exists()) {
            throw ValidationException::withMessages([
                'packet_category_id' => ['The selected packet category is invalid or has been deleted.'],
            ]);
        }

        if ($packetId !== null && ! Packet::query()->whereNull('deleted_at')->sharedLock()->whereKey($packetId)->exists()) {
            throw ValidationException::withMessages([
                'packet_id' => ['The selected packet is invalid or has been deleted.'],
            ]);
        }

        $derivedPacketId = $packetId;
        if ($itemPacketId !== null) {
            $itemPacket = ItemPacket::query()->whereNull('deleted_at')->sharedLock()->find($itemPacketId);
            if ($itemPacket === null) {
                throw ValidationException::withMessages([
                    'item_packet_id' => ['The selected item packet is invalid or has been deleted.'],
                ]);
            }

            if ($derivedPacketId === null) {
                $derivedPacketId = (int) $itemPacket->packet_id;
            }
        }

        if ($derivedPacketId === null) {
            throw ValidationException::withMessages([
                'packet_id' => ['Paket atau item paket wajib dipilih.'],
            ]);
        }

        return $derivedPacketId;
    }

    private function assertCombinationUnique(
        ?int $companyOwnerId,
        string $brandName,
        ?int $companyId,
        ?int $packetVendorId,
        int $packetCategoryId,
        ?int $packetId,
        ?int $itemPacketId,
        mixed $ignoreKey = null
    ): void {
        $baseScope = [
            ...CompanyOwnerScope::scopeFilters($companyOwnerId),
            ...ExclusiveOwner::scopeFilters($companyId, $packetVendorId),
            'packet_category_id' => $packetCategoryId,
        ];

        if ($itemPacketId !== null) {
            WriteGuard::assertUniqueActive(
                DefaultPackage::query(),
                'brand_name',
                $brandName,
                [...$baseScope, 'item_packet_id' => $itemPacketId],
                'brand_name',
                'Paket default dengan kombinasi merek, pemilik, kategori, dan item paket yang sama sudah terdaftar.',
                $ignoreKey,
                true
            );
        }

        if ($packetId !== null) {
            WriteGuard::assertUniqueActive(
                DefaultPackage::query(),
                'brand_name',
                $brandName,
                [...$baseScope, 'packet_id' => $packetId],
                'brand_name',
                'Paket default dengan kombinasi merek, pemilik, kategori, dan item paket yang sama sudah terdaftar.',
                $ignoreKey,
                true
            );
        }
    }

    public function forgetDependentCaches(?int $ownerId = null): void
    {
        CompanyOwnerScope::forgetListCache(self::CACHE_KEY_LIST, $ownerId);
        Cache::forget(CpoService::CACHE_KEY);
        CompanyOwnerScope::forgetListCache(PacketVendorService::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(PacketCategoryService::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(PacketService::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(ItemPacketService::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(self::CACHE_KEY_INGREDIENTS_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache('erp_foodlab:cmo:payment_packets:list', $ownerId);
        CompanyOwnerScope::forgetListCache('erp_foodlab:cmo:payment_packet_invoices:list', $ownerId);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function saveWizard(array $attributes, ?DefaultPackage $existing = null): DefaultPackage
    {
        $defaultPackage = $this->saveDefaultPackageWizardAction->execute($attributes, $existing);
        $this->forgetDependentCaches(
            $defaultPackage->company_owner_id !== null ? (int) $defaultPackage->company_owner_id : null
        );

        return $defaultPackage;
    }
}
