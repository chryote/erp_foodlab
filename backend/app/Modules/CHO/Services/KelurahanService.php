<?php

namespace App\Modules\CHO\Services;

use App\Models\Kecamatan;
use App\Models\Kelurahan;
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

class KelurahanService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:wilayah:kelurahans:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = ['kecamatan'];

    /**
     * @return LengthAwarePaginator|Collection<int, Kelurahan>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations(
            $this->query($request),
            $request,
            self::RELATIONS
        );

        $hasParentFilter = $request->filled('kecamatan_id') || $request->filled('filter.kecamatan_id');

        if (IndexQuery::isPaginated($request) || ! $hasParentFilter) {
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
    public function createKelurahan(array $attributes): Kelurahan
    {
        $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';
        $attributes['shorthand'] = array_key_exists('shorthand', $attributes) && $attributes['shorthand'] !== null
            ? InputNormalizer::nullableText((string) $attributes['shorthand'])
            : null;
        if ($attributes['shorthand'] === null) {
            $attributes['shorthand'] = WilayahShorthand::generate($attributes['name']);
        }

        $kelurahan = DB::transaction(function () use ($attributes): Kelurahan {
            $kecamatanId = (int) $attributes['kecamatan_id'];
            $this->assertActiveParent($kecamatanId);

            WriteGuard::assertUniqueActive(
                Kelurahan::query(),
                'name',
                (string) $attributes['name'],
                ['kecamatan_id' => $kecamatanId],
                'name',
                'Kelurahan dengan nama yang sama sudah terdaftar pada kecamatan ini.'
            );

            return Kelurahan::query()->create($attributes);
        });

        Cache::forget(self::CACHE_KEY_LIST);

        return $kelurahan->load(self::RELATIONS);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateKelurahan(Kelurahan $kelurahan, array $attributes): Kelurahan
    {
        if (array_key_exists('name', $attributes)) {
            $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';
        }
        if (array_key_exists('shorthand', $attributes)) {
            $attributes['shorthand'] = $attributes['shorthand'] !== null
                ? InputNormalizer::nullableText((string) $attributes['shorthand'])
                : null;
        }

        $updated = DB::transaction(function () use ($kelurahan, $attributes): Kelurahan {
            $locked = Kelurahan::query()->lockForUpdate()->findOrFail($kelurahan->getKey());

            $targetKecamatanId = (int) ($attributes['kecamatan_id'] ?? $locked->kecamatan_id);
            if (
                $targetKecamatanId !== (int) $locked->kecamatan_id
                && $locked->paymentPackets()->exists()
            ) {
                throw ValidationException::withMessages([
                    'kecamatan_id' => [
                        'Kecamatan induk tidak dapat diubah karena kelurahan ini masih direferensikan oleh paket usaha aktif.',
                    ],
                ]);
            }

            $this->assertActiveParent($targetKecamatanId);

            $targetName = (string) ($attributes['name'] ?? $locked->name);
            WriteGuard::assertUniqueActive(
                Kelurahan::query(),
                'name',
                $targetName,
                ['kecamatan_id' => $targetKecamatanId],
                'name',
                'Kelurahan dengan nama yang sama sudah terdaftar pada kecamatan ini.',
                $locked->getKey()
            );

            $locked->update($attributes);

            return $locked;
        });

        Cache::forget(self::CACHE_KEY_LIST);

        return $updated->refresh()->load(self::RELATIONS);
    }

    public function deleteKelurahan(Kelurahan $kelurahan): void
    {
        DB::transaction(function () use ($kelurahan): void {
            $locked = Kelurahan::query()->lockForUpdate()->findOrFail($kelurahan->getKey());

            if ($locked->paymentPackets()->exists()) {
                throw ValidationException::withMessages([
                    'kelurahan' => [
                        'Kelurahan ini masih digunakan oleh paket usaha aktif.',
                    ],
                ]);
            }

            $locked->delete();
        });

        Cache::forget(self::CACHE_KEY_LIST);
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(Kelurahan::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('kecamatan_id'),
                AllowedFilter::exact('code'),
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
            ->allowedSorts(['id', 'code', 'name', 'shorthand', 'sum_population', 'created_at'])
            ->allowedIncludes(['kecamatan', 'kecamatan.kabupatenKota'])
            ->defaultSort('name', 'id');
    }

    private function assertActiveParent(int $kecamatanId): void
    {
        $exists = Kecamatan::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->whereKey($kecamatanId)
            ->exists();

        if (! $exists) {
            throw ValidationException::withMessages([
                'kecamatan_id' => ['Kecamatan yang dipilih tidak valid atau sudah dihapus.'],
            ]);
        }
    }
}
