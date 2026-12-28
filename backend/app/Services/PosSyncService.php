<?php

namespace App\Services;

use App\Enums\CompanyType;
use App\Enums\JenisKelamin;
use App\Jobs\PushMasterDataToPosJob;
use App\Models\Company;
use App\Models\Employee;
use App\Models\Outlet;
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
        foreach ($outlets as $outlet) {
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

    public function queueOutlet(Outlet $outlet): void
    {
        if (! $this->isEnabled()) {
            return;
        }

        $outlet->loadMissing('company');

        $payload = [
            'companies' => $outlet->company ? [$this->serializeCompany($outlet->company)] : [],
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
     * @return array{companies: list<array<string, mixed>>, outlets: list<array<string, mixed>>, employees: list<array<string, mixed>>}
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

        $outlets = Outlet::query()
            ->withTrashed()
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
            'outlets' => $outlets,
            'employees' => $employees,
        ];
    }

    /**
     * @return array{companies: int, outlets: int, employees: int}
     */
    public function pushSnapshot(): array
    {
        $snapshot = $this->exportSnapshot();
        $this->pushBatch($snapshot);

        return [
            'companies' => count($snapshot['companies']),
            'outlets' => count($snapshot['outlets']),
            'employees' => count($snapshot['employees']),
        ];
    }

    /**
     * @return array{companies: int, outlets: int, employees: int}
     */
    public function queueSnapshot(): array
    {
        $snapshot = $this->exportSnapshot();

        if ($this->isEnabled()) {
            PushMasterDataToPosJob::dispatch($snapshot);
        }

        return [
            'companies' => count($snapshot['companies']),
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
    public function serializeOutlet(Outlet $outlet): array
    {
        return [
            'erp_id' => (int) $outlet->id,
            'company_erp_id' => (int) $outlet->company_id,
            'code' => $outlet->code,
            'name' => (string) $outlet->name,
            'address' => $outlet->address,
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

        $employmentName = strtolower((string) ($employee->employmentStatus?->name ?? $employee->employmentStatus?->code ?? ''));
        $employmentType = (str_contains($employmentName, 'paruh') || str_contains($employmentName, 'part'))
            ? 'paruh_waktu'
            : 'tetap';

        return [
            'erp_id' => (int) $employee->id,
            'company_erp_id' => (int) $employee->company_id,
            'name' => (string) $employee->name,
            'jenis_kelamin' => $jenisKelamin,
            'no_hp' => $employee->phone ?: $employee->whatsapp_number,
            'email' => $employee->email,
            'employment_type' => $employmentType,
            'base_salary' => (float) ($employee->payrollGrade?->base_salary ?? 0),
            'joined_at' => ($employee->created_at ?? now())->toDateString(),
            'ended_at' => $employee->deleted_at?->toDateString(),
            'status' => $employee->deleted_at === null ? 'aktif' : 'nonaktif',
        ];
    }
}
