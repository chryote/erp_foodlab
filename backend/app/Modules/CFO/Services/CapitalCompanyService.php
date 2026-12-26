<?php

namespace App\Modules\CFO\Services;

use App\Models\CapitalCompany;
use App\Models\Company;
use App\Modules\CFO\Actions\SyncStakeholderUserAction;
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

class CapitalCompanyService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cfo:capital_companies:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = ['company'];

    public function __construct(
        protected SyncStakeholderUserAction $syncStakeholderUser,
    ) {}

    /**
     * @return LengthAwarePaginator|Collection<int, CapitalCompany>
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
            /** @var Collection<int, CapitalCompany> $cached */
            $cached = Cache::remember(self::CACHE_KEY_LIST, 60, fn () => $query->get());

            return CompanyAccessGuard::filterCollection($cached, static fn (CapitalCompany $row): int => (int) $row->company_id);
        }

        return $query->get();
    }

    /**
     * Fetch list results together with total_capital, avoiding a duplicate SUM
     * query when the unpaginated collection is already loaded or cached.
     *
     * @return array{items: LengthAwarePaginator|Collection<int, CapitalCompany>, total_capital: float}
     */
    public function listWithTotal(Request $request): array
    {
        $items = $this->list($request);

        $totalCapital = $items instanceof LengthAwarePaginator
            ? $this->totalCapital($request)
            : round((float) $items->sum('capital'), 2);

        return [
            'items' => $items,
            'total_capital' => $totalCapital,
        ];
    }

    public function totalCapital(Request $request): float
    {
        $query = $this->query($request);

        IndexQuery::applyActiveCompanyFilter($query->getEloquentBuilder(), $request);
        CompanyAccessGuard::scopeQuery($query->getEloquentBuilder());

        return round((float) $query->sum('capital'), 2);
    }

    public function createCapitalCompany(array $attributes): CapitalCompany
    {
        CompanyAccessGuard::assertCanAccess((int) $attributes['company_id']);

        $attributes['stakeholder_name'] = InputNormalizer::text((string) $attributes['stakeholder_name']) ?? '';
        foreach (['bank_name', 'bank_account_number'] as $nullableField) {
            if (array_key_exists($nullableField, $attributes)) {
                $attributes[$nullableField] = $attributes[$nullableField] !== null
                    ? InputNormalizer::nullableText((string) $attributes[$nullableField])
                    : null;
            }
        }

        $capitalCompany = DB::transaction(function () use ($attributes): CapitalCompany {
            $companyId = (int) $attributes['company_id'];
            $this->assertActiveCompany($companyId);

            WriteGuard::assertUniqueActive(
                CapitalCompany::query(),
                'stakeholder_name',
                (string) $attributes['stakeholder_name'],
                ['company_id' => $companyId],
                'stakeholder_name',
                'Pemegang saham dengan nama yang sama sudah terdaftar pada perusahaan ini.'
            );

            $userId = $this->syncStakeholderUser->createForAttributes($attributes);
            if ($userId !== null) {
                $attributes['user_id'] = $userId;
            }

            return CapitalCompany::query()->create($attributes);
        });

        Cache::forget(self::CACHE_KEY_LIST);

        return $capitalCompany->load([...self::RELATIONS, 'user']);
    }

    public function updateCapitalCompany(CapitalCompany $capitalCompany, array $attributes): CapitalCompany
    {
        CompanyAccessGuard::assertCanAccess((int) $capitalCompany->company_id);
        if (array_key_exists('company_id', $attributes) && $attributes['company_id'] !== null) {
            CompanyAccessGuard::assertCanAccess((int) $attributes['company_id']);
        }

        if (array_key_exists('stakeholder_name', $attributes)) {
            $attributes['stakeholder_name'] = InputNormalizer::text((string) $attributes['stakeholder_name']) ?? '';
        }
        foreach (['bank_name', 'bank_account_number'] as $nullableField) {
            if (array_key_exists($nullableField, $attributes)) {
                $attributes[$nullableField] = $attributes[$nullableField] !== null
                    ? InputNormalizer::nullableText((string) $attributes[$nullableField])
                    : null;
            }
        }

        $updated = DB::transaction(function () use ($capitalCompany, $attributes): CapitalCompany {
            $locked = CapitalCompany::query()->lockForUpdate()->findOrFail($capitalCompany->getKey());
            $previousName = (string) $locked->stakeholder_name;
            $companyId = (int) ($attributes['company_id'] ?? $locked->company_id);
            $this->assertActiveCompany($companyId);

            $targetStakeholder = (string) ($attributes['stakeholder_name'] ?? $locked->stakeholder_name);
            WriteGuard::assertUniqueActive(
                CapitalCompany::query(),
                'stakeholder_name',
                $targetStakeholder,
                ['company_id' => $companyId],
                'stakeholder_name',
                'Pemegang saham dengan nama yang sama sudah terdaftar pada perusahaan ini.',
                $locked->getKey()
            );

            $locked->update($attributes);

            if (array_key_exists('stakeholder_name', $attributes) || $locked->user_id === null) {
                $this->syncStakeholderUser->syncForUpdatedStakeholder($locked, $previousName);
            }

            return $locked;
        });

        Cache::forget(self::CACHE_KEY_LIST);

        return $updated->refresh()->load([...self::RELATIONS, 'user']);
    }

    public function deleteCapitalCompany(CapitalCompany $capitalCompany): void
    {
        CompanyAccessGuard::assertCanAccess((int) $capitalCompany->company_id);

        DB::transaction(function () use ($capitalCompany): void {
            $locked = CapitalCompany::query()->lockForUpdate()->findOrFail($capitalCompany->getKey());
            $userId = $locked->user_id;
            $locked->transfers()->delete();
            $locked->delete();

            if ($userId !== null) {
                $this->syncStakeholderUser->revokeIfOrphaned((int) $userId);
            }
        });

        Cache::forget(self::CACHE_KEY_LIST);
        Cache::forget(CapitalCompanyTransferService::CACHE_KEY_LIST);
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(CapitalCompany::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('company_id'),
                AllowedFilter::callback('search', function (Builder $query, mixed $value): void {
                    $escaped = IndexQuery::escapeLike($value);
                    if ($escaped === null) {
                        return;
                    }

                    $raw = trim((string) $value);

                    $query->where(function (Builder $searchQuery) use ($escaped, $raw): void {
                        IndexQuery::whereLike($searchQuery, 'stakeholder_name', $escaped);
                        IndexQuery::orWhereLike($searchQuery, 'bank_name', $escaped);
                        IndexQuery::orWhereLike($searchQuery, 'bank_account_number', $escaped);

                        if (is_numeric($raw)) {
                            $searchQuery->orWhere('capital', '=', round((float) $raw, 2));
                        }

                        $searchQuery->orWhereHas(
                            'company',
                            fn (Builder $companyQuery) => IndexQuery::whereLike($companyQuery, 'name', $escaped)
                        );
                    });
                }),
            ])
            ->allowedSorts(['id', 'stakeholder_name', 'bank_name', 'bank_account_number', 'capital', 'created_at', 'updated_at'])
            ->allowedIncludes([...self::RELATIONS, 'user'])
            ->defaultSort('-id');
    }

    private function assertActiveCompany(int $companyId): void
    {
        $exists = Company::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->whereKey($companyId)
            ->exists();

        if (! $exists) {
            throw ValidationException::withMessages([
                'company_id' => ['The selected company is invalid or has been deleted.'],
            ]);
        }
    }
}
