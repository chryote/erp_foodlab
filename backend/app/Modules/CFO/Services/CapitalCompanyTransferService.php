<?php

namespace App\Modules\CFO\Services;

use App\Enums\CapitalTransferMethod;
use App\Models\CapitalCompany;
use App\Models\CapitalCompanyTransfer;
use App\Models\CompanyBankAccount;
use App\Support\CompanyAccessGuard;
use App\Support\IndexQuery;
use App\Support\InputNormalizer;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class CapitalCompanyTransferService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cfo:capital_company_transfers:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = ['capitalCompany', 'companyBankAccount'];

    /**
     * @return LengthAwarePaginator|Collection<int, CapitalCompanyTransfer>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations($this->query($request), $request, self::RELATIONS);

        IndexQuery::applyActiveCompanyFilter($query->getEloquentBuilder(), $request, 'capitalCompany.company_id');
        CompanyAccessGuard::scopeQuery($query->getEloquentBuilder(), 'capitalCompany.company_id');

        if (IndexQuery::isPaginated($request)) {
            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            /** @var Collection<int, CapitalCompanyTransfer> $cached */
            $cached = Cache::remember(self::CACHE_KEY_LIST, 60, fn () => $query->get());

            return CompanyAccessGuard::filterCollection(
                $cached,
                static fn (CapitalCompanyTransfer $transfer): ?int => $transfer->capitalCompany?->company_id !== null
                    ? (int) $transfer->capitalCompany->company_id
                    : null
            );
        }

        return $query->get();
    }

    /**
     * @return array{items: LengthAwarePaginator|Collection<int, CapitalCompanyTransfer>, total_transferred: float}
     */
    public function listWithTotal(Request $request): array
    {
        $items = $this->list($request);

        $totalTransferred = $items instanceof LengthAwarePaginator
            ? $this->totalTransferred($request)
            : round((float) $items->sum('amount'), 2);

        return [
            'items' => $items,
            'total_transferred' => $totalTransferred,
        ];
    }

    public function totalTransferred(Request $request): float
    {
        $query = $this->query($request);

        IndexQuery::applyActiveCompanyFilter($query->getEloquentBuilder(), $request, 'capitalCompany.company_id');
        CompanyAccessGuard::scopeQuery($query->getEloquentBuilder(), 'capitalCompany.company_id');

        return round((float) $query->sum('amount'), 2);
    }

    public function createTransfer(array $attributes): CapitalCompanyTransfer
    {
        if (array_key_exists('notes', $attributes)) {
            $attributes['notes'] = $attributes['notes'] !== null
                ? InputNormalizer::nullableText((string) $attributes['notes'])
                : null;
        }

        $transfer = DB::transaction(function () use ($attributes): CapitalCompanyTransfer {
            return CapitalCompanyTransfer::query()->create($this->resolveAndLockParents($attributes));
        });

        Cache::forget(self::CACHE_KEY_LIST);

        return $transfer->load(self::RELATIONS);
    }

    public function updateTransfer(CapitalCompanyTransfer $transfer, array $attributes): CapitalCompanyTransfer
    {
        if (array_key_exists('notes', $attributes)) {
            $attributes['notes'] = $attributes['notes'] !== null
                ? InputNormalizer::nullableText((string) $attributes['notes'])
                : null;
        }

        $updated = DB::transaction(function () use ($transfer, $attributes): CapitalCompanyTransfer {
            $locked = CapitalCompanyTransfer::query()->lockForUpdate()->findOrFail($transfer->getKey());
            $locked->update($this->resolveAndLockParents($attributes, $locked));

            return $locked;
        });

        Cache::forget(self::CACHE_KEY_LIST);

        return $updated->refresh()->load(self::RELATIONS);
    }

    public function deleteTransfer(CapitalCompanyTransfer $transfer): void
    {
        $transfer->loadMissing('capitalCompany');
        CompanyAccessGuard::assertCanAccess(
            $transfer->capitalCompany?->company_id !== null ? (int) $transfer->capitalCompany->company_id : null
        );

        DB::transaction(function () use ($transfer): void {
            $locked = CapitalCompanyTransfer::query()->lockForUpdate()->findOrFail($transfer->getKey());
            $locked->delete();
        });

        Cache::forget(self::CACHE_KEY_LIST);
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(CapitalCompanyTransfer::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('capital_company_id'),
                AllowedFilter::exact('company_bank_account_id'),
                AllowedFilter::exact('payment_method'),
                AllowedFilter::callback('company_id', function (Builder $query, mixed $value): void {
                    if (! is_numeric($value)) {
                        return;
                    }
                    $companyId = (int) $value;
                    $query->whereHas(
                        'capitalCompany',
                        static fn (Builder $capitalQuery) => $capitalQuery->where('company_id', $companyId)
                    );
                }),
                AllowedFilter::callback('search', function (Builder $query, mixed $value): void {
                    $escaped = IndexQuery::escapeLike($value);
                    if ($escaped === null) {
                        return;
                    }

                    $raw = trim((string) $value);

                    $query->where(function (Builder $searchQuery) use ($escaped, $raw): void {
                        IndexQuery::whereLike($searchQuery, 'payment_method', $escaped);
                        IndexQuery::orWhereLike($searchQuery, 'notes', $escaped);

                        if (is_numeric($raw)) {
                            $searchQuery->orWhere('amount', '=', round((float) $raw, 2));
                        }

                        $searchQuery->orWhereHas('companyBankAccount', function (Builder $accountQuery) use ($escaped): void {
                            IndexQuery::whereLike($accountQuery, 'bank_provider', $escaped);
                            IndexQuery::orWhereLike($accountQuery, 'account_number', $escaped);
                        });

                        $searchQuery->orWhereHas(
                            'capitalCompany',
                            static fn (Builder $capitalQuery) => IndexQuery::whereLike($capitalQuery, 'stakeholder_name', $escaped)
                        );
                    });
                }),
            ])
            ->allowedSorts(['id', 'payment_method', 'amount', 'created_at', 'updated_at'])
            ->allowedIncludes(self::RELATIONS)
            ->defaultSort('-id');
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function resolveAndLockParents(array $attributes, ?CapitalCompanyTransfer $existing = null): array
    {
        $capitalCompanyId = (int) ($attributes['capital_company_id'] ?? $existing?->capital_company_id ?? 0);

        $capitalCompany = CapitalCompany::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->find($capitalCompanyId);

        if ($capitalCompany === null) {
            throw ValidationException::withMessages([
                'capital_company_id' => ['The selected stakeholder record is invalid or has been deleted.'],
            ]);
        }

        if ($existing !== null) {
            $existing->loadMissing('capitalCompany');
            CompanyAccessGuard::assertCanAccess(
                $existing->capitalCompany?->company_id !== null ? (int) $existing->capitalCompany->company_id : null
            );
        }
        CompanyAccessGuard::assertCanAccess((int) $capitalCompany->company_id);

        $existingMethod = $existing?->payment_method instanceof CapitalTransferMethod
            ? $existing->payment_method->value
            : $existing?->payment_method;
        $method = (string) ($attributes['payment_method'] ?? $existingMethod ?? '');

        if ($method === CapitalTransferMethod::Tunai->value) {
            $attributes['company_bank_account_id'] = null;

            return $attributes;
        }

        $bankAccountId = array_key_exists('company_bank_account_id', $attributes)
            ? ($attributes['company_bank_account_id'] !== null ? (int) $attributes['company_bank_account_id'] : null)
            : $existing?->company_bank_account_id;

        if ($bankAccountId === null || $bankAccountId <= 0) {
            throw ValidationException::withMessages([
                'company_bank_account_id' => ['Rekening perusahaan wajib dipilih untuk metode Transfer.'],
            ]);
        }

        $bankAccount = CompanyBankAccount::query()
            ->whereNull('deleted_at')
            ->where('company_id', (int) $capitalCompany->company_id)
            ->sharedLock()
            ->find($bankAccountId);

        if ($bankAccount === null) {
            throw ValidationException::withMessages([
                'company_bank_account_id' => ['Rekening perusahaan tidak ditemukan atau tidak sesuai dengan perusahaan pemegang saham.'],
            ]);
        }

        $attributes['company_bank_account_id'] = (int) $bankAccount->getKey();

        return $attributes;
    }
}
