<?php

namespace App\Modules\CFO\Services;

use App\Models\Company;
use App\Models\ExpenseCategory;
use App\Models\ExpenseType;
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

class ExpenseTypeService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cfo:expense_types:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = ['expenseCategory', 'company'];

    /**
     * @return LengthAwarePaginator|Collection<int, ExpenseType>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations(
            $this->query($request),
            $request,
            self::RELATIONS
        );

        IndexQuery::applyActiveCompanyFilter($query->getEloquentBuilder(), $request);
        CompanyAccessGuard::scopeQuery($query->getEloquentBuilder());

        if (IndexQuery::isPaginated($request)) {
            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            /** @var Collection<int, ExpenseType> $cached */
            $cached = Cache::remember(self::CACHE_KEY_LIST, 60, fn () => $query->get());

            return CompanyAccessGuard::filterCollection($cached, static fn (ExpenseType $type): int => (int) $type->company_id);
        }

        return $query->get();
    }

    public function createExpenseType(array $attributes): ExpenseType
    {
        CompanyAccessGuard::assertCanAccess((int) $attributes['company_id']);

        $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';

        $expenseType = DB::transaction(function () use ($attributes): ExpenseType {
            $companyId = (int) $attributes['company_id'];
            $categoryId = (int) $attributes['expense_category_id'];

            $this->assertActiveParents($companyId, $categoryId);

            WriteGuard::assertUniqueActive(
                ExpenseType::query(),
                'name',
                (string) $attributes['name'],
                [
                    'company_id' => $companyId,
                    'expense_category_id' => $categoryId,
                ],
                'name',
                'Tipe pengeluaran dengan nama yang sama sudah terdaftar pada kategori ini.'
            );

            return ExpenseType::query()->create($attributes);
        });

        $this->forgetCaches();

        return $expenseType->load(self::RELATIONS);
    }

    public function updateExpenseType(ExpenseType $expenseType, array $attributes): ExpenseType
    {
        CompanyAccessGuard::assertCanAccess((int) $expenseType->company_id);
        if (array_key_exists('company_id', $attributes) && $attributes['company_id'] !== null) {
            CompanyAccessGuard::assertCanAccess((int) $attributes['company_id']);
        }

        if (array_key_exists('name', $attributes)) {
            $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';
        }

        $updated = DB::transaction(function () use ($expenseType, $attributes): ExpenseType {
            $locked = ExpenseType::query()->lockForUpdate()->findOrFail($expenseType->getKey());

            $targetCompanyId = (int) ($attributes['company_id'] ?? $locked->company_id);
            $targetCategoryId = (int) ($attributes['expense_category_id'] ?? $locked->expense_category_id);

            if (
                ($targetCompanyId !== (int) $locked->company_id || $targetCategoryId !== (int) $locked->expense_category_id)
                && $locked->expenseItems()->exists()
            ) {
                $field = $targetCompanyId !== (int) $locked->company_id ? 'company_id' : 'expense_category_id';

                throw ValidationException::withMessages([
                    $field => [
                        'Cannot reassign company or category for an expense type that is still referenced by expense items.',
                    ],
                ]);
            }

            $this->assertActiveParents($targetCompanyId, $targetCategoryId);

            $targetName = (string) ($attributes['name'] ?? $locked->name);
            WriteGuard::assertUniqueActive(
                ExpenseType::query(),
                'name',
                $targetName,
                [
                    'company_id' => $targetCompanyId,
                    'expense_category_id' => $targetCategoryId,
                ],
                'name',
                'Tipe pengeluaran dengan nama yang sama sudah terdaftar pada kategori ini.',
                $locked->getKey()
            );

            $locked->update($attributes);

            return $locked;
        });

        $refreshed = $updated->refresh();

        if ($refreshed->wasChanged(['name', 'expense_category_id']) && in_array((string) config('scout.driver', 'null'), ['meilisearch', 'collection'], true)) {
            $refreshed->expenseItems()->searchable();
        }

        $this->forgetCaches();

        return $refreshed->load(self::RELATIONS);
    }

    public function deleteExpenseType(ExpenseType $expenseType): void
    {
        CompanyAccessGuard::assertCanAccess((int) $expenseType->company_id);

        DB::transaction(function () use ($expenseType): void {
            $locked = ExpenseType::query()->lockForUpdate()->findOrFail($expenseType->getKey());

            if ($locked->expenseItems()->exists()) {
                throw ValidationException::withMessages([
                    'expense_type' => [
                        'This expense type is still referenced by expense items.',
                    ],
                ]);
            }

            $locked->delete();
        });

        $this->forgetCaches();
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(ExpenseType::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('company_id'),
                AllowedFilter::exact('expense_category_id'),
                AllowedFilter::callback('search', function (Builder $query, mixed $value): void {
                    $escaped = IndexQuery::escapeLike($value);
                    if ($escaped === null) {
                        return;
                    }

                    $query->where(function (Builder $searchQuery) use ($escaped): void {
                        IndexQuery::whereLike($searchQuery, 'name', $escaped);
                        $searchQuery->orWhereHas(
                            'expenseCategory',
                            fn (Builder $categoryQuery) => IndexQuery::whereLike($categoryQuery, 'name', $escaped)
                        );
                    });
                }),
            ])
            ->allowedSorts(['id', 'name', 'created_at', 'updated_at'])
            ->allowedIncludes(self::RELATIONS)
            ->defaultSort('-id');
    }

    private function assertActiveParents(int $companyId, int $categoryId): void
    {
        $companyExists = Company::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->whereKey($companyId)
            ->exists();

        if (! $companyExists) {
            throw ValidationException::withMessages([
                'company_id' => ['The selected company is invalid or has been deleted.'],
            ]);
        }

        $categoryExists = ExpenseCategory::query()
            ->whereNull('deleted_at')
            ->where('company_id', $companyId)
            ->sharedLock()
            ->whereKey($categoryId)
            ->exists();

        if (! $categoryExists) {
            throw ValidationException::withMessages([
                'expense_category_id' => ['The selected expense category is invalid for this company.'],
            ]);
        }
    }

    private function forgetCaches(): void
    {
        Cache::forget(self::CACHE_KEY_LIST);
        Cache::forget(ExpenseItemService::CACHE_KEY_LIST);
    }
}
