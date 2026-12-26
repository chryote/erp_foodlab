<?php

namespace App\Modules\CFO\Services;

use App\Enums\BankProvider;
use App\Models\Company;
use App\Models\CompanyBankAccount;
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

class CompanyBankAccountService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cfo:company_bank_accounts:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = ['company'];

    /**
     * @return LengthAwarePaginator|Collection<int, CompanyBankAccount>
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
            /** @var Collection<int, CompanyBankAccount> $cached */
            $cached = Cache::remember(self::CACHE_KEY_LIST, 60, fn () => $query->get());

            return CompanyAccessGuard::filterCollection($cached, static fn (CompanyBankAccount $acc): int => (int) $acc->company_id);
        }

        return $query->get();
    }

    public function createCompanyBankAccount(array $attributes): CompanyBankAccount
    {
        CompanyAccessGuard::assertCanAccess((int) $attributes['company_id']);

        $attributes['bank_provider'] = InputNormalizer::text((string) $attributes['bank_provider']) ?? '';
        $attributes['account_number'] = InputNormalizer::text((string) $attributes['account_number']) ?? '';

        $account = DB::transaction(function () use ($attributes): CompanyBankAccount {
            $companyId = (int) $attributes['company_id'];
            $this->assertActiveCompany($companyId);

            WriteGuard::assertUniqueActive(
                CompanyBankAccount::query(),
                'account_number',
                (string) $attributes['account_number'],
                [
                    'company_id' => $companyId,
                    'bank_provider' => (string) $attributes['bank_provider'],
                ],
                'account_number',
                'Rekening dengan bank dan nomor rekening yang sama sudah terdaftar pada perusahaan ini.'
            );

            return CompanyBankAccount::query()->create($attributes);
        });

        $this->forgetCaches();

        return $account->load(self::RELATIONS);
    }

    public function updateCompanyBankAccount(CompanyBankAccount $companyBankAccount, array $attributes): CompanyBankAccount
    {
        CompanyAccessGuard::assertCanAccess((int) $companyBankAccount->company_id);
        if (array_key_exists('company_id', $attributes) && $attributes['company_id'] !== null) {
            CompanyAccessGuard::assertCanAccess((int) $attributes['company_id']);
        }

        if (array_key_exists('bank_provider', $attributes)) {
            $attributes['bank_provider'] = InputNormalizer::text((string) $attributes['bank_provider']) ?? '';
        }

        if (array_key_exists('account_number', $attributes)) {
            $attributes['account_number'] = InputNormalizer::text((string) $attributes['account_number']) ?? '';
        }

        $updated = DB::transaction(function () use ($companyBankAccount, $attributes): CompanyBankAccount {
            $locked = CompanyBankAccount::query()->lockForUpdate()->findOrFail($companyBankAccount->getKey());

            $targetCompanyId = (int) ($attributes['company_id'] ?? $locked->company_id);
            if ($targetCompanyId !== (int) $locked->company_id && $locked->capitalTransfers()->exists()) {
                throw ValidationException::withMessages([
                    'company_id' => [
                        'Cannot change company for a bank account that is still referenced by capital transfer records.',
                    ],
                ]);
            }

            $this->assertActiveCompany($targetCompanyId);

            $lockedProvider = $locked->bank_provider instanceof BankProvider
                ? $locked->bank_provider->value
                : (string) $locked->bank_provider;
            $targetProvider = (string) ($attributes['bank_provider'] ?? $lockedProvider);
            $targetAccountNumber = (string) ($attributes['account_number'] ?? $locked->account_number);

            WriteGuard::assertUniqueActive(
                CompanyBankAccount::query(),
                'account_number',
                $targetAccountNumber,
                [
                    'company_id' => $targetCompanyId,
                    'bank_provider' => $targetProvider,
                ],
                'account_number',
                'Rekening dengan bank dan nomor rekening yang sama sudah terdaftar pada perusahaan ini.',
                $locked->getKey()
            );

            $locked->update($attributes);

            return $locked;
        });

        $this->forgetCaches();

        return $updated->refresh()->load(self::RELATIONS);
    }

    public function deleteCompanyBankAccount(CompanyBankAccount $companyBankAccount): void
    {
        CompanyAccessGuard::assertCanAccess((int) $companyBankAccount->company_id);

        DB::transaction(function () use ($companyBankAccount): void {
            $locked = CompanyBankAccount::query()->lockForUpdate()->findOrFail($companyBankAccount->getKey());

            if ($locked->capitalTransfers()->exists()) {
                throw ValidationException::withMessages([
                    'company_bank_account' => [
                        'Rekening ini masih digunakan pada catatan pembagian transfer modal pemegang saham.',
                    ],
                ]);
            }

            $locked->delete();
        });

        $this->forgetCaches();
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(CompanyBankAccount::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('company_id'),
                AllowedFilter::exact('bank_provider'),
                AllowedFilter::callback('search', function (Builder $query, mixed $value): void {
                    $escaped = IndexQuery::escapeLike($value);
                    if ($escaped === null) {
                        return;
                    }

                    $query->where(function (Builder $searchQuery) use ($escaped): void {
                        IndexQuery::whereLike($searchQuery, 'bank_provider', $escaped);
                        IndexQuery::orWhereLike($searchQuery, 'account_number', $escaped);
                        $searchQuery->orWhereHas(
                            'company',
                            fn (Builder $companyQuery) => IndexQuery::whereLike($companyQuery, 'name', $escaped)
                        );
                    });
                }),
            ])
            ->allowedSorts(['id', 'bank_provider', 'account_number', 'created_at', 'updated_at'])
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
        Cache::forget(CapitalCompanyTransferService::CACHE_KEY_LIST);
    }
}
