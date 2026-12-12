<?php

namespace App\Modules\CMO\Services;

use App\Models\Competitor;
use App\Models\CompetitorPlace;
use App\Support\CompetitorNameMatcher;
use App\Support\IndexQuery;
use App\Support\InputNormalizer;
use App\Support\ProvinceNameNormalizer;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class CompetitorPlaceService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cmo:competitor_places:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = ['competitor'];

    /**
     * @return LengthAwarePaginator|Collection<int, CompetitorPlace>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations($this->query($request), $request, self::RELATIONS);

        if (IndexQuery::isPaginated($request)) {
            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            return Cache::remember(self::CACHE_KEY_LIST, 60, fn () => $query->get());
        }

        $results = $query->get();

        if ($request->input('filter.competitor_id') !== null || $request->query('competitor_id') !== null) {
            return $results
                ->filter(function (CompetitorPlace $place): bool {
                    $competitorName = $place->competitor?->name;
                    if (! is_string($competitorName) || trim($competitorName) === '') {
                        return true;
                    }

                    return CompetitorNameMatcher::matches($place->name, $competitorName);
                })
                ->values();
        }

        return $results;
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createPlace(array $attributes): CompetitorPlace
    {
        $provinceMap = ProvinceNameNormalizer::databaseProvinceMap();
        $attributes['provinsi_name'] = ProvinceNameNormalizer::canonicalize(
            isset($attributes['provinsi_name']) ? (string) $attributes['provinsi_name'] : null,
            $provinceMap
        );

        $place = DB::transaction(function () use ($attributes): CompetitorPlace {
            $competitorId = (int) $attributes['competitor_id'];
            $this->assertActiveCompetitor($competitorId);
            $this->assertGooglePlaceUnique($competitorId, (string) $attributes['google_place_id']);

            return CompetitorPlace::query()->create($attributes);
        });

        $this->forgetDependentCaches();

        return $place->load(self::RELATIONS);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updatePlace(CompetitorPlace $place, array $attributes): CompetitorPlace
    {
        if (array_key_exists('provinsi_name', $attributes)) {
            $attributes['provinsi_name'] = ProvinceNameNormalizer::canonicalize(
                $attributes['provinsi_name'] !== null ? (string) $attributes['provinsi_name'] : null
            );
        }

        $updated = DB::transaction(function () use ($place, $attributes): CompetitorPlace {
            $locked = CompetitorPlace::query()->lockForUpdate()->findOrFail($place->getKey());
            $targetCompetitorId = (int) ($attributes['competitor_id'] ?? $locked->competitor_id);
            $targetGooglePlaceId = (string) ($attributes['google_place_id'] ?? $locked->google_place_id);

            $this->assertActiveCompetitor($targetCompetitorId);
            $this->assertGooglePlaceUnique($targetCompetitorId, $targetGooglePlaceId, $locked->getKey());

            $locked->update($attributes);

            return $locked;
        });

        $this->forgetDependentCaches();

        return $updated->refresh()->load(self::RELATIONS);
    }

    public function deletePlace(CompetitorPlace $place): void
    {
        DB::transaction(function () use ($place): void {
            $locked = CompetitorPlace::query()->lockForUpdate()->findOrFail($place->getKey());
            $locked->delete();
        });

        $this->forgetDependentCaches();
    }

    /**
     * Save newly discovered Google Places for a competitor without creating duplicates.
     *
     * @param  array<int, array<string, mixed>>  $places
     * @return array{
     *     competitor: Competitor,
     *     places: Collection<int, CompetitorPlace>,
     *     meta: array{created: int, updated: int, skipped: int, total: int}
     * }
     */
    public function syncPlaces(int $competitorId, array $places, bool $updateExisting = true): array
    {
        $provinceMap = ProvinceNameNormalizer::databaseProvinceMap();

        $result = DB::transaction(function () use ($competitorId, $places, $updateExisting, $provinceMap): array {
            $competitor = Competitor::query()
                ->whereNull('deleted_at')
                ->lockForUpdate()
                ->find($competitorId);

            if ($competitor === null) {
                throw ValidationException::withMessages([
                    'competitor_id' => ['Kompetitor tidak ditemukan atau sudah dihapus.'],
                ]);
            }

            /** @var array<string, array<string, mixed>> $uniqueIncoming */
            $uniqueIncoming = [];
            $filteredOut = 0;
            foreach ($places as $place) {
                $googlePlaceId = InputNormalizer::text((string) ($place['google_place_id'] ?? '')) ?? '';
                $placeName = InputNormalizer::text((string) ($place['name'] ?? '')) ?? '';
                if ($googlePlaceId === '' || $placeName === '' || isset($uniqueIncoming[$googlePlaceId])) {
                    continue;
                }
                if (! CompetitorNameMatcher::matches($placeName, $competitor->name)) {
                    $filteredOut++;
                    continue;
                }
                $place['provinsi_name'] = ProvinceNameNormalizer::canonicalize(
                    isset($place['provinsi_name']) ? (string) $place['provinsi_name'] : null,
                    $provinceMap
                );
                $uniqueIncoming[$googlePlaceId] = $place;
            }

            $existingByGoogleId = CompetitorPlace::query()
                ->where('competitor_id', $competitor->id)
                ->whereNull('deleted_at')
                ->lockForUpdate()
                ->get()
                ->keyBy('google_place_id');

            $created = 0;
            $updated = 0;
            $skipped = 0;

            foreach ($uniqueIncoming as $googlePlaceId => $placeData) {
                /** @var CompetitorPlace|null $existing */
                $existing = $existingByGoogleId->get($googlePlaceId);
                if ($existing !== null) {
                    if ($updateExisting) {
                        $existing->fill($placeData);
                        if ($existing->isDirty()) {
                            $existing->save();
                            $updated++;
                        } else {
                            $skipped++;
                        }
                    } else {
                        $skipped++;
                    }
                    continue;
                }

                CompetitorPlace::query()->create([
                    ...$placeData,
                    'competitor_id' => $competitor->id,
                    'google_place_id' => $googlePlaceId,
                ]);
                $created++;
            }

            $allPlaces = CompetitorPlace::query()
                ->with(self::RELATIONS)
                ->where('competitor_id', $competitor->id)
                ->orderByDesc('rating')
                ->orderByDesc('user_ratings_total')
                ->orderBy('name')
                ->orderBy('id')
                ->get()
                ->filter(fn (CompetitorPlace $place): bool => CompetitorNameMatcher::matches($place->name, $competitor->name))
                ->values();

            return [
                'competitor' => $competitor->loadCount('places'),
                'places' => $allPlaces,
                'meta' => [
                    'created' => $created,
                    'updated' => $updated,
                    'skipped' => $skipped,
                    'filtered_out' => $filteredOut,
                    'total' => $allPlaces->count(),
                ],
            ];
        });

        $this->forgetDependentCaches();

        return $result;
    }

    /**
     * Consolidate English/variant `provinsi_name` values on stored CompetitorPlace rows
     * into the canonical database `provinsi.name`.
     *
     * @return array{scanned: int, updated: int}
     */
    public function consolidateProvinceNames(?int $competitorId = null): array
    {
        $provinceMap = ProvinceNameNormalizer::databaseProvinceMap();

        $stats = DB::transaction(function () use ($competitorId, $provinceMap): array {
            $query = CompetitorPlace::query()->whereNull('deleted_at')->lockForUpdate();
            if ($competitorId !== null) {
                $query->where('competitor_id', $competitorId);
            }

            $rows = $query->get();
            $updated = 0;

            foreach ($rows as $row) {
                $canonical = ProvinceNameNormalizer::canonicalize($row->provinsi_name, $provinceMap);
                if ($canonical !== $row->provinsi_name) {
                    $row->provinsi_name = $canonical;
                    $row->save();
                    $updated++;
                }
            }

            return [
                'scanned' => $rows->count(),
                'updated' => $updated,
            ];
        });

        $this->forgetDependentCaches();

        return $stats;
    }

    /**
     * Soft-delete stored CompetitorPlace records whose name does not match
     * their parent Competitor master name (after case/diacritic normalization).
     *
     * @return array{scanned: int, pruned: int}
     */
    public function pruneNonMatchingPlaces(?int $competitorId = null): array
    {
        $stats = DB::transaction(function () use ($competitorId): array {
            $query = CompetitorPlace::query()
                ->with('competitor')
                ->whereNull('deleted_at')
                ->lockForUpdate();

            if ($competitorId !== null) {
                $query->where('competitor_id', $competitorId);
            }

            $rows = $query->get();
            $pruned = 0;

            foreach ($rows as $row) {
                $competitorName = $row->competitor?->name;
                if (! is_string($competitorName) || trim($competitorName) === '') {
                    continue;
                }

                if (! CompetitorNameMatcher::matches($row->name, $competitorName)) {
                    $row->delete();
                    $pruned++;
                }
            }

            return [
                'scanned' => $rows->count(),
                'pruned' => $pruned,
            ];
        });

        $this->forgetDependentCaches();

        return $stats;
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(CompetitorPlace::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('competitor_id'),
                AllowedFilter::exact('google_place_id'),
                AllowedFilter::callback('provinsi_name', function (Builder $query, mixed $value): void {
                    if (is_array($value)) {
                        return;
                    }

                    $escaped = IndexQuery::escapeLike($value);
                    if ($escaped === null) {
                        return;
                    }

                    IndexQuery::whereLike($query, 'provinsi_name', $escaped);
                }),
                AllowedFilter::callback('search', function (Builder $query, mixed $value) use ($request): void {
                    IndexQuery::applySearch($query, $value, function (Builder $searchQuery, string $escaped): void {
                        $searchQuery->where(function (Builder $likeQuery) use ($escaped): void {
                            IndexQuery::whereLike($likeQuery, 'name', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'address', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'provinsi_name', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'kabupaten_name', $escaped);
                        });
                    }, request: $request);
                }),
            ])
            ->allowedSorts(['id', 'name', 'rating', 'user_ratings_total', 'provinsi_name', 'created_at'])
            ->allowedIncludes(self::RELATIONS)
            ->defaultSort('-rating', '-user_ratings_total', 'name', 'id');
    }

    private function assertActiveCompetitor(int $competitorId): void
    {
        if (! Competitor::query()->whereNull('deleted_at')->sharedLock()->whereKey($competitorId)->exists()) {
            throw ValidationException::withMessages([
                'competitor_id' => ['Kompetitor tidak ditemukan atau sudah dihapus.'],
            ]);
        }
    }

    private function assertGooglePlaceUnique(int $competitorId, string $googlePlaceId, mixed $ignoreKey = null): void
    {
        $exists = CompetitorPlace::query()
            ->whereNull('deleted_at')
            ->where('competitor_id', $competitorId)
            ->where('google_place_id', $googlePlaceId)
            ->when($ignoreKey !== null, fn (Builder $query) => $query->whereKeyNot($ignoreKey))
            ->sharedLock()
            ->exists();

        if ($exists) {
            throw ValidationException::withMessages([
                'google_place_id' => ['Lokasi Google Place tersebut sudah tersimpan untuk kompetitor ini.'],
            ]);
        }
    }

    private function forgetDependentCaches(): void
    {
        Cache::forget(self::CACHE_KEY_LIST);
        Cache::forget(CompetitorService::CACHE_KEY_LIST);
        Cache::forget(CmoService::CACHE_KEY);
    }
}
