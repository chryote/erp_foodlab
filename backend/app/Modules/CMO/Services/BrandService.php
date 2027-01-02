<?php

namespace App\Modules\CMO\Services;

use App\Models\Brand;
use App\Models\Outlet;
use App\Modules\CFO\Services\OutletService;
use App\Services\PosSyncService;
use App\Support\IndexQuery;
use App\Support\InputNormalizer;
use App\Support\WriteGuard;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class BrandService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cmo:brands:list';

    public function __construct(
        protected PosSyncService $posSyncService,
    ) {}

    /**
     * @return LengthAwarePaginator|Collection<int, Brand>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = $this->query($request);

        if (IndexQuery::isPaginated($request)) {
            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            return Cache::remember(self::CACHE_KEY_LIST, 60, fn () => $query->get());
        }

        return $query->get();
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createBrand(array $attributes): Brand
    {
        $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';

        $brand = DB::transaction(function () use ($attributes): Brand {
            WriteGuard::assertUniqueActive(
                Brand::query(),
                'name',
                (string) $attributes['name'],
                [],
                'name',
                'Brand dengan nama yang sama sudah terdaftar.'
            );

            $created = Brand::query()->create($attributes);
            $this->posSyncService->queueBrand($created);

            return $created;
        });

        $this->forgetDependentCaches();

        return $brand->loadCount('outlets');
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateBrand(Brand $brand, array $attributes): Brand
    {
        if (array_key_exists('name', $attributes)) {
            $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';
        }

        $updated = DB::transaction(function () use ($brand, $attributes): Brand {
            $locked = Brand::query()->lockForUpdate()->findOrFail($brand->getKey());

            $targetName = (string) ($attributes['name'] ?? $locked->name);
            WriteGuard::assertUniqueActive(
                Brand::query(),
                'name',
                $targetName,
                [],
                'name',
                'Brand dengan nama yang sama sudah terdaftar.',
                $locked->getKey()
            );

            $locked->update($attributes);
            $this->posSyncService->queueBrand($locked);

            return $locked;
        });

        $this->forgetDependentCaches();

        return $updated->refresh()->loadCount('outlets');
    }

    public function deleteBrand(Brand $brand): void
    {
        DB::transaction(function () use ($brand): void {
            $locked = Brand::query()->lockForUpdate()->findOrFail($brand->getKey());

            $inUse = Outlet::query()
                ->where('brand_id', $locked->getKey())
                ->whereNull('deleted_at')
                ->sharedLock()
                ->exists();

            if ($inUse) {
                throw ValidationException::withMessages([
                    'brand' => ['Brand tidak dapat dihapus karena masih digunakan oleh outlet aktif.'],
                ]);
            }

            $locked->delete();
            $this->posSyncService->queueBrand($locked);
        });

        $this->forgetDependentCaches();
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(Brand::class, $request)
            ->withCount('outlets')
            ->allowedFilters([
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
            ])
            ->allowedSorts(['id', 'name', 'created_at', 'outlets_count'])
            ->defaultSort('name', 'id');
    }

    private function forgetDependentCaches(): void
    {
        Cache::forget(self::CACHE_KEY_LIST);
        Cache::forget(OutletService::CACHE_KEY_LIST);
        Cache::forget(CmoService::CACHE_KEY);
    }
}
