<?php

namespace App\Modules\CMO\Services;

use App\Models\Expedition;
use App\Models\ExpeditionDeliveryFee;
use App\Models\KabupatenKota;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketItem;
use App\Models\Provinsi;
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

class ExpeditionDeliveryFeeService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cmo:expedition_delivery_fees:list';

    private const CACHE_KEY_EXPEDITIONS_LIST = 'erp_foodlab:cmo:expeditions:list';

    private const CACHE_KEY_PAYMENT_PACKETS_LIST = 'erp_foodlab:cmo:payment_packets:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = ['expedition', 'provinsi', 'kabupatenKota'];

    /**
     * @return LengthAwarePaginator|Collection<int, ExpeditionDeliveryFee>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations($this->query($request), $request, self::RELATIONS);

        $activeCompanyId = active_company_id();
        if ($activeCompanyId !== null) {
            $query->getEloquentBuilder()->whereHas('expedition', static function (Builder $expQuery) use ($activeCompanyId): void {
                $expQuery->where('company_owner_id', $activeCompanyId);
            });
        } elseif ($request->boolean('active_company')) {
            $query->getEloquentBuilder()->whereRaw('1 = 0');
        } else {
            CompanyAccessGuard::scopeQuery($query->getEloquentBuilder(), 'expedition.company_owner_id', allowNull: true);
        }

        if (IndexQuery::isPaginated($request)) {
            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            /** @var Collection<int, ExpeditionDeliveryFee> $cached */
            $cached = Cache::remember(
                CompanyOwnerScope::listCacheKey(self::CACHE_KEY_LIST, $activeCompanyId),
                60,
                fn () => $query->get()
            );

            return CompanyAccessGuard::filterCollection(
                $cached,
                static fn (ExpeditionDeliveryFee $fee): ?int => $fee->expedition?->company_owner_id !== null
                    ? (int) $fee->expedition->company_owner_id
                    : null,
                allowNull: true
            );
        }

        return $query->get();
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createDeliveryFee(array $attributes): ExpeditionDeliveryFee
    {
        $attributes = $this->normalizeAttributes($attributes);

        ['fee' => $fee, 'owner_id' => $ownerId] = DB::transaction(function () use ($attributes): array {
            $expedition = $this->assertActiveParents(
                (int) $attributes['expedition_id'],
                (int) $attributes['provinsi_id'],
                $attributes['kabupaten_kota_id'] ?? null,
            );

            $this->assertWeightRangeAndUnique(
                (int) $attributes['expedition_id'],
                (int) $attributes['provinsi_id'],
                $attributes['kabupaten_kota_id'] ?? null,
                (float) $attributes['min_weight'],
                $attributes['max_weight'] ?? null,
            );

            $created = ExpeditionDeliveryFee::query()->create($attributes);

            return [
                'fee' => $created,
                'owner_id' => $expedition->company_owner_id !== null ? (int) $expedition->company_owner_id : null,
            ];
        });

        $this->forgetDependentCaches($ownerId);

        return $fee->load(self::RELATIONS);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateDeliveryFee(ExpeditionDeliveryFee $deliveryFee, array $attributes): ExpeditionDeliveryFee
    {
        $attributes = $this->normalizeAttributes($attributes);

        ['fee' => $updated, 'old_owner_id' => $oldOwnerId, 'new_owner_id' => $newOwnerId] = DB::transaction(
            function () use ($deliveryFee, $attributes): array {
                $locked = ExpeditionDeliveryFee::query()->lockForUpdate()->findOrFail($deliveryFee->getKey());
                $oldExpedition = Expedition::query()->withTrashed()->find($locked->expedition_id);
                $oldOwnerId = $oldExpedition?->company_owner_id !== null ? (int) $oldExpedition->company_owner_id : null;
                CompanyAccessGuard::assertCanAccess($oldOwnerId, allowNull: true);

                $targetExpeditionId = (int) ($attributes['expedition_id'] ?? $locked->expedition_id);
                $targetProvinsiId = (int) ($attributes['provinsi_id'] ?? $locked->provinsi_id);
                $targetKabupatenId = array_key_exists('kabupaten_kota_id', $attributes)
                    ? $attributes['kabupaten_kota_id']
                    : ($locked->kabupaten_kota_id !== null ? (int) $locked->kabupaten_kota_id : null);
                $targetMinWeight = (float) ($attributes['min_weight'] ?? $locked->min_weight);
                $targetMaxWeight = array_key_exists('max_weight', $attributes)
                    ? $attributes['max_weight']
                    : ($locked->max_weight !== null ? (float) $locked->max_weight : null);

                $expedition = $this->assertActiveParents(
                    $targetExpeditionId,
                    $targetProvinsiId,
                    $targetKabupatenId,
                );

                $this->assertWeightRangeAndUnique(
                    $targetExpeditionId,
                    $targetProvinsiId,
                    $targetKabupatenId,
                    $targetMinWeight,
                    $targetMaxWeight,
                    $locked->getKey()
                );

                $locked->update($attributes);

                return [
                    'fee' => $locked,
                    'old_owner_id' => $oldOwnerId,
                    'new_owner_id' => $expedition->company_owner_id !== null ? (int) $expedition->company_owner_id : null,
                ];
            }
        );

        $this->forgetDependentCaches($oldOwnerId);
        if ($newOwnerId !== $oldOwnerId) {
            $this->forgetDependentCaches($newOwnerId);
        }

        return $updated->refresh()->load(self::RELATIONS);
    }

    public function deleteDeliveryFee(ExpeditionDeliveryFee $deliveryFee): void
    {
        $ownerId = DB::transaction(function () use ($deliveryFee): ?int {
            $locked = ExpeditionDeliveryFee::query()->lockForUpdate()->findOrFail($deliveryFee->getKey());
            $expedition = Expedition::query()->withTrashed()->find($locked->expedition_id);
            $ownerId = $expedition?->company_owner_id !== null ? (int) $expedition->company_owner_id : null;
            CompanyAccessGuard::assertCanAccess($ownerId, allowNull: true);

            $locked->delete();

            return $ownerId;
        });

        $this->forgetDependentCaches($ownerId);
    }

    /**
     * Resolve the delivery fee for a single expedition, destination, and package weight (kg).
     *
     * Priority:
     * 1. Exact (expedition_id, provinsi_id, kabupaten_kota_id) matching weight bracket.
     * 2. Province fallback (expedition_id, provinsi_id, kabupaten_kota_id IS NULL) matching weight bracket.
     * 3. Deprecated expeditions.delivery_fee fallback.
     *
     * @return array{delivery_fee: float, estimasi: ?string, expedition_delivery_fee_id: ?int, matched_scope: string}
     */
    public function resolveDeliveryFee(
        int $expeditionId,
        int $provinsiId,
        ?int $kabupatenKotaId,
        float $weight,
        ?Expedition $loadedExpedition = null
    ): array {
        $normalizedWeight = max(0.0, round($weight, 2));

        if (Schema::hasTable('expedition_delivery_fees')) {
            if ($kabupatenKotaId !== null) {
                $exactMatch = $this->findMatchingFeeQuery($expeditionId, $provinsiId, $normalizedWeight)
                    ->where('kabupaten_kota_id', $kabupatenKotaId)
                    ->first();

                if ($exactMatch !== null) {
                    return [
                        'delivery_fee' => round((float) $exactMatch->delivery_fee, 2),
                        'estimasi' => $exactMatch->estimasi,
                        'expedition_delivery_fee_id' => (int) $exactMatch->id,
                        'matched_scope' => 'kabupaten_kota',
                    ];
                }
            }

            $provinceMatch = $this->findMatchingFeeQuery($expeditionId, $provinsiId, $normalizedWeight)
                ->whereNull('kabupaten_kota_id')
                ->first();

            if ($provinceMatch !== null) {
                return [
                    'delivery_fee' => round((float) $provinceMatch->delivery_fee, 2),
                    'estimasi' => $provinceMatch->estimasi,
                    'expedition_delivery_fee_id' => (int) $provinceMatch->id,
                    'matched_scope' => 'provinsi',
                ];
            }
        }

        $fallbackFee = $loadedExpedition !== null
            ? (float) ($loadedExpedition->delivery_fee ?? 0)
            : (float) (Expedition::query()->whereNull('deleted_at')->whereKey($expeditionId)->value('delivery_fee') ?? 0);

        return [
            'delivery_fee' => round(max(0.0, $fallbackFee), 2),
            'estimasi' => null,
            'expedition_delivery_fee_id' => null,
            'matched_scope' => 'expedition_fallback',
        ];
    }

    /**
     * Resolve total weight (kg) for a payment packet.
     * Reorder packets sum active item weights (quantity * item.weight); regular packets use defaultPackage.weight.
     */
    public function resolvePacketWeight(PaymentPacket $packet): float
    {
        if (! (bool) $packet->is_reorder) {
            return max(0.0, round((float) ($packet->defaultPackage?->weight ?? 0), 2));
        }

        if ($packet->relationLoaded('items')) {
            $allItemsLoaded = $packet->items->every(
                fn (PaymentPacketItem $line): bool => $line->relationLoaded('item')
            );

            if ($allItemsLoaded) {
                $totalWeight = $packet->items->sum(function (PaymentPacketItem $line): float {
                    if ($line->deleted_at !== null || $line->item === null || $line->item->deleted_at !== null) {
                        return 0.0;
                    }

                    return ((int) $line->quantity) * ((float) ($line->item->weight ?? 0));
                });

                return max(0.0, round((float) $totalWeight, 2));
            }
        }

        $totalWeight = (float) PaymentPacketItem::query()
            ->join('items', 'items.id', '=', 'payment_packet_items.item_id')
            ->where('payment_packet_items.payment_packet_id', $packet->getKey())
            ->whereNull('payment_packet_items.deleted_at')
            ->whereNull('items.deleted_at')
            ->selectRaw('COALESCE(SUM(payment_packet_items.quantity * items.weight), 0) as total_weight')
            ->value('total_weight');

        return max(0.0, round($totalWeight, 2));
    }

    /**
     * Resolve the delivery fee for a payment packet based on its destination and effective weight.
     *
     * @return array{delivery_fee: float, estimasi: ?string, expedition_delivery_fee_id: ?int, matched_scope: string}
     */
    public function resolveDeliveryFeeForPacket(PaymentPacket $packet): array
    {
        if ($packet->expedition_id === null) {
            return [
                'delivery_fee' => 0.0,
                'estimasi' => null,
                'expedition_delivery_fee_id' => null,
                'matched_scope' => 'expedition_fallback',
            ];
        }

        return $this->resolveDeliveryFee(
            (int) $packet->expedition_id,
            (int) $packet->provinsi_id,
            $packet->kabupaten_kota_id !== null ? (int) $packet->kabupaten_kota_id : null,
            $this->resolvePacketWeight($packet),
            $packet->expedition
        );
    }

    /**
     * Resolve delivery fee quotes across all active expeditions for the given destination & weight in 2 queries.
     *
     * @return list<array{expedition_id: int, expedition_name: string, delivery_fee: float, estimasi: ?string, expedition_delivery_fee_id: ?int, matched_scope: string, weight: float, provinsi_id: int, kabupaten_kota_id: ?int}>
     */
    public function quoteForExpeditions(
        int $provinsiId,
        ?int $kabupatenKotaId,
        float $weight,
        ?int $companyOwnerId = null
    ): array {
        $normalizedWeight = max(0.0, round($weight, 2));
        $effectiveOwnerId = $companyOwnerId ?? active_company_id();
        if ($effectiveOwnerId !== null) {
            CompanyAccessGuard::assertCanAccess($effectiveOwnerId, allowNull: true);
        }

        $expeditionsQuery = Expedition::query()
            ->whereNull('deleted_at')
            ->when($effectiveOwnerId !== null, fn (Builder $q) => $q->where('company_owner_id', $effectiveOwnerId));
        if ($effectiveOwnerId === null) {
            CompanyAccessGuard::scopeQuery($expeditionsQuery, 'company_owner_id', allowNull: true);
        }

        $expeditions = $expeditionsQuery
            ->orderBy('name')
            ->orderBy('id')
            ->get(['id', 'company_owner_id', 'name', 'delivery_fee']);

        if ($expeditions->isEmpty()) {
            return [];
        }

        $expeditionIds = $expeditions->pluck('id')->all();

        $matchingFees = Schema::hasTable('expedition_delivery_fees')
            ? ExpeditionDeliveryFee::query()
                ->whereNull('deleted_at')
                ->whereIn('expedition_id', $expeditionIds)
                ->where('provinsi_id', $provinsiId)
                ->where(function (Builder $q) use ($kabupatenKotaId): void {
                    $q->whereNull('kabupaten_kota_id');
                    if ($kabupatenKotaId !== null) {
                        $q->orWhere('kabupaten_kota_id', $kabupatenKotaId);
                    }
                })
                ->where('min_weight', '<=', $normalizedWeight)
                ->where(function (Builder $q) use ($normalizedWeight): void {
                    $q->whereNull('max_weight')->orWhere('max_weight', '>=', $normalizedWeight);
                })
                ->orderBy('min_weight')
                ->orderBy('id')
                ->get()
                ->groupBy('expedition_id')
            : collect();

        $quotes = [];

        foreach ($expeditions as $expedition) {
            $candidates = $matchingFees->get($expedition->id, collect());

            /** @var ExpeditionDeliveryFee|null $kabMatch */
            $kabMatch = $kabupatenKotaId !== null
                ? $candidates->first(fn (ExpeditionDeliveryFee $fee): bool => $fee->kabupaten_kota_id !== null && (int) $fee->kabupaten_kota_id === $kabupatenKotaId)
                : null;

            /** @var ExpeditionDeliveryFee|null $provMatch */
            $provMatch = $candidates->first(fn (ExpeditionDeliveryFee $fee): bool => $fee->kabupaten_kota_id === null);

            $matched = $kabMatch ?? $provMatch;

            if ($matched !== null) {
                $quotes[] = [
                    'expedition_id' => (int) $expedition->id,
                    'expedition_name' => $expedition->name,
                    'delivery_fee' => round((float) $matched->delivery_fee, 2),
                    'estimasi' => $matched->estimasi,
                    'expedition_delivery_fee_id' => (int) $matched->id,
                    'matched_scope' => $kabMatch !== null ? 'kabupaten_kota' : 'provinsi',
                    'weight' => $normalizedWeight,
                    'provinsi_id' => $provinsiId,
                    'kabupaten_kota_id' => $kabupatenKotaId,
                ];
            } else {
                $quotes[] = [
                    'expedition_id' => (int) $expedition->id,
                    'expedition_name' => $expedition->name,
                    'delivery_fee' => round(max(0.0, (float) ($expedition->delivery_fee ?? 0)), 2),
                    'estimasi' => null,
                    'expedition_delivery_fee_id' => null,
                    'matched_scope' => 'expedition_fallback',
                    'weight' => $normalizedWeight,
                    'provinsi_id' => $provinsiId,
                    'kabupaten_kota_id' => $kabupatenKotaId,
                ];
            }
        }

        return $quotes;
    }

    /**
     * Soft-delete active delivery fees for given expedition IDs.
     *
     * @param  array<int, int>  $expeditionIds
     */
    public static function softDeleteForExpeditionIds(array $expeditionIds): void
    {
        if ($expeditionIds === [] || ! Schema::hasTable('expedition_delivery_fees')) {
            return;
        }

        ExpeditionDeliveryFee::query()
            ->whereIn('expedition_id', $expeditionIds)
            ->lockForUpdate()
            ->delete();
    }

    private function findMatchingFeeQuery(int $expeditionId, int $provinsiId, float $weight): Builder
    {
        return ExpeditionDeliveryFee::query()
            ->whereNull('deleted_at')
            ->where('expedition_id', $expeditionId)
            ->where('provinsi_id', $provinsiId)
            ->where('min_weight', '<=', $weight)
            ->where(function (Builder $q) use ($weight): void {
                $q->whereNull('max_weight')->orWhere('max_weight', '>=', $weight);
            })
            ->orderBy('min_weight')
            ->orderBy('id');
    }

    private function query(Request $request): QueryBuilder
    {
        $query = IndexQuery::make(ExpeditionDeliveryFee::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('expedition_id'),
                AllowedFilter::exact('provinsi_id'),
                AllowedFilter::exact('kabupaten_kota_id'),
                AllowedFilter::callback('company_owner_id', function (Builder $query, mixed $value): void {
                    if (is_array($value) || ! is_numeric($value)) {
                        return;
                    }

                    $ownerId = (int) $value;
                    $query->whereHas('expedition', static function (Builder $expQuery) use ($ownerId): void {
                        $expQuery->where('company_owner_id', $ownerId);
                    });
                }),
                AllowedFilter::callback('weight', function (Builder $query, mixed $value): void {
                    if (is_array($value)) {
                        return;
                    }

                    $trimmed = trim((string) $value);
                    if ($trimmed === '' || ! is_numeric($trimmed)) {
                        return;
                    }

                    $weight = max(0.0, round((float) $trimmed, 2));
                    $query->where('min_weight', '<=', $weight)
                        ->where(function (Builder $q) use ($weight): void {
                            $q->whereNull('max_weight')->orWhere('max_weight', '>=', $weight);
                        });
                }),
                AllowedFilter::callback('min_delivery_fee', function (Builder $query, mixed $value): void {
                    if (is_array($value)) {
                        return;
                    }

                    $trimmed = trim((string) $value);
                    if ($trimmed === '' || ! is_numeric($trimmed)) {
                        return;
                    }

                    $query->where('delivery_fee', '>=', round((float) $trimmed, 2));
                }),
                AllowedFilter::callback('max_delivery_fee', function (Builder $query, mixed $value): void {
                    if (is_array($value)) {
                        return;
                    }

                    $trimmed = trim((string) $value);
                    if ($trimmed === '' || ! is_numeric($trimmed)) {
                        return;
                    }

                    $query->where('delivery_fee', '<=', round((float) $trimmed, 2));
                }),
                AllowedFilter::callback('search', function (Builder $query, mixed $value) use ($request): void {
                    IndexQuery::applySearch($query, $value, function (Builder $searchQuery, string $escaped): void {
                        $searchQuery->where(function (Builder $likeQuery) use ($escaped): void {
                            IndexQuery::whereLike($likeQuery, 'estimasi', $escaped);
                            $likeQuery->orWhereHas('provinsi', fn (Builder $q) => IndexQuery::whereLike($q, 'name', $escaped));
                            $likeQuery->orWhereHas('kabupatenKota', fn (Builder $q) => IndexQuery::whereLike($q, 'name', $escaped));
                            $likeQuery->orWhereHas('expedition', fn (Builder $q) => IndexQuery::whereLike($q, 'name', $escaped));
                        });
                    }, request: $request);
                }),
            ])
            ->allowedSorts([
                'id',
                'expedition_id',
                'provinsi_id',
                'kabupaten_kota_id',
                'min_weight',
                'max_weight',
                'delivery_fee',
                'created_at',
                'updated_at',
            ])
            ->defaultSort('provinsi_id', 'kabupaten_kota_id', 'min_weight', 'id');

        $query->allowedIncludes([
            'expedition',
            'expedition.companyOwner',
            'provinsi',
            'kabupatenKota',
        ]);

        return $query;
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function normalizeAttributes(array $attributes): array
    {
        foreach (['expedition_id', 'provinsi_id'] as $intField) {
            if (array_key_exists($intField, $attributes) && $attributes[$intField] !== null) {
                $attributes[$intField] = (int) $attributes[$intField];
            }
        }

        if (array_key_exists('kabupaten_kota_id', $attributes)) {
            $attributes['kabupaten_kota_id'] = $attributes['kabupaten_kota_id'] !== null && $attributes['kabupaten_kota_id'] !== ''
                ? (int) $attributes['kabupaten_kota_id']
                : null;
        }

        if (array_key_exists('min_weight', $attributes) && $attributes['min_weight'] !== null) {
            $attributes['min_weight'] = round((float) $attributes['min_weight'], 2);
        }

        if (array_key_exists('max_weight', $attributes)) {
            $attributes['max_weight'] = $attributes['max_weight'] !== null && $attributes['max_weight'] !== ''
                ? round((float) $attributes['max_weight'], 2)
                : null;
        }

        if (array_key_exists('delivery_fee', $attributes) && $attributes['delivery_fee'] !== null) {
            $attributes['delivery_fee'] = round((float) $attributes['delivery_fee'], 2);
        }

        if (array_key_exists('estimasi', $attributes)) {
            $attributes['estimasi'] = $attributes['estimasi'] !== null
                ? InputNormalizer::nullableText((string) $attributes['estimasi'])
                : null;
        }

        return $attributes;
    }

    private function assertActiveParents(int $expeditionId, int $provinsiId, ?int $kabupatenKotaId): Expedition
    {
        $expedition = Expedition::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->find($expeditionId);

        if ($expedition === null) {
            throw ValidationException::withMessages([
                'expedition_id' => ['The selected expedition is invalid or has been deleted.'],
            ]);
        }

        CompanyAccessGuard::assertCanAccess(
            $expedition->company_owner_id !== null ? (int) $expedition->company_owner_id : null,
            allowNull: true
        );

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

        if ($kabupatenKotaId !== null) {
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
        }

        return $expedition;
    }

    private function assertWeightRangeAndUnique(
        int $expeditionId,
        int $provinsiId,
        ?int $kabupatenKotaId,
        float $minWeight,
        ?float $maxWeight,
        mixed $ignoreKey = null
    ): void {
        if ($maxWeight !== null && $maxWeight <= $minWeight) {
            throw ValidationException::withMessages([
                'max_weight' => ['Berat maksimal harus lebih besar dari berat minimal.'],
            ]);
        }

        $duplicateQuery = ExpeditionDeliveryFee::query()
            ->whereNull('deleted_at')
            ->where('expedition_id', $expeditionId)
            ->where('provinsi_id', $provinsiId)
            ->where('min_weight', $minWeight)
            ->sharedLock();

        if ($kabupatenKotaId === null) {
            $duplicateQuery->whereNull('kabupaten_kota_id');
        } else {
            $duplicateQuery->where('kabupaten_kota_id', $kabupatenKotaId);
        }

        if ($maxWeight === null) {
            $duplicateQuery->whereNull('max_weight');
        } else {
            $duplicateQuery->where('max_weight', $maxWeight);
        }

        if ($ignoreKey !== null) {
            $duplicateQuery->whereKeyNot($ignoreKey);
        }

        if ($duplicateQuery->exists()) {
            throw ValidationException::withMessages([
                'min_weight' => ['Tarif ongkir untuk ekspedisi, wilayah, dan rentang berat tersebut sudah terdaftar.'],
            ]);
        }
    }

    private function forgetDependentCaches(?int $ownerId = null): void
    {
        CompanyOwnerScope::forgetListCache(self::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(self::CACHE_KEY_EXPEDITIONS_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(self::CACHE_KEY_PAYMENT_PACKETS_LIST, $ownerId);
        Cache::forget(CmoService::CACHE_KEY);
    }
}
