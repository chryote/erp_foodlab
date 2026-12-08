<?php

namespace App\Modules\CHO\Services;

use App\Models\KabupatenKota;
use App\Models\Kecamatan;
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

class KecamatanService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:wilayah:kecamatans:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = ['kabupatenKota'];

    /**
     * @return LengthAwarePaginator|Collection<int, Kecamatan>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations(
            $this->query($request),
            $request,
            self::RELATIONS
        );

        $hasParentFilter = $request->filled('kabupaten_kota_id')
            || $request->filled('filter.kabupaten_kota_id')
            || $request->filled('provinsi_id')
            || $request->filled('filter.provinsi_id');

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
    public function createKecamatan(array $attributes): Kecamatan
    {
        $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';
        $attributes['shorthand'] = array_key_exists('shorthand', $attributes) && $attributes['shorthand'] !== null
            ? InputNormalizer::nullableText((string) $attributes['shorthand'])
            : null;
        if ($attributes['shorthand'] === null) {
            $attributes['shorthand'] = WilayahShorthand::generate($attributes['name']);
        }

        $kecamatan = DB::transaction(function () use ($attributes): Kecamatan {
            $kabupatenKotaId = (int) $attributes['kabupaten_kota_id'];
            $this->assertActiveParent($kabupatenKotaId);

            WriteGuard::assertUniqueActive(
                Kecamatan::query(),
                'name',
                (string) $attributes['name'],
                ['kabupaten_kota_id' => $kabupatenKotaId],
                'name',
                'Kecamatan dengan nama yang sama sudah terdaftar pada kabupaten/kota ini.'
            );

            return Kecamatan::query()->create($attributes);
        });

        Cache::forget(self::CACHE_KEY_LIST);

        return $kecamatan->load(self::RELATIONS);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateKecamatan(Kecamatan $kecamatan, array $attributes): Kecamatan
    {
        if (array_key_exists('name', $attributes)) {
            $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';
        }
        if (array_key_exists('shorthand', $attributes)) {
            $attributes['shorthand'] = $attributes['shorthand'] !== null
                ? InputNormalizer::nullableText((string) $attributes['shorthand'])
                : null;
        }

        $updated = DB::transaction(function () use ($kecamatan, $attributes): Kecamatan {
            $locked = Kecamatan::query()->lockForUpdate()->findOrFail($kecamatan->getKey());

            $targetKabupatenId = (int) ($attributes['kabupaten_kota_id'] ?? $locked->kabupaten_kota_id);
            if (
                $targetKabupatenId !== (int) $locked->kabupaten_kota_id
                && ($locked->kelurahans()->exists() || $locked->paymentPackets()->exists())
            ) {
                throw ValidationException::withMessages([
                    'kabupaten_kota_id' => [
                        'Kabupaten/Kota induk tidak dapat diubah karena kecamatan ini masih memiliki kelurahan atau referensi aktif.',
                    ],
                ]);
            }

            $this->assertActiveParent($targetKabupatenId);

            $targetName = (string) ($attributes['name'] ?? $locked->name);
            WriteGuard::assertUniqueActive(
                Kecamatan::query(),
                'name',
                $targetName,
                ['kabupaten_kota_id' => $targetKabupatenId],
                'name',
                'Kecamatan dengan nama yang sama sudah terdaftar pada kabupaten/kota ini.',
                $locked->getKey()
            );

            $locked->update($attributes);

            return $locked;
        });

        Cache::forget(self::CACHE_KEY_LIST);
        Cache::forget(KelurahanService::CACHE_KEY_LIST);

        return $updated->refresh()->load(self::RELATIONS);
    }

    public function deleteKecamatan(Kecamatan $kecamatan): void
    {
        DB::transaction(function () use ($kecamatan): void {
            $locked = Kecamatan::query()->lockForUpdate()->findOrFail($kecamatan->getKey());

            if ($locked->kelurahans()->exists() || $locked->paymentPackets()->exists()) {
                throw ValidationException::withMessages([
                    'kecamatan' => [
                        'Kecamatan ini masih digunakan oleh kelurahan atau paket usaha aktif.',
                    ],
                ]);
            }

            $locked->delete();
        });

        Cache::forget(self::CACHE_KEY_LIST);
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(Kecamatan::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('kabupaten_kota_id'),
                AllowedFilter::callback('provinsi_id', function (Builder $builder, mixed $value): void {
                    if (is_array($value) || ! is_numeric($value)) {
                        return;
                    }
                    $provinsiId = (int) $value;
                    $builder->whereHas('kabupatenKota', static function (Builder $kabQuery) use ($provinsiId): void {
                        $kabQuery->where('provinsi_id', $provinsiId);
                    });
                }),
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
            ->allowedIncludes(['kabupatenKota', 'kabupatenKota.provinsi', 'kelurahans'])
            ->defaultSort('name', 'id');
    }

    private function assertActiveParent(int $kabupatenKotaId): void
    {
        $exists = KabupatenKota::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->whereKey($kabupatenKotaId)
            ->exists();

        if (! $exists) {
            throw ValidationException::withMessages([
                'kabupaten_kota_id' => ['Kabupaten/Kota yang dipilih tidak valid atau sudah dihapus.'],
            ]);
        }
    }
}
