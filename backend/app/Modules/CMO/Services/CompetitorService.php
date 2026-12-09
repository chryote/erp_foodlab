<?php

namespace App\Modules\CMO\Services;

use App\Models\Competitor;
use App\Support\IndexQuery;
use App\Support\InputNormalizer;
use App\Support\WriteGuard;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class CompetitorService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cmo:competitors:list';

    /**
     * @return LengthAwarePaginator|Collection<int, Competitor>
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
    public function createCompetitor(array $attributes): Competitor
    {
        $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';

        $competitor = DB::transaction(function () use ($attributes): Competitor {
            WriteGuard::assertUniqueActive(
                Competitor::query(),
                'name',
                (string) $attributes['name'],
                [],
                'name',
                'Kompetitor dengan nama yang sama sudah terdaftar.'
            );

            return Competitor::query()->create($attributes);
        });

        $this->forgetDependentCaches();

        return $competitor->loadCount('places');
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateCompetitor(Competitor $competitor, array $attributes): Competitor
    {
        if (array_key_exists('name', $attributes)) {
            $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';
        }

        $updated = DB::transaction(function () use ($competitor, $attributes): Competitor {
            $locked = Competitor::query()->lockForUpdate()->findOrFail($competitor->getKey());

            $targetName = (string) ($attributes['name'] ?? $locked->name);
            WriteGuard::assertUniqueActive(
                Competitor::query(),
                'name',
                $targetName,
                [],
                'name',
                'Kompetitor dengan nama yang sama sudah terdaftar.',
                $locked->getKey()
            );

            $locked->update($attributes);

            return $locked;
        });

        $this->forgetDependentCaches();

        return $updated->refresh()->loadCount('places');
    }

    public function deleteCompetitor(Competitor $competitor): void
    {
        DB::transaction(function () use ($competitor): void {
            $locked = Competitor::query()->lockForUpdate()->findOrFail($competitor->getKey());
            $locked->places()->lockForUpdate()->delete();
            $locked->delete();
        });

        $this->forgetDependentCaches();
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(Competitor::class, $request)
            ->withCount('places')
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
            ->allowedSorts(['id', 'name', 'created_at', 'places_count'])
            ->allowedIncludes(['places'])
            ->defaultSort('name', 'id');
    }

    private function forgetDependentCaches(): void
    {
        Cache::forget(self::CACHE_KEY_LIST);
        Cache::forget(CompetitorPlaceService::CACHE_KEY_LIST);
        Cache::forget(CmoService::CACHE_KEY);
    }
}
