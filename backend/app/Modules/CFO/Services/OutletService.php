<?php

namespace App\Modules\CFO\Services;

use App\Models\Brand;
use App\Models\Company;
use App\Models\KabupatenKota;
use App\Models\Outlet;
use App\Modules\CMO\Services\BrandService;
use App\Services\PosSyncService;
use App\Support\CompanyAccessGuard;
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

class OutletService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cfo:outlets:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = ['company', 'brand', 'city'];

    public function __construct(
        protected PosSyncService $posSyncService,
    ) {}

    /**
     * @return LengthAwarePaginator|Collection<int, Outlet>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations($this->query($request), $request, self::RELATIONS);

        IndexQuery::applyActiveCompanyFilter($query->getEloquentBuilder(), $request);
        CompanyAccessGuard::scopeQuery($query->getEloquentBuilder());

        if (IndexQuery::isPaginated($request)) {
            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            /** @var Collection<int, Outlet> $cached */
            $cached = Cache::remember(self::CACHE_KEY_LIST, 60, fn () => $query->get());

            return CompanyAccessGuard::filterCollection($cached, static fn (Outlet $outlet): int => (int) $outlet->company_id);
        }

        return $query->get();
    }

    public function getOutlet(Outlet $outlet): Outlet
    {
        CompanyAccessGuard::assertCanAccess((int) $outlet->company_id);

        return $outlet->load(self::RELATIONS);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createOutlet(array $attributes): Outlet
    {
        CompanyAccessGuard::assertCanAccess((int) $attributes['company_id']);

        $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';
        if (array_key_exists('code', $attributes)) {
            $code = $attributes['code'] !== null ? InputNormalizer::nullableText((string) $attributes['code']) : null;
            $attributes['code'] = $code !== null ? strtoupper($code) : null;
        }
        if (array_key_exists('address', $attributes)) {
            $attributes['address'] = $attributes['address'] !== null
                ? InputNormalizer::nullableText((string) $attributes['address'])
                : null;
        }
        if (array_key_exists('area', $attributes)) {
            $attributes['area'] = $attributes['area'] !== null
                ? InputNormalizer::nullableText((string) $attributes['area'])
                : null;
        }
        if (array_key_exists('city_id', $attributes)) {
            $attributes['city_id'] = $attributes['city_id'] !== null
                ? (int) $attributes['city_id']
                : null;
        }
        if (array_key_exists('brand_id', $attributes)) {
            $attributes['brand_id'] = $attributes['brand_id'] !== null
                ? (int) $attributes['brand_id']
                : null;
        }

        $outlet = DB::transaction(function () use ($attributes): Outlet {
            $companyId = (int) $attributes['company_id'];
            $this->assertActiveCompany($companyId);
            if (! empty($attributes['brand_id'])) {
                $this->assertActiveBrand((int) $attributes['brand_id']);
            }
            if (! empty($attributes['city_id'])) {
                $this->assertActiveCity((int) $attributes['city_id']);
            }

            WriteGuard::assertUniqueActive(
                Outlet::query(),
                'name',
                (string) $attributes['name'],
                [],
                'name',
                'Outlet dengan nama yang sama sudah terdaftar.'
            );

            if (! empty($attributes['code'])) {
                WriteGuard::assertUniqueActive(
                    Outlet::query(),
                    'code',
                    (string) $attributes['code'],
                    [],
                    'code',
                    'Kode outlet sudah digunakan oleh outlet lain.'
                );
            }

            $created = Outlet::query()->create($attributes);
            $this->posSyncService->queueOutlet($created);

            return $created;
        });

        $this->forgetCaches();

        return $outlet->load(self::RELATIONS);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateOutlet(Outlet $outlet, array $attributes): Outlet
    {
        CompanyAccessGuard::assertCanAccess((int) $outlet->company_id);
        if (array_key_exists('company_id', $attributes) && $attributes['company_id'] !== null) {
            CompanyAccessGuard::assertCanAccess((int) $attributes['company_id']);
        }

        if (array_key_exists('name', $attributes)) {
            $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';
        }
        if (array_key_exists('code', $attributes)) {
            $code = $attributes['code'] !== null ? InputNormalizer::nullableText((string) $attributes['code']) : null;
            $attributes['code'] = $code !== null ? strtoupper($code) : null;
        }
        if (array_key_exists('address', $attributes)) {
            $attributes['address'] = $attributes['address'] !== null
                ? InputNormalizer::nullableText((string) $attributes['address'])
                : null;
        }
        if (array_key_exists('area', $attributes)) {
            $attributes['area'] = $attributes['area'] !== null
                ? InputNormalizer::nullableText((string) $attributes['area'])
                : null;
        }
        if (array_key_exists('city_id', $attributes)) {
            $attributes['city_id'] = $attributes['city_id'] !== null
                ? (int) $attributes['city_id']
                : null;
        }
        if (array_key_exists('brand_id', $attributes)) {
            $attributes['brand_id'] = $attributes['brand_id'] !== null
                ? (int) $attributes['brand_id']
                : null;
        }

        $updated = DB::transaction(function () use ($outlet, $attributes): Outlet {
            $locked = Outlet::query()->lockForUpdate()->findOrFail($outlet->getKey());

            $targetCompanyId = (int) ($attributes['company_id'] ?? $locked->company_id);
            $this->assertActiveCompany($targetCompanyId);
            if (array_key_exists('brand_id', $attributes) && $attributes['brand_id'] !== null) {
                $this->assertActiveBrand((int) $attributes['brand_id']);
            }
            if (array_key_exists('city_id', $attributes) && $attributes['city_id'] !== null) {
                $this->assertActiveCity((int) $attributes['city_id']);
            }

            $targetName = (string) ($attributes['name'] ?? $locked->name);
            WriteGuard::assertUniqueActive(
                Outlet::query(),
                'name',
                $targetName,
                [],
                'name',
                'Outlet dengan nama yang sama sudah terdaftar.',
                $locked->getKey()
            );

            $targetCode = array_key_exists('code', $attributes) ? $attributes['code'] : $locked->code;
            if (! empty($targetCode)) {
                WriteGuard::assertUniqueActive(
                    Outlet::query(),
                    'code',
                    (string) $targetCode,
                    [],
                    'code',
                    'Kode outlet sudah digunakan oleh outlet lain.',
                    $locked->getKey()
                );
            }

            $locked->update($attributes);
            $this->posSyncService->queueOutlet($locked);

            return $locked;
        });

        $this->forgetCaches();

        return $updated->refresh()->load(self::RELATIONS);
    }

    public function deleteOutlet(Outlet $outlet): void
    {
        CompanyAccessGuard::assertCanAccess((int) $outlet->company_id);

        DB::transaction(function () use ($outlet): void {
            $locked = Outlet::query()->lockForUpdate()->findOrFail($outlet->getKey());
            $locked->delete();
            $this->posSyncService->queueOutlet($locked);
        });

        $this->forgetCaches();
    }

    private function assertActiveCompany(int $companyId): void
    {
        $exists = Company::query()
            ->whereKey($companyId)
            ->whereNull('deleted_at')
            ->sharedLock()
            ->exists();

        if (! $exists) {
            throw ValidationException::withMessages([
                'company_id' => ['Perusahaan tidak ditemukan atau sudah tidak aktif.'],
            ]);
        }
    }

    private function assertActiveBrand(int $brandId): void
    {
        $exists = Brand::query()
            ->whereKey($brandId)
            ->whereNull('deleted_at')
            ->sharedLock()
            ->exists();

        if (! $exists) {
            throw ValidationException::withMessages([
                'brand_id' => ['Brand tidak ditemukan atau sudah tidak aktif.'],
            ]);
        }
    }

    private function assertActiveCity(int $cityId): void
    {
        $exists = KabupatenKota::query()
            ->whereKey($cityId)
            ->whereNull('deleted_at')
            ->sharedLock()
            ->exists();

        if (! $exists) {
            throw ValidationException::withMessages([
                'city_id' => ['Kota / Kabupaten tidak ditemukan atau sudah tidak aktif.'],
            ]);
        }
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(Outlet::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('company_id'),
                AllowedFilter::exact('brand_id'),
                AllowedFilter::exact('city_id'),
                AllowedFilter::exact('area'),
                AllowedFilter::callback('is_active', function (Builder $query, mixed $value): void {
                    $parsed = filter_var($value, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
                    if ($parsed !== null) {
                        $query->where('is_active', $parsed);
                    }
                }),
                AllowedFilter::callback('search', function (Builder $query, mixed $value) use ($request): void {
                    IndexQuery::applySearch($query, $value, function (Builder $searchQuery, string $escaped): void {
                        $searchQuery->where(function (Builder $likeQuery) use ($escaped): void {
                            IndexQuery::whereLike($likeQuery, 'name', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'code', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'address', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'area', $escaped);
                            $likeQuery->orWhereHas(
                                'city',
                                fn (Builder $cityQuery) => IndexQuery::whereLike($cityQuery, 'name', $escaped)
                            );
                            $likeQuery->orWhereHas(
                                'brand',
                                fn (Builder $brandQuery) => IndexQuery::whereLike($brandQuery, 'name', $escaped)
                            );
                        });
                    }, request: $request);
                }),
            ])
            ->allowedSorts(['id', 'name', 'code', 'brand_id', 'area', 'city_id', 'is_active', 'created_at', 'updated_at'])
            ->allowedIncludes(['company', 'brand', 'city'])
            ->defaultSort('name', '-id');
    }

    private function forgetCaches(): void
    {
        Cache::forget(self::CACHE_KEY_LIST);
        Cache::forget(BrandService::CACHE_KEY_LIST);
        Cache::forget(CfoService::CACHE_KEY);
    }
}
