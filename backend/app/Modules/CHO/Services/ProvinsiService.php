<?php

namespace App\Modules\CHO\Services;

use App\Models\Provinsi;
use App\Support\IndexQuery;
use App\Support\InputNormalizer;
use App\Support\WilayahShorthand;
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

class ProvinsiService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:wilayah:provinsi:list';

    /**
     * @return LengthAwarePaginator|Collection<int, Provinsi>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = $this->query($request);

        if (IndexQuery::isPaginated($request)) {
            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            return Cache::remember(self::CACHE_KEY_LIST, 3600, fn () => $query->get());
        }

        return $query->get();
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createProvinsi(array $attributes): Provinsi
    {
        $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';
        $attributes['shorthand'] = array_key_exists('shorthand', $attributes) && $attributes['shorthand'] !== null
            ? InputNormalizer::nullableText((string) $attributes['shorthand'])
            : null;
        if ($attributes['shorthand'] === null) {
            $attributes['shorthand'] = WilayahShorthand::generate($attributes['name']);
        }

        $provinsi = DB::transaction(function () use ($attributes): Provinsi {
            WriteGuard::assertUniqueActive(
                Provinsi::query(),
                'name',
                (string) $attributes['name'],
                [],
                'name',
                'Provinsi dengan nama yang sama sudah terdaftar.'
            );

            return Provinsi::query()->create($attributes);
        });

        Cache::forget(self::CACHE_KEY_LIST);

        return $provinsi;
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateProvinsi(Provinsi $provinsi, array $attributes): Provinsi
    {
        if (array_key_exists('name', $attributes)) {
            $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';
        }
        if (array_key_exists('shorthand', $attributes)) {
            $attributes['shorthand'] = $attributes['shorthand'] !== null
                ? InputNormalizer::nullableText((string) $attributes['shorthand'])
                : null;
        }

        $updated = DB::transaction(function () use ($provinsi, $attributes): Provinsi {
            $locked = Provinsi::query()->lockForUpdate()->findOrFail($provinsi->getKey());

            $targetName = (string) ($attributes['name'] ?? $locked->name);
            WriteGuard::assertUniqueActive(
                Provinsi::query(),
                'name',
                $targetName,
                [],
                'name',
                'Provinsi dengan nama yang sama sudah terdaftar.',
                $locked->getKey()
            );

            $locked->update($attributes);

            return $locked;
        });

        Cache::forget(self::CACHE_KEY_LIST);
        Cache::forget(KabupatenKotaService::CACHE_KEY_LIST);

        return $updated->refresh();
    }

    public function deleteProvinsi(Provinsi $provinsi): void
    {
        DB::transaction(function () use ($provinsi): void {
            $locked = Provinsi::query()->lockForUpdate()->findOrFail($provinsi->getKey());

            if (
                $locked->kabupatenKotas()->exists()
                || $locked->expeditionDeliveryFees()->exists()
                || $locked->paymentPackets()->exists()
            ) {
                throw ValidationException::withMessages([
                    'provinsi' => [
                        'Provinsi ini masih digunakan oleh kabupaten/kota, tarif ekspedisi, atau paket usaha aktif.',
                    ],
                ]);
            }

            $locked->delete();
        });

        Cache::forget(self::CACHE_KEY_LIST);
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(Provinsi::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('code'),
                AllowedFilter::exact('island_group'),
                AllowedFilter::callback('search', function (Builder $query, mixed $value): void {
                    $escaped = IndexQuery::escapeLike($value);
                    if ($escaped === null) {
                        return;
                    }

                    $query->where(function (Builder $searchQuery) use ($escaped): void {
                        IndexQuery::whereLike($searchQuery, 'name', $escaped);
                        IndexQuery::orWhereLike($searchQuery, 'shorthand', $escaped);
                        IndexQuery::orWhereLike($searchQuery, 'code', $escaped);
                    });
                }),
            ])
            ->allowedSorts(['id', 'code', 'name', 'shorthand', 'island_group', 'sum_population', 'created_at'])
            ->allowedIncludes(['kabupatenKotas'])
            ->defaultSort('name', 'id');
    }
}
