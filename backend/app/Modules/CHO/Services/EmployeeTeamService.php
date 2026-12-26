<?php

namespace App\Modules\CHO\Services;

use App\Models\Company;
use App\Models\EmployeeTeam;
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

class EmployeeTeamService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cho:employee_teams:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = ['company'];

    /**
     * @return LengthAwarePaginator|Collection<int, EmployeeTeam>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations($this->query($request), $request, self::RELATIONS);
        $query->getEloquentBuilder()->withCount('assignments');

        IndexQuery::applyActiveCompanyFilter($query->getEloquentBuilder(), $request);
        CompanyAccessGuard::scopeQuery($query->getEloquentBuilder());

        if (IndexQuery::isPaginated($request)) {
            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            /** @var Collection<int, EmployeeTeam> $cached */
            $cached = Cache::remember(self::CACHE_KEY_LIST, 60, fn () => $query->get());

            return CompanyAccessGuard::filterCollection($cached, static fn (EmployeeTeam $team): int => (int) $team->company_id);
        }

        return $query->get();
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createEmployeeTeam(array $attributes): EmployeeTeam
    {
        CompanyAccessGuard::assertCanAccess((int) $attributes['company_id']);

        $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';

        $team = DB::transaction(function () use ($attributes): EmployeeTeam {
            $companyId = (int) $attributes['company_id'];
            $this->assertActiveCompany($companyId);

            WriteGuard::assertUniqueActive(
                EmployeeTeam::query(),
                'name',
                $attributes['name'],
                ['company_id' => $companyId],
                'name',
                'Tim dengan nama yang sama sudah terdaftar pada perusahaan ini.'
            );

            return EmployeeTeam::query()->create($attributes);
        });

        $this->forgetCaches();

        return $team->load(self::RELATIONS)->loadCount('assignments');
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateEmployeeTeam(EmployeeTeam $employeeTeam, array $attributes): EmployeeTeam
    {
        CompanyAccessGuard::assertCanAccess((int) $employeeTeam->company_id);
        if (array_key_exists('company_id', $attributes) && $attributes['company_id'] !== null) {
            CompanyAccessGuard::assertCanAccess((int) $attributes['company_id']);
        }

        if (array_key_exists('name', $attributes)) {
            $attributes['name'] = InputNormalizer::text((string) $attributes['name']) ?? '';
        }

        $updated = DB::transaction(function () use ($employeeTeam, $attributes): EmployeeTeam {
            $locked = EmployeeTeam::query()->lockForUpdate()->findOrFail($employeeTeam->getKey());

            $targetCompanyId = (int) ($attributes['company_id'] ?? $locked->company_id);
            $targetName = (string) ($attributes['name'] ?? $locked->name);

            if ($targetCompanyId !== (int) $locked->company_id && $locked->assignments()->exists()) {
                throw ValidationException::withMessages([
                    'company_id' => ['Cannot change company for a team that still has active employee assignments.'],
                ]);
            }

            $this->assertActiveCompany($targetCompanyId);

            WriteGuard::assertUniqueActive(
                EmployeeTeam::query(),
                'name',
                $targetName,
                ['company_id' => $targetCompanyId],
                'name',
                'Tim dengan nama yang sama sudah terdaftar pada perusahaan ini.',
                $locked->getKey()
            );

            $locked->update($attributes);

            return $locked;
        });

        $this->forgetCaches();

        return $updated->refresh()->load(self::RELATIONS)->loadCount('assignments');
    }

    public function deleteEmployeeTeam(EmployeeTeam $employeeTeam): void
    {
        CompanyAccessGuard::assertCanAccess((int) $employeeTeam->company_id);

        DB::transaction(function () use ($employeeTeam): void {
            $locked = EmployeeTeam::query()->lockForUpdate()->findOrFail($employeeTeam->getKey());
            $locked->assignments()->delete();
            $locked->delete();
        });

        $this->forgetCaches();
    }

    private function assertActiveCompany(int $companyId): void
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
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(EmployeeTeam::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('company_id'),
                AllowedFilter::callback('search', function (Builder $query, mixed $value) use ($request): void {
                    IndexQuery::applySearch($query, $value, function (Builder $searchQuery, string $escaped): void {
                        IndexQuery::whereLike($searchQuery, 'name', $escaped);
                    }, request: $request);
                }),
            ])
            ->allowedSorts(['id', 'name', 'created_at'])
            ->allowedIncludes([...self::RELATIONS, 'assignments', 'assignments.employee'])
            ->defaultSort('name', '-id');
    }

    private function forgetCaches(): void
    {
        Cache::forget(self::CACHE_KEY_LIST);
        Cache::forget(EmployeeTeamAssignmentService::CACHE_KEY_LIST);
        Cache::forget(EmployeeService::CACHE_KEY_LIST);
        Cache::forget('erp_foodlab:hr:employee_attendances:list');
    }
}
