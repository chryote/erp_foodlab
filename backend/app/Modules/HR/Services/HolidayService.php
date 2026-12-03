<?php

namespace App\Modules\HR\Services;

use App\Enums\HolidaySource;
use App\Models\Holiday;
use App\Support\IndexQuery;
use App\Support\InputNormalizer;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class HolidayService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:hr:holidays:list';

    /**
     * @return LengthAwarePaginator|Collection<int, Holiday>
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
    public function createHoliday(array $attributes): Holiday
    {
        $attributes = $this->normalizeAttributes($attributes);
        $attributes['source'] ??= HolidaySource::MANUAL->value;

        $holiday = DB::transaction(function () use ($attributes): Holiday {
            $this->assertUniqueHolidayDate((string) $attributes['holiday_date']);

            return Holiday::query()->create($attributes);
        });

        Cache::forget(self::CACHE_KEY_LIST);

        return $holiday->refresh();
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateHoliday(Holiday $holiday, array $attributes): Holiday
    {
        $attributes = $this->normalizeAttributes($attributes);

        $updated = DB::transaction(function () use ($holiday, $attributes): Holiday {
            $locked = Holiday::query()->lockForUpdate()->findOrFail($holiday->getKey());

            $targetDate = array_key_exists('holiday_date', $attributes)
                ? (string) $attributes['holiday_date']
                : $locked->holiday_date->format('Y-m-d');

            $this->assertUniqueHolidayDate($targetDate, $locked->getKey());

            if (! array_key_exists('source', $attributes)) {
                $attributes['source'] = HolidaySource::MANUAL->value;
            }

            $locked->update($attributes);

            return $locked;
        });

        Cache::forget(self::CACHE_KEY_LIST);

        return $updated->refresh();
    }

    public function deleteHoliday(Holiday $holiday): void
    {
        DB::transaction(function () use ($holiday): void {
            $locked = Holiday::query()->lockForUpdate()->findOrFail($holiday->getKey());
            $locked->delete();
        });

        $this->forgetListCache();
    }

    public function forgetListCache(): void
    {
        Cache::forget(self::CACHE_KEY_LIST);
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function normalizeAttributes(array $attributes): array
    {
        if (array_key_exists('name', $attributes)) {
            $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';
        }

        if (array_key_exists('notes', $attributes)) {
            $attributes['notes'] = $attributes['notes'] !== null
                ? InputNormalizer::nullableText((string) $attributes['notes'])
                : null;
        }

        if (array_key_exists('holiday_date', $attributes)) {
            $date = CarbonImmutable::parse((string) $attributes['holiday_date']);
            $attributes['holiday_date'] = $date->format('Y-m-d');
            $attributes['year'] = $date->year;
            $attributes['month'] = $date->month;
        }

        return $attributes;
    }

    private function assertUniqueHolidayDate(string $holidayDate, ?int $ignoreId = null): void
    {
        $exists = Holiday::query()
            ->whereNull('deleted_at')
            ->whereDate('holiday_date', $holidayDate)
            ->when($ignoreId !== null, fn (Builder $query) => $query->whereKeyNot($ignoreId))
            ->sharedLock()
            ->exists();

        if ($exists) {
            throw ValidationException::withMessages([
                'holiday_date' => ['Tanggal libur ini sudah terdaftar.'],
            ]);
        }
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(Holiday::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('year'),
                AllowedFilter::exact('month'),
                AllowedFilter::exact('source'),
                AllowedFilter::callback('holiday_date', function (Builder $query, mixed $value): void {
                    $trimmed = trim((string) $value);
                    if ($trimmed !== '') {
                        $query->whereDate('holiday_date', $trimmed);
                    }
                }),
                AllowedFilter::callback('search', function (Builder $query, mixed $value) use ($request): void {
                    IndexQuery::applySearch($query, $value, function (Builder $searchQuery, string $escaped): void {
                        $searchQuery->where(function (Builder $likeQuery) use ($escaped): void {
                            IndexQuery::whereLike($likeQuery, 'name', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'notes', $escaped);
                        });
                    }, request: $request);
                }),
            ])
            ->allowedSorts(['id', 'holiday_date', 'name', 'year', 'month', 'source', 'created_at'])
            ->defaultSort('holiday_date', 'id');
    }
}
