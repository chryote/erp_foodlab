<?php

namespace App\Modules\CFO\Services;

use App\Enums\CompanyType;
use App\Models\CapitalCompanyTransfer;
use App\Models\Company;
use App\Models\DefaultPackage;
use App\Models\Employee;
use App\Models\ExpenseItem;
use App\Models\Ingredient;
use App\Models\Item;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketContract;
use App\Models\PaymentPacketContractDocument;
use App\Models\PaymentPacketInvoice;
use App\Models\PaymentPacketItem;
use App\Models\User;
use App\Modules\CFO\Actions\SyncStakeholderUserAction;
use App\Modules\CHO\Services\PayrollItemService;
use App\Modules\CHO\Services\PayrollRunService;
use App\Services\PosSyncService;
use App\Support\ActiveCompany;
use App\Support\IndexQuery;
use App\Support\InputNormalizer;
use App\Support\UserAuthzCache;
use App\Support\WriteGuard;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class CompanyService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cfo:companies:list';

    public function __construct(
        protected SyncStakeholderUserAction $syncStakeholderUser,
        protected PosSyncService $posSyncService,
    ) {}

    /**
     * @return LengthAwarePaginator|Collection<int, Company>
     */
    public function list(Request $request, ?User $actor = null): LengthAwarePaginator|Collection
    {
        $query = $this->query($request);

        IndexQuery::applyActiveCompanyFilter($query->getEloquentBuilder(), $request, 'id');

        $allowedCompanyIds = null;
        if ($actor !== null) {
            $authz = UserAuthzCache::resolve($actor);
            if (! $authz['is_superadmin']) {
                $allowedCompanyIds = $authz['allowed_company_ids'];
            }
        }

        if (IndexQuery::isPaginated($request)) {
            if ($allowedCompanyIds !== null) {
                $query->getEloquentBuilder()->whereIn('id', $allowedCompanyIds === [] ? [-1] : $allowedCompanyIds);
            }

            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            /** @var Collection<int, Company> $cached */
            $cached = Cache::remember(self::CACHE_KEY_LIST, 60, fn () => $query->get());

            if ($allowedCompanyIds === null) {
                return $cached;
            }

            return $cached
                ->filter(static fn (Company $company): bool => in_array((int) $company->getKey(), $allowedCompanyIds, true))
                ->values();
        }

        if ($allowedCompanyIds !== null) {
            $query->getEloquentBuilder()->whereIn('id', $allowedCompanyIds === [] ? [-1] : $allowedCompanyIds);
        }

        return $query->get();
    }

    public function assertCompanyAccessible(?User $actor, Company $company): void
    {
        if ($actor !== null && ! UserAuthzCache::canAccessCompany($actor, (int) $company->getKey())) {
            throw new AuthorizationException('Anda tidak memiliki akses ke perusahaan ini.');
        }
    }

    public function createCompany(array $attributes): Company
    {
        $name = InputNormalizer::text((string) $attributes['name']) ?? '';
        $series = (int) ($attributes['series'] ?? 1);
        $rawType = $attributes['type'] ?? null;
        $typeValue = $rawType instanceof CompanyType
            ? $rawType->value
            : (string) ($rawType ?? CompanyType::Utama->value);

        if (CompanyType::tryFrom($typeValue) === null) {
            throw ValidationException::withMessages([
                'type' => ['The selected type is invalid.'],
            ]);
        }

        $company = DB::transaction(function () use ($name, $series, $typeValue): Company {
            WriteGuard::assertUniqueActive(
                Company::query(),
                'name',
                $name,
                ['series' => $series],
                'name',
                'Perusahaan dengan nama dan seri yang sama sudah terdaftar.'
            );

            $created = Company::query()->create([
                'name' => $name,
                'series' => $series,
                'type' => $typeValue,
            ]);

            $this->posSyncService->queueCompany($created);

            return $created;
        });

        $this->forgetCaches((int) $company->getKey());

        return $company;
    }

    public function updateCompany(Company $company, array $attributes): Company
    {
        if (array_key_exists('name', $attributes)) {
            $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';
        }

        if (array_key_exists('type', $attributes)) {
            $rawType = $attributes['type'];
            $typeValue = $rawType instanceof CompanyType ? $rawType->value : (string) $rawType;

            if (CompanyType::tryFrom($typeValue) === null) {
                throw ValidationException::withMessages([
                    'type' => ['The selected type is invalid.'],
                ]);
            }

            $attributes['type'] = $typeValue;
        }

        $updated = DB::transaction(function () use ($company, $attributes): Company {
            $locked = Company::query()->lockForUpdate()->findOrFail($company->getKey());

            $targetName = (string) ($attributes['name'] ?? $locked->name);
            $targetSeries = (int) ($attributes['series'] ?? $locked->series);

            WriteGuard::assertUniqueActive(
                Company::query(),
                'name',
                $targetName,
                ['series' => $targetSeries],
                'name',
                'Perusahaan dengan nama dan seri yang sama sudah terdaftar.',
                $locked->getKey()
            );

            $locked->update($attributes);
            $this->posSyncService->queueCompany($locked);

            return $locked;
        });

        $refreshed = $updated->refresh();
        ActiveCompany::forgetCompanyCache((int) $refreshed->getKey());
        if (ActiveCompany::id() === (int) $refreshed->getKey()) {
            ActiveCompany::set($refreshed);
        }

        $this->forgetCaches((int) $refreshed->getKey());

        return $refreshed;
    }

    public function deleteCompany(Company $company): void
    {
        $companyId = (int) $company->getKey();

        DB::transaction(function () use ($companyId): void {
            $locked = Company::query()->lockForUpdate()->findOrFail($companyId);

            // Soft-delete every financial/operational child before the parent.
            $outletIdsToSync = $locked->outlets()->pluck('id')->all();
            $locked->outlets()->delete();
            $locked->expenseItems()->delete();
            $locked->expenseTypes()->delete();
            $locked->expenseCategories()->delete();
            $stakeholderUserIds = $locked->capitalCompanies()
                ->whereNotNull('user_id')
                ->pluck('user_id')
                ->map(static fn ($id): int => (int) $id)
                ->unique()
                ->all();
            $capitalCompanyIds = $locked->capitalCompanies()
                ->lockForUpdate()
                ->pluck('id')
                ->all();
            if ($capitalCompanyIds !== [] && class_exists(CapitalCompanyTransfer::class) && Schema::hasTable('capital_company_transfers')) {
                CapitalCompanyTransfer::query()
                    ->whereIn('capital_company_id', $capitalCompanyIds)
                    ->lockForUpdate()
                    ->delete();
            }
            $locked->capitalCompanies()->delete();
            foreach ($stakeholderUserIds as $stakeholderUserId) {
                $this->syncStakeholderUser->revokeIfOrphaned($stakeholderUserId);
            }
            $locked->companyBankAccounts()->delete();
            $locked->companyAssets()->delete();

            // Soft-delete CHO/HR dependent records so none remain orphaned.
            $locked->payrollItems()->delete();
            $locked->payrollRuns()->delete();
            $locked->employeeAttendances()->delete();
            $locked->employeeShiftAssignments()->delete();
            $locked->employeeShifts()->delete();
            $locked->employeeTeamAssignments()->delete();
            $locked->employeeTeams()->delete();
            $employeeIdsToSync = $locked->employees()->pluck('id')->all();
            $locked->employees()->delete();

            // Soft-delete CPO dependent records so none remain orphaned.
            $itemPacketIds = $locked->itemPackets()->lockForUpdate()->pluck('id')->all();
            if ($itemPacketIds !== [] && Schema::hasTable('default_packages')) {
                $defaultPackages = DefaultPackage::query()
                    ->whereIn('item_packet_id', $itemPacketIds)
                    ->lockForUpdate()
                    ->get();

                if ($defaultPackages->isNotEmpty()) {
                    if (class_exists('App\\Models\\Ingredient') && Schema::hasTable('ingredients')) {
                        foreach ($defaultPackages as $defaultPackage) {
                            if (method_exists($defaultPackage, 'ingredients')) {
                                $defaultPackage->ingredients()->delete();
                            }
                        }
                    }

                    DefaultPackage::query()
                        ->whereIn('id', $defaultPackages->pluck('id')->all())
                        ->delete();
                }
            }
            if (Schema::hasTable('default_packages')) {
                $companyDefaultPackages = $locked->defaultPackages()->lockForUpdate()->get();
                if ($companyDefaultPackages->isNotEmpty()) {
                    if (class_exists(Ingredient::class) && Schema::hasTable('ingredients')) {
                        foreach ($companyDefaultPackages as $defaultPackage) {
                            $defaultPackage->ingredients()->delete();
                        }
                    }

                    $locked->defaultPackages()->delete();
                }
            }
            $locked->itemPackets()->delete();
            $companyItemIds = $locked->items()->lockForUpdate()->pluck('id')->all();
            if ($companyItemIds !== [] && class_exists(Ingredient::class) && Schema::hasTable('ingredients')) {
                Ingredient::query()
                    ->whereIn('item_id', $companyItemIds)
                    ->delete();
            }
            $locked->items()->delete();

            if (class_exists(PaymentPacket::class) && Schema::hasTable('payment_packets')) {
                $packetIds = PaymentPacket::query()
                    ->where('company_owner_id', $companyId)
                    ->lockForUpdate()
                    ->pluck('id')
                    ->all();

                if ($packetIds !== [] && class_exists(PaymentPacketItem::class) && Schema::hasTable('payment_packet_items')) {
                    PaymentPacketItem::query()
                        ->whereIn('payment_packet_id', $packetIds)
                        ->lockForUpdate()
                        ->delete();
                }

                if ($packetIds !== [] && class_exists(PaymentPacketContract::class) && Schema::hasTable('payment_packet_contracts')) {
                    $contractIds = PaymentPacketContract::query()
                        ->whereIn('payment_packet_id', $packetIds)
                        ->lockForUpdate()
                        ->pluck('id')
                        ->all();

                    if ($contractIds !== [] && class_exists(PaymentPacketContractDocument::class) && Schema::hasTable('payment_packet_contract_documents')) {
                        PaymentPacketContractDocument::query()
                            ->whereIn('payment_packet_contract_id', $contractIds)
                            ->lockForUpdate()
                            ->delete();
                    }

                    if ($contractIds !== []) {
                        PaymentPacketContract::query()
                            ->whereIn('id', $contractIds)
                            ->delete();
                    }
                }

                if (class_exists(PaymentPacketInvoice::class) && Schema::hasTable('payment_packet_invoices')) {
                    PaymentPacketInvoice::query()
                        ->where(function ($invoiceQuery) use ($companyId, $packetIds): void {
                            $invoiceQuery->where('company_owner_id', $companyId);
                            if ($packetIds !== []) {
                                $invoiceQuery->orWhereIn('payment_packet_id', $packetIds);
                            }
                        })
                        ->lockForUpdate()
                        ->delete();
                }

                if ($companyItemIds !== [] && class_exists(PaymentPacketItem::class) && Schema::hasTable('payment_packet_items')) {
                    PaymentPacketItem::query()
                        ->whereIn('item_id', $companyItemIds)
                        ->lockForUpdate()
                        ->delete();
                }

                if ($packetIds !== []) {
                    PaymentPacket::query()
                        ->whereIn('id', $packetIds)
                        ->delete();
                }
            } elseif ($companyItemIds !== [] && class_exists(PaymentPacketItem::class) && Schema::hasTable('payment_packet_items')) {
                PaymentPacketItem::query()
                    ->whereIn('item_id', $companyItemIds)
                    ->lockForUpdate()
                    ->delete();
            }

            if (Schema::hasTable('role_has_companies')) {
                DB::table('role_has_companies')->where('company_id', $companyId)->delete();
            }

            $locked->delete();
            $deletedOutlets = $outletIdsToSync !== []
                ? $locked->outlets()->withTrashed()->whereIn('id', $outletIdsToSync)->get()
                : [];
            $deletedEmployees = $employeeIdsToSync !== []
                ? $locked->employees()->withTrashed()->whereIn('id', $employeeIdsToSync)->get()
                : [];
            $this->posSyncService->queueCompany($locked, $deletedOutlets, $deletedEmployees);
        });

        UserAuthzCache::bumpVersion();

        ActiveCompany::forgetCompanyCache($companyId);
        if ((int) Cache::get(ActiveCompany::GLOBAL_CACHE_KEY) === $companyId) {
            Cache::forget(ActiveCompany::GLOBAL_CACHE_KEY);
        }
        $userId = auth()->id();
        if ($userId !== null && (int) Cache::get(ActiveCompany::cacheKeyForUser((int) $userId)) === $companyId) {
            Cache::forget(ActiveCompany::cacheKeyForUser((int) $userId));
        }
        if (ActiveCompany::id() === $companyId) {
            ActiveCompany::clear();
        }

        $this->forgetCaches($companyId);

        if (in_array((string) config('scout.driver', 'null'), ['meilisearch', 'collection'], true)) {
            ExpenseItem::onlyTrashed()->where('company_id', $companyId)->unsearchable();
            Employee::onlyTrashed()->where('company_id', $companyId)->unsearchable();
            Item::onlyTrashed()->where('company_id', $companyId)->unsearchable();
        }
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(Company::class, $request)
            ->allowedFilters([
                AllowedFilter::callback('search', function (Builder $query, mixed $value): void {
                    $escaped = IndexQuery::escapeLike($value);
                    if ($escaped === null) {
                        return;
                    }

                    IndexQuery::whereLike($query, 'name', $escaped);
                }),
                AllowedFilter::exact('series'),
                AllowedFilter::exact('type'),
            ])
            ->allowedSorts(['id', 'name', 'series', 'type', 'created_at', 'updated_at'])
            ->allowedIncludes(['capitalCompanies'])
            ->defaultSort('-id');
    }

    private function forgetCaches(?int $companyId = null): void
    {
        $keys = [
            self::CACHE_KEY_LIST,
            OutletService::CACHE_KEY_LIST,
            CapitalCompanyService::CACHE_KEY_LIST,
            CapitalCompanyTransferService::CACHE_KEY_LIST,
            CompanyBankAccountService::CACHE_KEY_LIST,
            CompanyAssetService::CACHE_KEY_LIST,
            ExpenseCategoryService::CACHE_KEY_LIST,
            ExpenseTypeService::CACHE_KEY_LIST,
            ExpenseItemService::CACHE_KEY_LIST,
            'erp_foodlab:cho:employees:list',
            'erp_foodlab:cho:users:list',
            'erp_foodlab:cho:roles:list',
            'erp_foodlab:cho:employee_teams:list',
            'erp_foodlab:cho:employee_team_assignments:list',
            PayrollRunService::CACHE_KEY_LIST,
            PayrollItemService::CACHE_KEY_LIST,
            'erp_foodlab:hr:employee_shifts:list',
            'erp_foodlab:hr:employee_shift_assignments:list',
            'erp_foodlab:hr:employee_attendances:list',
            'erp_foodlab:cpo:items:list',
            'erp_foodlab:cpo:item_packets:list',
            'erp_foodlab:cpo:packets:list',
            'erp_foodlab:cpo:default_packages:list',
            'erp_foodlab:cpo:ingredients:list',
            'erp_foodlab:module:cpo',
            'erp_foodlab:cmo:expeditions:list',
            'erp_foodlab:cmo:payment_packets:list',
            'erp_foodlab:cmo:payment_packet_items:list',
            'erp_foodlab:cmo:payment_packet_invoices:list',
            'erp_foodlab:cmo:payment_packet_contracts:list',
            'erp_foodlab:cmo:payment_packet_contract_documents:list',
            'erp_foodlab:module:cmo',
        ];

        if ($companyId !== null) {
            $keys[] = 'erp_foodlab:cmo:expeditions:list:owner:'.$companyId;
            $keys[] = 'erp_foodlab:cmo:payment_packets:list:owner:'.$companyId;
            $keys[] = 'erp_foodlab:cmo:payment_packet_items:list:owner:'.$companyId;
            $keys[] = 'erp_foodlab:cmo:payment_packet_invoices:list:owner:'.$companyId;
            $keys[] = 'erp_foodlab:cmo:payment_packet_contracts:list:owner:'.$companyId;
            $keys[] = 'erp_foodlab:cmo:payment_packet_contract_documents:list:owner:'.$companyId;
        }

        foreach ($keys as $key) {
            Cache::forget($key);
        }
    }
}
