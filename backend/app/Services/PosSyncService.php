<?php

namespace App\Services;

use App\Enums\CompanyType;
use App\Enums\EmployeeType;
use App\Enums\JenisKelamin;
use App\Jobs\PushMasterDataToPosJob;
use App\Models\Brand;
use App\Models\Company;
use App\Models\Employee;
use App\Models\Outlet;
use App\Models\PosAttendanceLog;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use RuntimeException;

class PosSyncService
{
    public function isEnabled(): bool
    {
        return (bool) config('pos_sync.enabled')
            && filled(config('pos_sync.url'))
            && filled(config('pos_sync.secret'));
    }

    /**
     * @param  iterable<int, Outlet>  $outlets
     * @param  iterable<int, Employee>  $employees
     */
    public function queueCompany(Company $company, iterable $outlets = [], iterable $employees = []): void
    {
        if (! $this->isEnabled()) {
            return;
        }

        $serializedOutlets = [];
        $brandsById = [];
        foreach ($outlets as $outlet) {
            $outlet->loadMissing(['brand', 'city']);
            if ($outlet->brand) {
                $brandsById[(int) $outlet->brand->id] = $this->serializeBrand($outlet->brand);
            }
            $serializedOutlets[] = $this->serializeOutlet($outlet);
        }

        $serializedEmployees = [];
        foreach ($employees as $employee) {
            $employee->loadMissing(['employmentStatus', 'payrollGrade']);
            $serializedEmployees[] = $this->serializeEmployee($employee);
        }

        $payload = [
            'companies' => [$this->serializeCompany($company)],
        ];

        if ($brandsById !== []) {
            $payload['brands'] = array_values($brandsById);
        }

        if ($serializedOutlets !== []) {
            $payload['outlets'] = $serializedOutlets;
        }

        if ($serializedEmployees !== []) {
            $payload['employees'] = $serializedEmployees;
        }

        DB::afterCommit(static function () use ($payload): void {
            PushMasterDataToPosJob::dispatch($payload);
        });
    }

    public function queueBrand(Brand $brand): void
    {
        if (! $this->isEnabled()) {
            return;
        }

        $payload = [
            'brands' => [$this->serializeBrand($brand)],
        ];

        DB::afterCommit(static function () use ($payload): void {
            PushMasterDataToPosJob::dispatch($payload);
        });
    }

    public function queueOutlet(Outlet $outlet): void
    {
        if (! $this->isEnabled()) {
            return;
        }

        $outlet->loadMissing(['company', 'brand', 'city']);

        $payload = [
            'companies' => $outlet->company ? [$this->serializeCompany($outlet->company)] : [],
            'brands' => $outlet->brand ? [$this->serializeBrand($outlet->brand)] : [],
            'outlets' => [$this->serializeOutlet($outlet)],
        ];

        DB::afterCommit(static function () use ($payload): void {
            PushMasterDataToPosJob::dispatch($payload);
        });
    }

    public function queueEmployee(Employee $employee): void
    {
        if (! $this->isEnabled()) {
            return;
        }

        $employee->loadMissing(['company', 'employmentStatus', 'payrollGrade']);

        $payload = [
            'companies' => $employee->company ? [$this->serializeCompany($employee->company)] : [],
            'employees' => [$this->serializeEmployee($employee)],
        ];

        DB::afterCommit(static function () use ($payload): void {
            PushMasterDataToPosJob::dispatch($payload);
        });
    }

    /**
     * @return array{companies: list<array<string, mixed>>, brands: list<array<string, mixed>>, outlets: list<array<string, mixed>>, employees: list<array<string, mixed>>}
     */
    public function exportSnapshot(): array
    {
        $companies = Company::query()
            ->withTrashed()
            ->orderBy('id')
            ->get()
            ->map(fn (Company $company): array => $this->serializeCompany($company))
            ->values()
            ->all();

        $brands = Brand::query()
            ->withTrashed()
            ->orderBy('id')
            ->get()
            ->map(fn (Brand $brand): array => $this->serializeBrand($brand))
            ->values()
            ->all();

        $outlets = Outlet::query()
            ->withTrashed()
            ->with(['brand', 'city'])
            ->orderBy('id')
            ->get()
            ->map(fn (Outlet $outlet): array => $this->serializeOutlet($outlet))
            ->values()
            ->all();

        $employees = Employee::query()
            ->withTrashed()
            ->with(['employmentStatus', 'payrollGrade'])
            ->orderBy('id')
            ->get()
            ->map(fn (Employee $employee): array => $this->serializeEmployee($employee))
            ->values()
            ->all();

        return [
            'companies' => $companies,
            'brands' => $brands,
            'outlets' => $outlets,
            'employees' => $employees,
        ];
    }

    /**
     * @return array{companies: int, brands: int, outlets: int, employees: int}
     */
    public function pushSnapshot(): array
    {
        $snapshot = $this->exportSnapshot();
        $this->pushBatch($snapshot);

        return [
            'companies' => count($snapshot['companies']),
            'brands' => count($snapshot['brands']),
            'outlets' => count($snapshot['outlets']),
            'employees' => count($snapshot['employees']),
        ];
    }

    /**
     * @return array{companies: int, brands: int, outlets: int, employees: int}
     */
    public function queueSnapshot(): array
    {
        $snapshot = $this->exportSnapshot();

        if ($this->isEnabled()) {
            PushMasterDataToPosJob::dispatch($snapshot);
        }

        return [
            'companies' => count($snapshot['companies']),
            'brands' => count($snapshot['brands']),
            'outlets' => count($snapshot['outlets']),
            'employees' => count($snapshot['employees']),
        ];
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    public function pushBatch(array $payload): void
    {
        if (! $this->isEnabled()) {
            return;
        }

        $url = rtrim((string) config('pos_sync.url'), '/').'/api/erp-sync/master-data';
        $secret = (string) config('pos_sync.secret');
        $body = json_encode($payload, JSON_THROW_ON_ERROR);
        $timestamp = (string) now()->timestamp;
        $signature = $this->sign($timestamp, $body, $secret);

        $response = Http::timeout((int) config('pos_sync.timeout', 10))
            ->withOptions(['verify' => (bool) config('pos_sync.verify_ssl', true)])
            ->withHeaders([
                'Accept' => 'application/json',
                'Content-Type' => 'application/json',
                'X-Pos-Sync-Timestamp' => $timestamp,
                'X-Pos-Sync-Signature' => $signature,
            ])
            ->withBody($body, 'application/json')
            ->post($url);

        if (! $response->successful()) {
            throw new RuntimeException(
                sprintf('POS sync failed (%d): %s', $response->status(), $response->body())
            );
        }
    }

    public function sign(string $timestamp, string $rawBody, string $secret): string
    {
        return hash_hmac('sha256', $timestamp.'.'.$rawBody, $secret);
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeCompany(Company $company): array
    {
        $type = $company->type instanceof CompanyType
            ? $company->type->value
            : (string) ($company->type ?? CompanyType::Utama->value);

        $slug = Str::upper(Str::slug((string) $company->name, '_'));
        $series = (int) ($company->series ?? 1);
        $baseCode = $slug !== '' ? $slug : 'COMPANY_'.$company->id;
        $code = Str::limit($baseCode, 38, '').'_S'.$series.'_'.$company->id;

        return [
            'erp_id' => (int) $company->id,
            'name' => (string) $company->name,
            'series' => $series,
            'code' => $code,
            'type' => $type,
            'is_active' => $company->deleted_at === null,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeBrand(Brand $brand): array
    {
        return [
            'erp_id' => (int) $brand->id,
            'name' => (string) $brand->name,
            'is_active' => $brand->deleted_at === null,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeOutlet(Outlet $outlet): array
    {
        return [
            'erp_id' => (int) $outlet->id,
            'company_erp_id' => (int) $outlet->company_id,
            'brand_erp_id' => $outlet->brand_id !== null ? (int) $outlet->brand_id : null,
            'code' => $outlet->code,
            'name' => (string) $outlet->name,
            'address' => $outlet->address,
            'area' => $outlet->area,
            'city_id' => $outlet->city_id !== null ? (int) $outlet->city_id : null,
            'city_name' => $outlet->city?->name,
            'is_active' => $outlet->deleted_at === null && (bool) $outlet->is_active,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeEmployee(Employee $employee): array
    {
        $genderValue = $employee->gender instanceof JenisKelamin
            ? $employee->gender->value
            : $employee->gender;

        $jenisKelamin = match ($genderValue) {
            JenisKelamin::LAKI_LAKI->value => 'L',
            JenisKelamin::PEREMPUAN->value => 'P',
            default => null,
        };

        $employeeType = $employee->employee_type instanceof EmployeeType
            ? $employee->employee_type->value
            : (string) ($employee->employee_type ?? EmployeeType::OFFICE->value);

        $employmentStatusName = $employee->employmentStatus?->name;
        $employmentName = strtolower((string) ($employmentStatusName ?? $employee->employmentStatus?->code ?? ''));
        $employmentType = (str_contains($employmentName, 'paruh') || str_contains($employmentName, 'part') || str_contains($employmentName, 'harian'))
            ? 'paruh_waktu'
            : 'tetap';

        $dailyPayrollAmount = $employee->daily_payroll_amount !== null
            ? round((float) $employee->daily_payroll_amount, 2)
            : null;

        $baseSalary = $employeeType === EmployeeType::OUTLET->value
            ? (float) ($dailyPayrollAmount ?? 0)
            : (float) ($employee->payrollGrade?->base_salary ?? 0);

        $photoUrl = $employee->photo_url !== null && trim((string) $employee->photo_url) !== ''
            ? $this->resolvePublicAssetUrl((string) $employee->photo_url)
            : null;

        return [
            'erp_id' => (int) $employee->id,
            'company_erp_id' => (int) $employee->company_id,
            'employee_type' => $employeeType,
            'name' => (string) $employee->name,
            'jenis_kelamin' => $jenisKelamin,
            'no_hp' => $employee->phone ?: $employee->whatsapp_number,
            'email' => $employee->email,
            'photo_url' => $photoUrl,
            'employment_type' => $employmentType,
            'employment_status_name' => $employmentStatusName,
            'daily_payroll_amount' => $dailyPayrollAmount,
            'base_salary' => $baseSalary,
            'joined_at' => ($employee->created_at ?? now())->toDateString(),
            'ended_at' => $employee->deleted_at?->toDateString(),
            'status' => $employee->deleted_at === null ? 'aktif' : 'nonaktif',
        ];
    }

    /**
     * Upsert attendance check-in / check-out records synced from POS.
     *
     * @param  array<int, array<string, mixed>>  $records
     */
    public function syncAttendanceFromPos(array $records): int
    {
        if ($records === []) {
            return 0;
        }

        $synced = 0;

        DB::transaction(function () use ($records, &$synced): void {
            foreach ($records as $row) {
                $posLogId = (int) ($row['pos_attendance_log_id'] ?? 0);
                $employeeErpId = (int) ($row['employee_erp_id'] ?? 0);

                if ($posLogId <= 0 || $employeeErpId <= 0 || empty($row['checked_in_at'])) {
                    continue;
                }

                $employee = Employee::query()
                    ->withTrashed()
                    ->find($employeeErpId);

                if ($employee === null) {
                    continue;
                }

                $checkedInAt = CarbonImmutable::parse((string) $row['checked_in_at']);
                $checkedOutAt = ! empty($row['checked_out_at'])
                    ? CarbonImmutable::parse((string) $row['checked_out_at'])
                    : null;
                $attendanceDate = ! empty($row['attendance_date'])
                    ? (string) $row['attendance_date']
                    : $checkedInAt->timezone('Asia/Jakarta')->toDateString();

                PosAttendanceLog::query()->updateOrCreate(
                    ['pos_attendance_log_id' => $posLogId],
                    [
                        'company_id' => (int) $employee->company_id,
                        'employee_id' => (int) $employee->id,
                        'pos_outlet_erp_id' => isset($row['outlet_erp_id']) ? (int) $row['outlet_erp_id'] : null,
                        'attendance_date' => $attendanceDate,
                        'checked_in_at' => $checkedInAt,
                        'checked_out_at' => $checkedOutAt,
                        'verification_status' => (string) ($row['verification_status'] ?? 'menunggu'),
                    ]
                );

                $synced++;
            }
        });

        return $synced;
    }

    public function pullAttendanceFromPos(string $startDate, string $endDate): int
    {
        if (! $this->isEnabled()) {
            return 0;
        }

        try {
            $url = rtrim((string) config('pos_sync.url'), '/').'/api/erp-sync/attendance';
            $secret = (string) config('pos_sync.secret');
            $body = json_encode([
                'start_date' => $startDate,
                'end_date' => $endDate,
            ], JSON_THROW_ON_ERROR);
            $timestamp = (string) now()->timestamp;
            $signature = $this->sign($timestamp, $body, $secret);

            $response = Http::timeout(min(3, (int) config('pos_sync.timeout', 10)))
                ->withOptions(['verify' => (bool) config('pos_sync.verify_ssl', true)])
                ->withHeaders([
                    'Accept' => 'application/json',
                    'Content-Type' => 'application/json',
                    'X-Pos-Sync-Timestamp' => $timestamp,
                    'X-Pos-Sync-Signature' => $signature,
                ])
                ->withBody($body, 'application/json')
                ->post($url);

            if (! $response->successful()) {
                return 0;
            }

            /** @var array<int, array<string, mixed>> $records */
            $records = (array) ($response->json('data.attendances') ?? []);

            return $this->syncAttendanceFromPos($records);
        } catch (\Throwable) {
            return 0;
        }
    }

    private function resolvePublicAssetUrl(string $path): string
    {
        $trimmed = trim($path);
        if ($trimmed === '') {
            return '';
        }

        if (str_starts_with($trimmed, 'http://') || str_starts_with($trimmed, 'https://')) {
            return $trimmed;
        }

        $baseUrl = rtrim((string) config('app.url'), '/');
        if ($baseUrl === '') {
            return $trimmed;
        }

        if (str_starts_with($trimmed, '/')) {
            return $baseUrl.$trimmed;
        }

        return $baseUrl.'/'.$trimmed;
    }
}
