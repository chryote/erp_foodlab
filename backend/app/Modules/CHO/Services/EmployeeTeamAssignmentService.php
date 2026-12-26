<?php

namespace App\Modules\CHO\Services;

use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeTeam;
use App\Models\EmployeeTeamAssignment;
use App\Support\CompanyAccessGuard;
use App\Support\IndexQuery;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class EmployeeTeamAssignmentService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cho:employee_team_assignments:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = ['company', 'employeeTeam', 'employee', 'employee.employeePosition'];

    /**
     * @return LengthAwarePaginator|Collection<int, EmployeeTeamAssignment>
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
            /** @var Collection<int, EmployeeTeamAssignment> $cached */
            $cached = Cache::remember(self::CACHE_KEY_LIST, 60, fn () => $query->get());

            return CompanyAccessGuard::filterCollection($cached, static fn (EmployeeTeamAssignment $a): int => (int) $a->company_id);
        }

        return $query->get();
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createEmployeeTeamAssignment(array $attributes): EmployeeTeamAssignment
    {
        CompanyAccessGuard::assertCanAccess((int) $attributes['company_id']);

        $assignment = DB::transaction(function () use ($attributes): EmployeeTeamAssignment {
            $resolved = $this->resolveAndLockContext($attributes);

            return EmployeeTeamAssignment::query()->create($resolved);
        });

        $this->forgetCaches();

        return $assignment->load(self::RELATIONS);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateEmployeeTeamAssignment(
        EmployeeTeamAssignment $employeeTeamAssignment,
        array $attributes
    ): EmployeeTeamAssignment {
        CompanyAccessGuard::assertCanAccess((int) $employeeTeamAssignment->company_id);
        if (array_key_exists('company_id', $attributes) && $attributes['company_id'] !== null) {
            CompanyAccessGuard::assertCanAccess((int) $attributes['company_id']);
        }

        $updated = DB::transaction(function () use ($employeeTeamAssignment, $attributes): EmployeeTeamAssignment {
            $locked = EmployeeTeamAssignment::query()
                ->lockForUpdate()
                ->findOrFail($employeeTeamAssignment->getKey());

            $resolved = $this->resolveAndLockContext($attributes, $locked);
            $locked->update($resolved);

            return $locked;
        });

        $this->forgetCaches();

        return $updated->refresh()->load(self::RELATIONS);
    }

    public function deleteEmployeeTeamAssignment(EmployeeTeamAssignment $employeeTeamAssignment): void
    {
        CompanyAccessGuard::assertCanAccess((int) $employeeTeamAssignment->company_id);

        DB::transaction(function () use ($employeeTeamAssignment): void {
            $locked = EmployeeTeamAssignment::query()
                ->lockForUpdate()
                ->findOrFail($employeeTeamAssignment->getKey());
            $locked->delete();
        });

        $this->forgetCaches();
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function resolveAndLockContext(array $attributes, ?EmployeeTeamAssignment $existing = null): array
    {
        $companyId = (int) ($attributes['company_id'] ?? $existing?->company_id ?? 0);
        $teamId = (int) ($attributes['employee_team_id'] ?? $existing?->employee_team_id ?? 0);
        $employeeId = (int) ($attributes['employee_id'] ?? $existing?->employee_id ?? 0);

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

        $teamExists = EmployeeTeam::query()
            ->whereNull('deleted_at')
            ->where('company_id', $companyId)
            ->sharedLock()
            ->whereKey($teamId)
            ->exists();

        if (! $teamExists) {
            throw ValidationException::withMessages([
                'employee_team_id' => ['The selected employee team is invalid for this company.'],
            ]);
        }

        $employeeExists = Employee::query()
            ->whereNull('deleted_at')
            ->where('company_id', $companyId)
            ->sharedLock()
            ->whereKey($employeeId)
            ->exists();

        if (! $employeeExists) {
            throw ValidationException::withMessages([
                'employee_id' => ['The selected employee is invalid for this company.'],
            ]);
        }

        $duplicate = EmployeeTeamAssignment::query()
            ->whereNull('deleted_at')
            ->where('company_id', $companyId)
            ->where('employee_id', $employeeId)
            ->when($existing !== null, fn ($q) => $q->whereKeyNot($existing->getKey()))
            ->sharedLock()
            ->exists();

        if ($duplicate) {
            throw ValidationException::withMessages([
                'employee_id' => ['Karyawan ini sudah tergabung ke dalam sebuah tim pada perusahaan ini.'],
            ]);
        }

        return $attributes;
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(EmployeeTeamAssignment::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('company_id'),
                AllowedFilter::exact('employee_team_id'),
                AllowedFilter::exact('employee_id'),
                AllowedFilter::callback('search', function (Builder $query, mixed $value) use ($request): void {
                    IndexQuery::applySearch($query, $value, function (Builder $searchQuery, string $escaped): void {
                        $searchQuery->where(function (Builder $likeQuery) use ($escaped): void {
                            $likeQuery->whereHas(
                                'employee',
                                fn (Builder $empQuery) => IndexQuery::whereLike($empQuery, 'name', $escaped)
                            );
                            $likeQuery->orWhereHas(
                                'employeeTeam',
                                fn (Builder $teamQuery) => IndexQuery::whereLike($teamQuery, 'name', $escaped)
                            );
                        });
                    }, request: $request);
                }),
            ])
            ->allowedSorts(['id', 'employee_team_id', 'employee_id', 'created_at'])
            ->allowedIncludes(self::RELATIONS)
            ->defaultSort('-id');
    }

    private function forgetCaches(): void
    {
        Cache::forget(self::CACHE_KEY_LIST);
        Cache::forget(EmployeeTeamService::CACHE_KEY_LIST);
        Cache::forget(EmployeeService::CACHE_KEY_LIST);
        Cache::forget('erp_foodlab:hr:employee_attendances:list');
    }
}
