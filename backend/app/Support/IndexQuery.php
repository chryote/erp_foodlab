<?php

namespace App\Support;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Laravel\Scout\Searchable;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

/**
 * Builds the standardized, Spatie-powered list query used by module services.
 *
 * Flat query parameters such as `?search=` and `?company_id=` are kept as
 * backwards-compatible aliases for `?filter[search]` and `?filter[company_id]`.
 */
final class IndexQuery
{
    public const MAX_PER_PAGE = 100;

    /**
     * @var array<int, string>
     */
    private const LEGACY_FILTERS = [
        'search',
        'company_id',
        'company_owner_id',
        'expense_category_id',
        'expense_type_id',
        'series',
        'status',
        'category',
        'period_date',
        'period_from',
        'period_to',
        'date_from',
        'date_to',
        'daterange',
        'payroll_run_id',
        'payroll_group',
        'packet_id',
        'item_id',
        'type',
        'item_type',
        'code',
        'quantity_min',
        'quantity_max',
        'brand_name',
        'packet_vendor_id',
        'packet_vendor_id_is_null',
        'packet_category_id',
        'item_packet_id',
        'default_package_id',
        'min_price',
        'max_price',
        'min_delivery_fee',
        'max_delivery_fee',
        'expedition_id',
        'payment_type',
        'payment_packet_id',
        'is_addition',
        'email',
        'min_total',
        'max_total',
        'nik',
        'phone_number',
        'provinsi_id',
        'kabupaten_kota_id',
        'kecamatan_id',
        'kelurahan_id',
        'order_id',
        'payment_status',
        'bank',
        'va_number',
        'payment_packet_contract_document_id',
        'is_signed',
        'payment_packet_contract_id',
        'document_type',
        'direction',
        'message_type',
        'recipient_phone',
        'wamid',
        'template_name',
        'year',
        'month',
        'holiday_date',
        'source',
        'date-start',
        'date-end',
        'has_company',
        'has_packet_vendor',
        'owner_type',
        'employee_id',
        'employee_name',
        'employee_team_id',
        'attendance_date',
        'sum_population_more_than',
        'island_group',
        'competitor_id',
        'google_place_id',
        'capital_company_id',
        'company_bank_account_id',
        'payment_method',
        'bank_provider',
    ];

    /**
     * @param  class-string<\Illuminate\Database\Eloquent\Model>  $modelClass
     */
    public static function make(string $modelClass, Request $request): QueryBuilder
    {
        $queryParams = $request->query();
        $filters = is_array($queryParams['filter'] ?? null) ? $queryParams['filter'] : [];

        foreach (self::LEGACY_FILTERS as $key) {
            if (! array_key_exists($key, $filters) && filled($queryParams[$key] ?? null)) {
                $filters[$key] = $queryParams[$key];
            }
        }

        if ($filters !== []) {
            $queryParams['filter'] = $filters;
        }

        return QueryBuilder::for($modelClass, $request->duplicate(query: $queryParams));
    }

    public static function isPaginated(Request $request): bool
    {
        return $request->query('per_page') !== null || $request->query('page') !== null;
    }

    /**
     * A list may only be cached when the request contains no narrowing options.
     */
    public static function isCacheable(Request $request): bool
    {
        if (self::isPaginated($request)) {
            return false;
        }

        if ($request->boolean('active_company')) {
            return false;
        }

        if ($request->filled('filter') || $request->filled('sort') || $request->filled('include')) {
            return false;
        }

        foreach (self::LEGACY_FILTERS as $key) {
            if ($request->filled($key)) {
                return false;
            }
        }

        return true;
    }

    public static function paginate(QueryBuilder $query, Request $request): LengthAwarePaginator
    {
        return $query->paginate(
            min(self::MAX_PER_PAGE, max(1, (int) ($request->query('per_page') ?? 10))),
            ['*'],
            'page',
            max(1, (int) ($request->query('page') ?? 1))
        );
    }

    public static function escapeLike(mixed $value): ?string
    {
        $trimmed = trim((string) $value);
        if ($trimmed === '') {
            return null;
        }

        return str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $trimmed);
    }

    public static function whereLike(Builder $query, string $column, string $escapedTerm, string $boolean = 'and'): Builder
    {
        $wrapped = $query->getGrammar()->wrap($column);

        return $query->whereRaw("{$wrapped} LIKE ? ESCAPE '!'", ['%'.$escapedTerm.'%'], $boolean);
    }

    public static function orWhereLike(Builder $query, string $column, string $escapedTerm): Builder
    {
        return self::whereLike($query, $column, $escapedTerm, 'or');
    }

    /**
     * Apply text search using Laravel Scout (Meilisearch / Collection) when enabled
     * on a Searchable model, falling back to SQL LIKE when Scout is disabled or when
     * the search term contains SQL wildcard/literal punctuation (`%`, `_`).
     *
     * @param  callable(Builder, string): void  $likeFallback
     * @param  array<string, int|string|bool>  $scoutFilters
     */
    public static function applySearch(
        Builder $query,
        mixed $value,
        callable $likeFallback,
        array $scoutFilters = [],
        ?Request $request = null
    ): void {
        if (is_array($value)) {
            return;
        }

        $escaped = self::escapeLike($value);
        if ($escaped === null) {
            return;
        }

        $trimmed = trim((string) $value);
        $model = $query->getModel();
        $driver = (string) config('scout.driver', 'null');

        $shouldUseScout = in_array($driver, ['meilisearch', 'collection'], true)
            && in_array(Searchable::class, class_uses_recursive($model), true)
            && strpbrk($trimmed, '%_') === false;

        if (! $shouldUseScout) {
            $likeFallback($query, $escaped);

            return;
        }

        $searchBuilder = $model::search($trimmed)->take(1000);

        $effectiveRequest = $request ?? request();
        if ($effectiveRequest instanceof Request && in_array('company_owner_id', $model->getFillable(), true)) {
            $activeCompanyId = active_company_id();
            if ($activeCompanyId !== null) {
                $scoutFilters['company_owner_id'] = $activeCompanyId;
            } elseif (! array_key_exists('company_owner_id', $scoutFilters)) {
                $requestedOwnerId = $effectiveRequest->input('filter.company_owner_id', $effectiveRequest->query('company_owner_id'));
                if (is_numeric($requestedOwnerId) && (int) $requestedOwnerId > 0) {
                    $scoutFilters['company_owner_id'] = (int) $requestedOwnerId;
                }
            }
        }

        if ($effectiveRequest instanceof Request && in_array('company_id', $model->getFillable(), true)) {
            if ($effectiveRequest->boolean('active_company')) {
                $activeCompanyId = active_company_id();
                if ($activeCompanyId === null) {
                    $query->whereRaw('1 = 0');

                    return;
                }

                $scoutFilters['company_id'] = $activeCompanyId;
            } elseif (! array_key_exists('company_id', $scoutFilters)) {
                $requestedCompanyId = $effectiveRequest->input('filter.company_id', $effectiveRequest->query('company_id'));
                if (is_numeric($requestedCompanyId) && (int) $requestedCompanyId > 0) {
                    $scoutFilters['company_id'] = (int) $requestedCompanyId;
                }
            }
        }

        foreach ($scoutFilters as $field => $filterValue) {
            $searchBuilder->where($field, $filterValue);
        }

        $ids = $searchBuilder->keys()->all();

        if ($ids === []) {
            $query->whereRaw('1 = 0');

            return;
        }

        $query->whereIn($model->getQualifiedKeyName(), $ids);
    }

    public static function applyActiveCompanyFilter(Builder $query, Request $request, string $column = 'company_id'): Builder
    {
        if (! $request->boolean('active_company')) {
            return $query;
        }

        $activeCompanyId = active_company_id();

        if ($activeCompanyId === null) {
            return $query->whereRaw('1 = 0');
        }

        if (str_contains($column, '.')) {
            [$relation, $relationColumn] = explode('.', $column, 2);

            return $query->whereHas(
                $relation,
                static fn (Builder $relationQuery): Builder => $relationQuery->where($relationColumn, $activeCompanyId)
            );
        }

        return $query->where($column, $activeCompanyId);
    }

    /**
     * Eager-load default relations unless the client explicitly requested includes.
     *
     * @param  array<int, string>  $relations
     */
    public static function withDefaultRelations(QueryBuilder $query, Request $request, array $relations): QueryBuilder
    {
        if (! $request->filled('include') && $relations !== []) {
            $query->with($relations);
        }

        return $query;
    }

    public static function parseDateFilter(mixed $value, string $field): ?string
    {
        if (is_array($value)) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                $field => ["The {$field} filter must be a valid date in YYYY-MM-DD format."],
            ]);
        }

        $raw = trim((string) $value);
        if ($raw === '') {
            return null;
        }

        $parsed = \DateTimeImmutable::createFromFormat('!Y-m-d', $raw);
        if ($parsed === false || $parsed->format('Y-m-d') !== $raw) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                $field => ["The {$field} filter must match the format YYYY-MM-DD."],
            ]);
        }

        return $raw;
    }

    /**
     * Build a boolean null/not-null AllowedFilter supporting true/false/1/0 values
     * while ignoring blank, array, or invalid inputs.
     */
    public static function nullableBooleanFilter(
        string $name,
        string $column,
        bool $trueMeansNotNull = true
    ): AllowedFilter {
        return AllowedFilter::callback($name, static function (Builder $query, mixed $value) use ($column, $trueMeansNotNull): void {
            if (is_array($value)) {
                return;
            }

            if (is_string($value) && trim($value) === '') {
                return;
            }

            $parsed = filter_var($value, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
            if ($parsed === null) {
                return;
            }

            $shouldBeNotNull = $trueMeansNotNull ? $parsed : ! $parsed;
            $shouldBeNotNull ? $query->whereNotNull($column) : $query->whereNull($column);
        });
    }
}
