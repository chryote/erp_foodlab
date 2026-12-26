<?php

namespace App\Modules\CMO\Services;

use App\Models\Expedition;
use App\Support\CompanyAccessGuard;
use App\Support\CompanyOwnerScope;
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

class ExpeditionService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cmo:expeditions:list';

    private const CACHE_KEY_PAYMENT_PACKETS_LIST = 'erp_foodlab:cmo:payment_packets:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = ['companyOwner'];

    /**
     * @return LengthAwarePaginator|Collection<int, Expedition>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations($this->query($request), $request, self::RELATIONS);

        $ownerId = CompanyOwnerScope::applyListFilter($query->getEloquentBuilder(), $request, allowNull: true);

        if (IndexQuery::isPaginated($request)) {
            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            /** @var Collection<int, Expedition> $cached */
            $cached = Cache::remember(
                CompanyOwnerScope::listCacheKey(self::CACHE_KEY_LIST, $ownerId),
                60,
                fn () => $query->get()
            );

            return CompanyAccessGuard::filterCollection(
                $cached,
                static fn (Expedition $exp): ?int => $exp->company_owner_id !== null ? (int) $exp->company_owner_id : null,
                allowNull: true
            );
        }

        return $query->get();
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createExpedition(array $attributes): Expedition
    {
        $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';
        $attributes['delivery_fee'] = round((float) ($attributes['delivery_fee'] ?? 0), 2);

        $companyOwnerId = CompanyOwnerScope::resolveId($attributes);
        if ($companyOwnerId !== null) {
            $attributes['company_owner_id'] = $companyOwnerId;
        }

        $expedition = DB::transaction(function () use ($attributes, $companyOwnerId): Expedition {
            CompanyOwnerScope::assertActiveOwner($companyOwnerId);
            $this->assertNameUnique($companyOwnerId, $attributes['name']);

            return Expedition::query()->create($attributes);
        });

        $this->forgetDependentCaches($companyOwnerId);

        return $expedition->load(self::RELATIONS);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateExpedition(Expedition $expedition, array $attributes): Expedition
    {
        if (array_key_exists('name', $attributes)) {
            $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';
        }

        if (array_key_exists('delivery_fee', $attributes)) {
            $attributes['delivery_fee'] = round((float) $attributes['delivery_fee'], 2);
        }

        $oldOwnerId = $expedition->company_owner_id !== null ? (int) $expedition->company_owner_id : null;
        CompanyAccessGuard::assertCanAccess($oldOwnerId, allowNull: true);

        $updated = DB::transaction(function () use ($expedition, $attributes): Expedition {
            $locked = Expedition::query()->lockForUpdate()->findOrFail($expedition->getKey());

            $lockedOwnerId = $locked->company_owner_id !== null ? (int) $locked->company_owner_id : null;
            $targetOwnerId = CompanyOwnerScope::resolveId($attributes, $locked);
            if ($targetOwnerId !== null && array_key_exists('company_owner_id', $attributes)) {
                $attributes['company_owner_id'] = $targetOwnerId;
            }

            if (
                $targetOwnerId !== $lockedOwnerId
                && class_exists('App\\Models\\PaymentPacket')
                && Schema::hasTable('payment_packets')
                && method_exists($locked, 'paymentPackets')
                && $locked->paymentPackets()->whereNull('deleted_at')->sharedLock()->exists()
            ) {
                throw ValidationException::withMessages([
                    'company_owner_id' => ['Tidak dapat memindahkan kepemilikan ekspedisi yang masih memiliki paket pembayaran aktif.'],
                ]);
            }

            CompanyOwnerScope::assertActiveOwner($targetOwnerId);
            $targetName = (string) ($attributes['name'] ?? $locked->name);
            $this->assertNameUnique($targetOwnerId, $targetName, $locked->getKey());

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

    public function deleteExpedition(Expedition $expedition): void
    {
        CompanyAccessGuard::assertCanAccess(
            $expedition->company_owner_id !== null ? (int) $expedition->company_owner_id : null,
            allowNull: true
        );

        $ownerId = DB::transaction(function () use ($expedition): ?int {
            $locked = Expedition::query()->lockForUpdate()->findOrFail($expedition->getKey());

            if (
                class_exists('App\\Models\\PaymentPacket')
                && Schema::hasTable('payment_packets')
                && method_exists($locked, 'paymentPackets')
                && $locked->paymentPackets()->whereNull('deleted_at')->lockForUpdate()->exists()
            ) {
                throw ValidationException::withMessages([
                    'expedition' => ['Ekspedisi masih digunakan oleh paket pembayaran aktif.'],
                ]);
            }

            ExpeditionDeliveryFeeService::softDeleteForExpeditionIds([(int) $locked->getKey()]);
            $ownerId = $locked->company_owner_id !== null ? (int) $locked->company_owner_id : null;
            $locked->delete();

            return $ownerId;
        });

        $this->forgetDependentCaches($ownerId);
    }

    private function query(Request $request): QueryBuilder
    {
        $query = IndexQuery::make(Expedition::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('company_owner_id'),
                AllowedFilter::callback('name', function (Builder $query, mixed $value): void {
                    if (is_array($value)) {
                        return;
                    }

                    $escaped = IndexQuery::escapeLike($value);
                    if ($escaped === null) {
                        return;
                    }

                    IndexQuery::whereLike($query, 'name', $escaped);
                }),
                AllowedFilter::callback('search', function (Builder $query, mixed $value) use ($request): void {
                    IndexQuery::applySearch($query, $value, function (Builder $searchQuery, string $escaped): void {
                        IndexQuery::whereLike($searchQuery, 'name', $escaped);
                    }, request: $request);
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
            ])
            ->allowedSorts(['id', 'company_owner_id', 'name', 'delivery_fee', 'created_at', 'updated_at'])
            ->defaultSort('name', 'id');

        $availableIncludes = array_values(array_filter([
            'companyOwner',
            class_exists('App\\Models\\ExpeditionDeliveryFee') ? 'deliveryFees' : null,
            class_exists('App\\Models\\PaymentPacket') ? 'paymentPackets' : null,
        ]));

        if ($availableIncludes !== []) {
            $query->allowedIncludes($availableIncludes);
        }

        return $query;
    }

    private function assertNameUnique(?int $companyOwnerId, string $name, mixed $ignoreKey = null): void
    {
        WriteGuard::assertUniqueActive(
            Expedition::query(),
            'name',
            $name,
            CompanyOwnerScope::scopeFilters($companyOwnerId),
            'name',
            'Ekspedisi dengan nama yang sama sudah terdaftar.',
            $ignoreKey,
            true
        );
    }

    private function forgetDependentCaches(?int $ownerId = null): void
    {
        CompanyOwnerScope::forgetListCache(self::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(ExpeditionDeliveryFeeService::CACHE_KEY_LIST, $ownerId);
        Cache::forget(CmoService::CACHE_KEY);
        CompanyOwnerScope::forgetListCache(self::CACHE_KEY_PAYMENT_PACKETS_LIST, $ownerId);
    }
}
