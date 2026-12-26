<?php

namespace App\Modules\HR\Services;

use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeAttendance;
use App\Models\EmployeeShift;
use App\Modules\HR\Actions\RecordAttendanceAction;
use App\Support\CompanyAccessGuard;
use App\Support\IndexQuery;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\AllowedSort;
use Spatie\QueryBuilder\QueryBuilder;

class EmployeeAttendanceService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:hr:employee_attendances:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = [
        'company',
        'employee',
        'employee.employeeTeamAssignments.employeeTeam',
        'employeeShift',
    ];

    public function __construct(
        protected RecordAttendanceAction $recordAttendanceAction,
    ) {}

    /**
     * @return LengthAwarePaginator|Collection<int, EmployeeAttendance>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations($this->query($request), $request, self::RELATIONS);
        CompanyAccessGuard::scopeQuery($query->getEloquentBuilder());

        if (IndexQuery::isPaginated($request)) {
            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            /** @var Collection<int, EmployeeAttendance> $cached */
            $cached = Cache::remember(self::CACHE_KEY_LIST, 60, fn () => $query->get());

            return CompanyAccessGuard::filterCollection($cached, static fn (EmployeeAttendance $att): int => (int) $att->company_id);
        }

        return $query->get();
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createEmployeeAttendance(array $attributes): EmployeeAttendance
    {
        $employeeAttendance = $this->recordAttendanceAction->execute($attributes);

        Cache::forget(self::CACHE_KEY_LIST);

        return $employeeAttendance->load(self::RELATIONS);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function scanEmployeeAttendance(array $attributes): EmployeeAttendance
    {
        $employeeAttendance = $this->recordAttendanceAction->scan($attributes);

        Cache::forget(self::CACHE_KEY_LIST);

        return $employeeAttendance->load(self::RELATIONS);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateEmployeeAttendance(EmployeeAttendance $employeeAttendance, array $attributes): EmployeeAttendance
    {
        CompanyAccessGuard::assertCanAccess((int) $employeeAttendance->company_id);
        if (array_key_exists('company_id', $attributes) && $attributes['company_id'] !== null) {
            CompanyAccessGuard::assertCanAccess((int) $attributes['company_id']);
        }

        $updated = $this->recordAttendanceAction->execute($attributes, $employeeAttendance);

        Cache::forget(self::CACHE_KEY_LIST);

        return $updated->refresh()->load(self::RELATIONS);
    }

    public function deleteEmployeeAttendance(EmployeeAttendance $employeeAttendance): void
    {
        CompanyAccessGuard::assertCanAccess((int) $employeeAttendance->company_id);

        DB::transaction(function () use ($employeeAttendance): void {
            $locked = EmployeeAttendance::query()->lockForUpdate()->findOrFail($employeeAttendance->getKey());
            $locked->delete();
        });

        Cache::forget(self::CACHE_KEY_LIST);
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(EmployeeAttendance::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('company_id'),
                AllowedFilter::exact('employee_id'),
                AllowedFilter::callback('employee_name', function (Builder $query, mixed $value): void {
                    $escaped = is_array($value) ? null : IndexQuery::escapeLike($value);
                    if ($escaped === null) {
                        return;
                    }

                    $query->whereHas('employee', function (Builder $employeeQuery) use ($escaped): void {
                        IndexQuery::whereLike($employeeQuery, 'name', $escaped);
                    });
                }),
                AllowedFilter::callback('search', function (Builder $query, mixed $value): void {
                    $escaped = is_array($value) ? null : IndexQuery::escapeLike($value);
                    if ($escaped === null) {
                        return;
                    }

                    $query->where(function (Builder $searchQuery) use ($escaped): void {
                        $searchQuery->whereHas('employee', function (Builder $employeeQuery) use ($escaped): void {
                            IndexQuery::whereLike($employeeQuery, 'name', $escaped);
                            IndexQuery::orWhereLike($employeeQuery, 'employee_attendance_code', $escaped);
                        });
                        IndexQuery::orWhereLike($searchQuery, 'notes', $escaped);
                    });
                }),
                AllowedFilter::callback('employee_attendance_code', function (Builder $query, mixed $value): void {
                    $code = trim((string) $value);
                    $query->whereHas('employee', function (Builder $employeeQuery) use ($code): void {
                        $employeeQuery->where('employee_attendance_code', $code);
                    });
                }),
                AllowedFilter::exact('employee_shift_id'),
                AllowedFilter::callback('attendance_date', function (Builder $query, mixed $value): void {
                    $date = IndexQuery::parseDateFilter($value, 'attendance_date');
                    if ($date !== null) {
                        $query->whereDate('attendance_date', $date);
                    }
                }),
                AllowedFilter::callback('date-start', function (Builder $query, mixed $value): void {
                    $date = IndexQuery::parseDateFilter($value, 'date-start');
                    if ($date !== null) {
                        $query->whereDate('attendance_date', '>=', $date);
                    }
                }),
                AllowedFilter::callback('date-end', function (Builder $query, mixed $value): void {
                    $date = IndexQuery::parseDateFilter($value, 'date-end');
                    if ($date !== null) {
                        $query->whereDate('attendance_date', '<=', $date);
                    }
                }),
                AllowedFilter::exact('status'),
                AllowedFilter::callback('missing_clock_out', function (Builder $query, mixed $value): void {
                    $flag = filter_var($value, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
                    if ($flag === null) {
                        return;
                    }

                    $cutoff = CarbonImmutable::now(config('app.timezone', 'UTC'))
                        ->subHours(EmployeeAttendance::MAX_OVERNIGHT_SCAN_HOURS);

                    if ($flag) {
                        $query->whereNotNull('clock_in_at')
                            ->whereNull('clock_out_at')
                            ->where('clock_in_at', '<', $cutoff);

                        return;
                    }

                    $query->where(function (Builder $sub) use ($cutoff): void {
                        $sub->whereNull('clock_in_at')
                            ->orWhereNotNull('clock_out_at')
                            ->orWhere('clock_in_at', '>=', $cutoff);
                    });
                }),
            ])
            ->allowedSorts([
                'id',
                'company_id',
                'employee_id',
                'employee_shift_id',
                'attendance_date',
                'clock_in_at',
                'clock_out_at',
                'late_minutes',
                'overtime_minutes',
                'status',
                'notes',
                AllowedSort::callback('company_name', function (Builder $query, bool $descending): void {
                    $query->orderBy(
                        Company::select('name')->whereColumn('companies.id', 'employee_attendances.company_id'),
                        $descending ? 'desc' : 'asc'
                    );
                }),
                AllowedSort::callback('employee_name', function (Builder $query, bool $descending): void {
                    $query->orderBy(
                        Employee::select('name')->whereColumn('employees.id', 'employee_attendances.employee_id'),
                        $descending ? 'desc' : 'asc'
                    );
                }),
                AllowedSort::callback('employee_shift_name', function (Builder $query, bool $descending): void {
                    $query->orderBy(
                        EmployeeShift::select('name')->whereColumn('employee_shifts.id', 'employee_attendances.employee_shift_id'),
                        $descending ? 'desc' : 'asc'
                    );
                }),
            ])
            ->allowedIncludes(self::RELATIONS)
            ->defaultSort('-attendance_date', '-id');
    }
}
