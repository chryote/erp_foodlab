<?php

namespace App\Modules\CHO\Services;

use App\Models\KabupatenKota;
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

class KabupatenKotaService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:wilayah:kabupaten_kotas:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = ['provinsi'];

    /**
     * @return LengthAwarePaginator|Collection<int, KabupatenKota>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations(
            $this->query($request),
            $request,
            self::RELATIONS
        );

        $hasParentFilter = $request->filled('provinsi_id') || $request->filled('filter.provinsi_id');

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
    public function createKabupatenKota(array $attributes): KabupatenKota
    {
        $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';
        $attributes['shorthand'] = array_key_exists('shorthand', $attributes) && $attributes['shorthand'] !== null
            ? InputNormalizer::nullableText((string) $attributes['shorthand'])
            : null;
        if ($attributes['shorthand'] === null) {
            $attributes['shorthand'] = WilayahShorthand::generate($attributes['name']);
        }

        $kabupatenKota = DB::transaction(function () use ($attributes): KabupatenKota {
            $provinsiId = (int) $attributes['provinsi_id'];
            $this->assertActiveParent($provinsiId);

            WriteGuard::assertUniqueActive(
                KabupatenKota::query(),
                'name',
                (string) $attributes['name'],
                ['provinsi_id' => $provinsiId],
                'name',
                'Kabupaten/Kota dengan nama yang sama sudah terdaftar pada provinsi ini.'
            );

            return KabupatenKota::query()->create($attributes);
        });

        Cache::forget(self::CACHE_KEY_LIST);

        return $kabupatenKota->load(self::RELATIONS);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateKabupatenKota(KabupatenKota $kabupatenKota, array $attributes): KabupatenKota
    {
        if (array_key_exists('name', $attributes)) {
            $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';
        }
        if (array_key_exists('shorthand', $attributes)) {
            $attributes['shorthand'] = $attributes['shorthand'] !== null
                ? InputNormalizer::nullableText((string) $attributes['shorthand'])
                : null;
        }

        $updated = DB::transaction(function () use ($kabupatenKota, $attributes): KabupatenKota {
            $locked = KabupatenKota::query()->lockForUpdate()->findOrFail($kabupatenKota->getKey());

            $targetProvinsiId = (int) ($attributes['provinsi_id'] ?? $locked->provinsi_id);
            if (
                $targetProvinsiId !== (int) $locked->provinsi_id
                && (
                    $locked->kecamatans()->exists()
                    || $locked->expeditionDeliveryFees()->exists()
                    || $locked->paymentPackets()->exists()
                )
            ) {
                throw ValidationException::withMessages([
                    'provinsi_id' => [
                        'Provinsi induk tidak dapat diubah karena kabupaten/kota ini masih memiliki kecamatan atau referensi aktif.',
                    ],
                ]);
            }

            $this->assertActiveParent($targetProvinsiId);

            $targetName = (string) ($attributes['name'] ?? $locked->name);
            WriteGuard::assertUniqueActive(
                KabupatenKota::query(),
                'name',
                $targetName,
                ['provinsi_id' => $targetProvinsiId],
                'name',
                'Kabupaten/Kota dengan nama yang sama sudah terdaftar pada provinsi ini.',
                $locked->getKey()
            );

            $locked->update($attributes);

            return $locked;
        });

        Cache::forget(self::CACHE_KEY_LIST);
        Cache::forget(KecamatanService::CACHE_KEY_LIST);

        return $updated->refresh()->load(self::RELATIONS);
    }

    public function deleteKabupatenKota(KabupatenKota $kabupatenKota): void
    {
        DB::transaction(function () use ($kabupatenKota): void {
            $locked = KabupatenKota::query()->lockForUpdate()->findOrFail($kabupatenKota->getKey());

            if (
                $locked->kecamatans()->exists()
                || $locked->expeditionDeliveryFees()->exists()
                || $locked->paymentPackets()->exists()
            ) {
                throw ValidationException::withMessages([
                    'kabupaten_kota' => [
                        'Kabupaten/Kota ini masih digunakan oleh kecamatan, tarif ekspedisi, atau paket usaha aktif.',
                    ],
                ]);
            }

            $locked->delete();
        });

        Cache::forget(self::CACHE_KEY_LIST);
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(KabupatenKota::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('provinsi_id'),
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
            ->allowedIncludes(self::RELATIONS)
            ->defaultSort('name', 'id');
    }

    private function assertActiveParent(int $provinsiId): void
    {
        $exists = Provinsi::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->whereKey($provinsiId)
            ->exists();

        if (! $exists) {
            throw ValidationException::withMessages([
                'provinsi_id' => ['Provinsi yang dipilih tidak valid atau sudah dihapus.'],
            ]);
        }
    }
}
