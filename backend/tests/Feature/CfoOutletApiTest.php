<?php

use App\Jobs\PushMasterDataToPosJob;
use App\Models\Brand;
use App\Models\Company;
use App\Models\Employee;
use App\Models\KabupatenKota;
use App\Models\Outlet;
use App\Models\Provinsi;
use App\Modules\CFO\Services\OutletService;
use App\Services\PosSyncService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;

describe('CFO Outlet CRUD API & POS Sync (/api/v1/modules/cfo/outlets)', function () {
    beforeEach(function () {
        Cache::flush();
        actingAsErpUser();
    });

    it('lists outlets and caches results', function () {
        $company = Company::factory()->create();
        Outlet::factory()->count(2)->create(['company_id' => $company->id]);

        expect(Cache::has(OutletService::CACHE_KEY_LIST))->toBeFalse();

        $response = $this->getJson('/api/v1/modules/cfo/outlets');

        $response->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.cache_key', OutletService::CACHE_KEY_LIST);

        expect(Cache::has(OutletService::CACHE_KEY_LIST))->toBeTrue();
    });

    it('filters by active_company, search, and is_active, and supports pagination', function () {
        $companyA = Company::factory()->create(['name' => 'PT. Alpha']);
        $companyB = Company::factory()->create(['name' => 'PT. Beta']);

        Outlet::factory()->create(['company_id' => $companyA->id, 'code' => 'JKT-01', 'name' => 'Outlet Sudirman', 'is_active' => true]);
        Outlet::factory()->create(['company_id' => $companyA->id, 'code' => 'JKT-02', 'name' => 'Outlet Kemang', 'is_active' => false]);
        Outlet::factory()->create(['company_id' => $companyB->id, 'code' => 'BDG-01', 'name' => 'Outlet Dago', 'is_active' => true]);

        $this->postJson('/api/v1/active-company', ['company_id' => $companyA->id])->assertOk();

        $activeCompanyFiltered = $this->getJson('/api/v1/modules/cfo/outlets?active_company=1');
        $activeCompanyFiltered->assertOk()->assertJsonCount(2, 'data');

        $searched = $this->getJson('/api/v1/modules/cfo/outlets?search=Sudirman');
        $searched->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.code', 'JKT-01');

        $activeOnly = $this->getJson('/api/v1/modules/cfo/outlets?filter[is_active]=true');
        $activeOnly->assertOk()->assertJsonCount(2, 'data');

        $paginated = $this->getJson('/api/v1/modules/cfo/outlets?page=1&per_page=2');
        $paginated->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.total', 3);
    });

    it('creates, updates, partial patches, and soft-deletes an outlet', function () {
        $company = Company::factory()->create();

        $createRes = $this->postJson('/api/v1/modules/cfo/outlets', [
            'company_id' => $company->id,
            'code' => '  yk-01  ',
            'name' => '  Outlet   Gejayan  ',
            'address' => 'Jl. Affandi No. 10',
            'is_active' => true,
        ]);

        $createRes->assertCreated()
            ->assertJsonPath('data.code', 'YK-01')
            ->assertJsonPath('data.name', 'Outlet Gejayan')
            ->assertJsonPath('data.is_active', true);

        $outletId = $createRes->json('data.id');

        $putRes = $this->putJson("/api/v1/modules/cfo/outlets/{$outletId}", [
            'company_id' => $company->id,
            'code' => 'YK-02',
            'name' => 'Outlet Seturan',
            'address' => 'Jl. Seturan Raya',
            'is_active' => false,
        ]);

        $putRes->assertOk()
            ->assertJsonPath('data.code', 'YK-02')
            ->assertJsonPath('data.name', 'Outlet Seturan')
            ->assertJsonPath('data.is_active', false);

        $patchRes = $this->patchJson("/api/v1/modules/cfo/outlets/{$outletId}", [
            'address' => 'Jl. Ringroad Utara',
        ]);

        $patchRes->assertOk()
            ->assertJsonPath('data.name', 'Outlet Seturan')
            ->assertJsonPath('data.address', 'Jl. Ringroad Utara');

        $this->deleteJson("/api/v1/modules/cfo/outlets/{$outletId}")->assertOk();
        $this->assertSoftDeleted('outlets', ['id' => $outletId]);
    });

    it('rejects duplicate active names and codes case-insensitively and allows reuse after soft delete', function () {
        $company = Company::factory()->create();

        $first = $this->postJson('/api/v1/modules/cfo/outlets', [
            'company_id' => $company->id,
            'code' => 'OUT-A',
            'name' => 'Outlet Kotabaru',
        ])->assertCreated();

        $this->postJson('/api/v1/modules/cfo/outlets', [
            'company_id' => $company->id,
            'code' => 'OUT-B',
            'name' => '  outlet   kotabaru  ',
        ])->assertStatus(422)->assertJsonValidationErrors(['name']);

        $this->postJson('/api/v1/modules/cfo/outlets', [
            'company_id' => $company->id,
            'code' => 'out-a',
            'name' => 'Outlet Lain',
        ])->assertStatus(422)->assertJsonValidationErrors(['code']);

        $firstId = $first->json('data.id');
        $this->deleteJson("/api/v1/modules/cfo/outlets/{$firstId}")->assertOk();

        $this->postJson('/api/v1/modules/cfo/outlets', [
            'company_id' => $company->id,
            'code' => 'OUT-A',
            'name' => 'Outlet Kotabaru',
        ])->assertCreated();
    });

    it('soft-deletes outlets when parent company is deleted', function () {
        $company = Company::factory()->create();
        $outlet = Outlet::factory()->create(['company_id' => $company->id]);

        $this->deleteJson("/api/v1/modules/cfo/companies/{$company->id}")->assertOk();

        $this->assertSoftDeleted('companies', ['id' => $company->id]);
        $this->assertSoftDeleted('outlets', ['id' => $outlet->id]);
    });

    it('dispatches HMAC-signed POS sync job on write and serves signed master-data snapshot', function () {
        expect((bool) config('pos_sync.enabled'))->toBeFalse();

        config()->set('pos_sync.enabled', true);
        config()->set('pos_sync.url', 'https://pos_foodlab.test');
        config()->set('pos_sync.secret', 'shared-test-secret');

        Queue::fake();

        $companyRes = $this->postJson('/api/v1/modules/cfo/companies', [
            'name' => 'PT. FoodLab Utama',
            'series' => 1,
            'type' => 'Utama',
        ])->assertCreated();

        $companyId = $companyRes->json('data.id');

        $outletRes = $this->postJson('/api/v1/modules/cfo/outlets', [
            'company_id' => $companyId,
            'code' => 'FL-01',
            'name' => 'FoodLab Pusat',
            'address' => 'Jl. Kaliurang',
        ])->assertCreated();

        $outletId = $outletRes->json('data.id');

        Employee::factory()->create([
            'company_id' => $companyId,
            'name' => 'Budi Kasir',
        ]);

        Queue::assertPushed(PushMasterDataToPosJob::class, function (PushMasterDataToPosJob $job) use ($outletId): bool {
            return isset($job->payload['outlets'][0]['erp_id'])
                && $job->payload['outlets'][0]['erp_id'] === $outletId;
        });

        Http::fake([
            'https://pos_foodlab.test/api/erp-sync/master-data' => Http::response(['status' => 'ok'], 200),
        ]);

        $job = new PushMasterDataToPosJob([
            'companies' => [],
            'outlets' => [['erp_id' => $outletId, 'company_erp_id' => $companyId, 'name' => 'FoodLab Pusat', 'is_active' => true]],
            'employees' => [],
        ]);
        app()->call([$job, 'handle']);

        Http::assertSent(function ($request): bool {
            $timestamp = $request->header('X-Pos-Sync-Timestamp')[0] ?? '';
            $signature = $request->header('X-Pos-Sync-Signature')[0] ?? '';
            $expected = hash_hmac('sha256', $timestamp.'.'.$request->body(), 'shared-test-secret');

            return $request->url() === 'https://pos_foodlab.test/api/erp-sync/master-data'
                && hash_equals($expected, $signature);
        });

        // Pull snapshot endpoint rejects unsigned requests and returns snapshot for valid HMAC signature
        $this->postJson('/api/v1/pos-sync/master-data', [])->assertStatus(401);

        $body = json_encode([]);
        $timestamp = (string) now()->timestamp;
        $signature = hash_hmac('sha256', $timestamp.'.'.$body, 'shared-test-secret');

        $this->withHeaders([
            'X-Pos-Sync-Timestamp' => $timestamp,
            'X-Pos-Sync-Signature' => $signature,
        ])->postJson('/api/v1/pos-sync/master-data', [])
            ->assertOk()
            ->assertJsonPath('data.companies.0.erp_id', $companyId)
            ->assertJsonPath('data.outlets.0.erp_id', $outletId);

        // Deleting parent company queues soft-deleted company, outlets, and employees together
        $this->deleteJson("/api/v1/modules/cfo/companies/{$companyId}")->assertOk();

        Queue::assertPushed(PushMasterDataToPosJob::class, function (PushMasterDataToPosJob $job) use ($companyId, $outletId): bool {
            return ($job->payload['companies'][0]['erp_id'] ?? null) === $companyId
                && ($job->payload['companies'][0]['is_active'] ?? null) === false
                && ($job->payload['outlets'][0]['erp_id'] ?? null) === $outletId
                && ($job->payload['outlets'][0]['is_active'] ?? null) === false
                && ($job->payload['employees'][0]['status'] ?? null) === 'nonaktif';
        });
    });

    it('runs pos:sync-master-data command in queued and immediate modes', function () {
        $this->artisan('pos:sync-master-data')
            ->expectsOutputToContain('POS sync is disabled')
            ->assertSuccessful();

        $company = Company::factory()->create();
        Outlet::factory()->create(['company_id' => $company->id, 'name' => 'Outlet Auto']);
        Employee::factory()->create(['company_id' => $company->id, 'name' => 'Pegawai Auto']);

        config()->set('pos_sync.enabled', true);
        config()->set('pos_sync.url', 'https://kasir.foodlab-snf.com');
        config()->set('pos_sync.secret', 'shared-test-secret');

        Queue::fake();
        $this->artisan('pos:sync-master-data')
            ->expectsOutputToContain('queued')
            ->assertSuccessful();

        Queue::assertPushed(PushMasterDataToPosJob::class, function (PushMasterDataToPosJob $job) use ($company): bool {
            return collect($job->payload['companies'] ?? [])->contains('erp_id', $company->id)
                && collect($job->payload['outlets'] ?? [])->contains('name', 'Outlet Auto')
                && collect($job->payload['employees'] ?? [])->contains('name', 'Pegawai Auto');
        });

        Http::fake([
            'https://kasir.foodlab-snf.com/api/erp-sync/master-data' => Http::response(['status' => 'ok'], 200),
        ]);

        $this->artisan('pos:sync-master-data', ['--sync' => true])
            ->expectsOutputToContain('pushed')
            ->assertSuccessful();

        Http::assertSent(fn ($request): bool => $request->url() === 'https://kasir.foodlab-snf.com/api/erp-sync/master-data');
    });

    it('supports area and city_id on Outlet CRUD and syncs city_name to POS', function () {
        $company = Company::factory()->create();
        $provinsi = Provinsi::factory()->create(['name' => 'DI Yogyakarta']);
        $city = KabupatenKota::factory()->create([
            'provinsi_id' => $provinsi->id,
            'name' => 'Kota Yogyakarta',
        ]);

        $createRes = $this->postJson('/api/v1/modules/cfo/outlets', [
            'company_id' => $company->id,
            'code' => 'YK-10',
            'name' => 'Outlet Malioboro',
            'address' => 'Jl. Malioboro No. 1',
            'area' => 'DIY Tengah',
            'city_id' => $city->id,
        ]);

        $createRes->assertCreated()
            ->assertJsonPath('data.area', 'DIY Tengah')
            ->assertJsonPath('data.city_id', $city->id)
            ->assertJsonPath('data.city.name', 'Kota Yogyakarta');

        $outletId = $createRes->json('data.id');

        $this->getJson('/api/v1/modules/cfo/outlets?search=Yogyakarta')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $outletId);

        $this->postJson('/api/v1/modules/cfo/outlets', [
            'company_id' => $company->id,
            'name' => 'Outlet Invalid City',
            'city_id' => 999999,
        ])->assertStatus(422)->assertJsonValidationErrors(['city_id']);

        $snapshot = app(PosSyncService::class)->exportSnapshot();
        $syncedOutlet = collect($snapshot['outlets'])->firstWhere('erp_id', $outletId);
        expect($syncedOutlet['area'])->toBe('DIY Tengah')
            ->and($syncedOutlet['city_id'])->toBe($city->id)
            ->and($syncedOutlet['city_name'])->toBe('Kota Yogyakarta');
    });

    it('supports brand_id on Outlet CRUD and syncs brands and brand_erp_id to POS', function () {
        $company = Company::factory()->create();
        $ossitea = Brand::factory()->create(['name' => 'Ossitea']);
        $kopiko = Brand::factory()->create(['name' => 'Kopiko']);

        $createRes = $this->postJson('/api/v1/modules/cfo/outlets', [
            'company_id' => $company->id,
            'brand_id' => $ossitea->id,
            'code' => 'OS-01',
            'name' => 'Outlet Ossitea Malioboro',
        ]);

        $createRes->assertCreated()
            ->assertJsonPath('data.brand_id', $ossitea->id)
            ->assertJsonPath('data.brand.name', 'Ossitea');

        $outletId = $createRes->json('data.id');

        $this->patchJson("/api/v1/modules/cfo/outlets/{$outletId}", [
            'brand_id' => $kopiko->id,
        ])->assertOk()
            ->assertJsonPath('data.brand_id', $kopiko->id)
            ->assertJsonPath('data.brand.name', 'Kopiko');

        $this->getJson('/api/v1/modules/cfo/outlets?search=Kopiko')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $outletId);

        $this->postJson('/api/v1/modules/cfo/outlets', [
            'company_id' => $company->id,
            'name' => 'Outlet Invalid Brand',
            'brand_id' => 999999,
        ])->assertStatus(422)->assertJsonValidationErrors(['brand_id']);

        $snapshot = app(PosSyncService::class)->exportSnapshot();
        $syncedOutlet = collect($snapshot['outlets'])->firstWhere('erp_id', $outletId);
        expect($syncedOutlet['brand_erp_id'])->toBe($kopiko->id)
            ->and(collect($snapshot['brands'])->pluck('name')->all())->toContain('Ossitea', 'Kopiko');
    });
});
