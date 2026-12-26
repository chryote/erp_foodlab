<?php

namespace App\Modules\CFO\Services;

use App\Models\Company;
use App\Models\ExpenseCategory;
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

class ExpenseCategoryService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cfo:expense_categories:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = ['company'];

    /**
     * @return LengthAwarePaginator|Collection<int, ExpenseCategory>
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
            /** @var Collection<int, ExpenseCategory> $cached */
            $cached = Cache::remember(self::CACHE_KEY_LIST, 60, fn () => $query->get());

            return CompanyAccessGuard::filterCollection($cached, static fn (ExpenseCategory $cat): int => (int) $cat->company_id);
        }

        return $query->get();
    }

    public function createExpenseCategory(array $attributes): ExpenseCategory
    {
        CompanyAccessGuard::assertCanAccess((int) $attributes['company_id']);

        $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';

        $expenseCategory = DB::transaction(function () use ($attributes): ExpenseCategory {
            $companyId = (int) $attributes['company_id'];
            $this->assertActiveCompany($companyId);

            WriteGuard::assertUniqueActive(
                ExpenseCategory::query(),
                'name',
                (string) $attributes['name'],
                ['company_id' => $companyId],
                'name',
                'Kategori pengeluaran dengan nama yang sama sudah terdaftar pada perusahaan ini.'
            );

            return ExpenseCategory::query()->create($attributes);
        });

        $this->forgetCaches();

        return $expenseCategory->load(self::RELATIONS);
    }

    public function updateExpenseCategory(ExpenseCategory $expenseCategory, array $attributes): ExpenseCategory
    {
        CompanyAccessGuard::assertCanAccess((int) $expenseCategory->company_id);
        if (array_key_exists('company_id', $attributes) && $attributes['company_id'] !== null) {
            CompanyAccessGuard::assertCanAccess((int) $attributes['company_id']);
        }

        if (array_key_exists('name', $attributes)) {
            $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';
        }

        $updated = DB::transaction(function () use ($expenseCategory, $attributes): ExpenseCategory {
            $locked = ExpenseCategory::query()->lockForUpdate()->findOrFail($expenseCategory->getKey());

            $targetCompanyId = (int) ($attributes['company_id'] ?? $locked->company_id);
            if ($targetCompanyId !== (int) $locked->company_id && ($locked->expenseTypes()->exists() || $locked->expenseItems()->exists())) {
                throw ValidationException::withMessages([
                    'company_id' => [
                        'Cannot change company for an expense category that is still referenced by expense types or items.',
                    ],
                ]);
            }

            $this->assertActiveCompany($targetCompanyId);

            $targetName = (string) ($attributes['name'] ?? $locked->name);
            WriteGuard::assertUniqueActive(
                ExpenseCategory::query(),
                'name',
                $targetName,
                ['company_id' => $targetCompanyId],
                'name',
                'Kategori pengeluaran dengan nama yang sama sudah terdaftar pada perusahaan ini.',
                $locked->getKey()
            );

            $locked->update($attributes);

            return $locked;
        });

        $refreshed = $updated->refresh();

        if ($refreshed->wasChanged('name') && in_array((string) config('scout.driver', 'null'), ['meilisearch', 'collection'], true)) {
            $refreshed->expenseItems()->searchable();
        }

        $this->forgetCaches();

        return $refreshed->load(self::RELATIONS);
    }

    public function deleteExpenseCategory(ExpenseCategory $expenseCategory): void
    {
        CompanyAccessGuard::assertCanAccess((int) $expenseCategory->company_id);

        DB::transaction(function () use ($expenseCategory): void {
            $locked = ExpenseCategory::query()->lockForUpdate()->findOrFail($expenseCategory->getKey());

            if ($locked->expenseTypes()->exists() || $locked->expenseItems()->exists()) {
                throw ValidationException::withMessages([
                    'expense_category' => [
                        'This expense category is still referenced by expense types or items.',
                    ],
                ]);
            }

            $locked->delete();
        });

        $this->forgetCaches();
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(ExpenseCategory::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('company_id'),
                AllowedFilter::callback('search', function (Builder $query, mixed $value): void {
                    $escaped = IndexQuery::escapeLike($value);
                    if ($escaped === null) {
                        return;
                    }

                    IndexQuery::whereLike($query, 'name', $escaped);
                }),
            ])
            ->allowedSorts(['id', 'name', 'created_at', 'updated_at'])
            ->allowedIncludes(self::RELATIONS)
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

    private function forgetCaches(): void
    {
        Cache::forget(self::CACHE_KEY_LIST);
        Cache::forget(ExpenseTypeService::CACHE_KEY_LIST);
        Cache::forget(ExpenseItemService::CACHE_KEY_LIST);
    }
}
