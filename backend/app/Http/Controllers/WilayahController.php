<?php

namespace App\Http\Controllers;

use App\Enums\IslandGroup;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Requests\WilayahBoundaryRequest;
use App\Http\Resources\KabupatenKotaResource;
use App\Http\Resources\KecamatanResource;
use App\Http\Resources\KelurahanResource;
use App\Http\Resources\ProvinsiResource;
use App\Models\KabupatenKota;
use App\Models\Kecamatan;
use App\Models\Kelurahan;
use App\Models\Provinsi;
use App\Services\WilayahBoundaryService;
use App\Support\IndexQuery;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Spatie\QueryBuilder\AllowedFilter;

class WilayahController extends Controller
{
    use RespondsWithApiList;

    public const CACHE_KEY_PROVINSI = 'erp_foodlab:wilayah:provinsi:list';

    /**
     * @var array<int, string>
     */
    private const ALLOWED_SORTS = ['id', 'code', 'name', 'shorthand', 'sum_population'];

    public function provinsi(Request $request): JsonResponse
    {
        $query = IndexQuery::make(Provinsi::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('code'),
                AllowedFilter::exact('island_group'),
                $this->searchFilter(['name', 'shorthand', 'code']),
                $this->sumPopulationMoreThanFilter(),
            ])
            ->allowedSorts([...self::ALLOWED_SORTS, 'island_group'])
            ->defaultSort('name', 'id');

        if (IndexQuery::isPaginated($request)) {
            return $this->respondWithList(ProvinsiResource::class, IndexQuery::paginate($query, $request));
        }

        if (IndexQuery::isCacheable($request)) {
            $result = Cache::remember(self::CACHE_KEY_PROVINSI, 3600, fn () => $query->get());

            return $this->respondWithList(ProvinsiResource::class, $result, ['cache_key' => self::CACHE_KEY_PROVINSI]);
        }

        return $this->respondWithList(ProvinsiResource::class, $query->get());
    }

    public function kabupatenKotas(Request $request): JsonResponse
    {
        $query = IndexQuery::make(KabupatenKota::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('provinsi_id'),
                AllowedFilter::exact('code'),
                $this->searchFilter(['name', 'shorthand', 'code']),
                $this->sumPopulationMoreThanFilter(),
            ])
            ->allowedSorts(self::ALLOWED_SORTS)
            ->defaultSort('name', 'id');

        $hasParentFilter = $request->filled('provinsi_id') || $request->filled('filter.provinsi_id');

        if (IndexQuery::isPaginated($request) || ! $hasParentFilter) {
            return $this->respondWithList(KabupatenKotaResource::class, IndexQuery::paginate($query, $request));
        }

        return $this->respondWithList(KabupatenKotaResource::class, $query->get());
    }

    public function kecamatans(Request $request): JsonResponse
    {
        $query = IndexQuery::make(Kecamatan::class, $request)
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
                $this->searchFilter(['name', 'shorthand', 'code']),
                $this->sumPopulationMoreThanFilter(),
            ])
            ->allowedSorts(self::ALLOWED_SORTS)
            ->defaultSort('name', 'id');

        $hasParentFilter = $request->filled('kabupaten_kota_id')
            || $request->filled('filter.kabupaten_kota_id')
            || $request->filled('provinsi_id')
            || $request->filled('filter.provinsi_id');

        if (IndexQuery::isPaginated($request) || ! $hasParentFilter) {
            return $this->respondWithList(KecamatanResource::class, IndexQuery::paginate($query, $request));
        }

        return $this->respondWithList(KecamatanResource::class, $query->get());
    }

    public function kelurahans(Request $request): JsonResponse
    {
        $query = IndexQuery::make(Kelurahan::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('kecamatan_id'),
                AllowedFilter::exact('code'),
                $this->searchFilter(['name', 'shorthand', 'code']),
                $this->sumPopulationMoreThanFilter(),
            ])
            ->allowedSorts(self::ALLOWED_SORTS)
            ->defaultSort('name', 'id');

        $hasParentFilter = $request->filled('kecamatan_id') || $request->filled('filter.kecamatan_id');

        if (IndexQuery::isPaginated($request) || ! $hasParentFilter) {
            return $this->respondWithList(KelurahanResource::class, IndexQuery::paginate($query, $request));
        }

        return $this->respondWithList(KelurahanResource::class, $query->get());
    }

    public function boundary(WilayahBoundaryRequest $request, WilayahBoundaryService $service): JsonResponse
    {
        $level = $request->level();
        $code = (string) $request->regionCode();
        $boundary = $service->findBoundary($level, $code);

        if ($boundary === null) {
            return response()->json([
                'message' => "Batas wilayah tidak ditemukan untuk {$level->label()} ({$code}).",
            ], 404);
        }

        return response()->json([
            'data' => $boundary,
        ]);
    }

    public function boundaries(WilayahBoundaryRequest $request, WilayahBoundaryService $service): JsonResponse
    {
        $collection = $service->listBoundaries($request->level(), $request->parentCode());

        return response()->json([
            'data' => $collection,
        ]);
    }

    public function enums(): JsonResponse
    {
        return response()->json([
            'data' => [
                'island_group' => IslandGroup::options(),
            ],
        ]);
    }

    /**
     * @param  list<string>  $columns
     */
    private function searchFilter(array $columns): AllowedFilter
    {
        return AllowedFilter::callback('search', function (Builder $builder, mixed $value) use ($columns): void {
            if (is_array($value)) {
                return;
            }

            $escaped = IndexQuery::escapeLike($value);
            if ($escaped === null) {
                return;
            }

            $builder->where(function (Builder $likeQuery) use ($columns, $escaped): void {
                foreach ($columns as $idx => $column) {
                    if ($idx === 0) {
                        IndexQuery::whereLike($likeQuery, $column, $escaped);
                    } else {
                        IndexQuery::orWhereLike($likeQuery, $column, $escaped);
                    }
                }
            });
        });
    }

    private function sumPopulationMoreThanFilter(): AllowedFilter
    {
        return AllowedFilter::callback('sum_population_more_than', function (Builder $builder, mixed $value): void {
            if (is_array($value)) {
                return;
            }

            $trimmed = trim((string) $value);
            if ($trimmed === '' || ! is_numeric($trimmed)) {
                return;
            }

            $threshold = str_contains($trimmed, '.')
                ? (int) ceil((float) $trimmed)
                : (int) $trimmed;

            $builder->where('sum_population', '>=', $threshold);
        });
    }
}
