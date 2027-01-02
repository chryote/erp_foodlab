<?php

use App\Enums\MenuPermission;
use App\Jobs\PushMasterDataToPosJob;
use App\Models\Brand;
use App\Models\Company;
use App\Models\Outlet;
use App\Modules\CMO\Services\BrandService;
use App\Support\IndexQuery;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Queue;

describe('CMO Master Brand CRUD API (/api/v1/modules/cmo/brands)', function () {
    beforeEach(function () {
        Cache::flush();
        actingAsErpUser();
    });

    it('supports Brand CRUD, caching, search, sorting, pagination, and soft-delete', function () {
        $createRes = $this->postJson('/api/v1/modules/cmo/brands', [
            'name' => '  Ossitea   Indonesia  ',
        ]);

        $createRes->assertCreated()
            ->assertJsonStructure([
                'data' => [
                    'id',
                    'name',
                    'outlets_count',
                    'created_at',
                    'updated_at',
                    'deleted_at',
                ],
            ])
            ->assertJsonMissingPath('data.active_flag')
            ->assertJsonPath('data.name', 'Ossitea Indonesia')
            ->assertJsonPath('data.outlets_count', 0);

        $ossiteaId = $createRes->json('data.id');
        $kopiko = Brand::factory()->create(['name' => 'Kopiko']);

        expect(Cache::has(BrandService::CACHE_KEY_LIST))->toBeFalse();

        $this->getJson('/api/v1/modules/cmo/brands')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.cache_key', BrandService::CACHE_KEY_LIST)
            ->assertJsonPath('data.0.id', $kopiko->id)
            ->assertJsonPath('data.1.id', $ossiteaId);

        expect(Cache::has(BrandService::CACHE_KEY_LIST))->toBeTrue();

        $this->getJson('/api/v1/modules/cmo/brands?search=ossitea')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $ossiteaId);

        $this->getJson('/api/v1/modules/cmo/brands?page=1&per_page=99999')
            ->assertOk()
            ->assertJsonPath('meta.per_page', IndexQuery::MAX_PER_PAGE);

        $this->getJson("/api/v1/modules/cmo/brands/{$ossiteaId}")
            ->assertOk()
            ->assertJsonPath('data.name', 'Ossitea Indonesia');

        $this->putJson("/api/v1/modules/cmo/brands/{$ossiteaId}", [
            'name' => 'Ossitea',
        ])->assertOk()
            ->assertJsonPath('data.name', 'Ossitea');

        $this->patchJson("/api/v1/modules/cmo/brands/{$ossiteaId}", [
            'name' => 'Ossitea Official',
        ])->assertOk()
            ->assertJsonPath('data.name', 'Ossitea Official');

        $this->deleteJson("/api/v1/modules/cmo/brands/{$ossiteaId}")->assertOk();
        $this->assertSoftDeleted('brands', ['id' => $ossiteaId]);

        $this->postJson('/api/v1/modules/cmo/brands', [
            'name' => 'Ossitea Official',
        ])->assertCreated();
    });

    it('rejects duplicate Brand names case-insensitively and blocks delete when referenced by active outlet', function () {
        $ossitea = Brand::factory()->create(['name' => 'Ossitea']);
        $kopiko = Brand::factory()->create(['name' => 'Kopiko']);

        $this->postJson('/api/v1/modules/cmo/brands', [
            'name' => 'OSSITEA',
        ])->assertUnprocessable()->assertJsonValidationErrors(['name']);

        $this->postJson('/api/v1/modules/cmo/brands', [
            'name' => '  ossitea  ',
        ])->assertUnprocessable()->assertJsonValidationErrors(['name']);

        $this->patchJson("/api/v1/modules/cmo/brands/{$kopiko->id}", [
            'name' => 'OSSITEA',
        ])->assertUnprocessable()->assertJsonValidationErrors(['name']);

        $this->patchJson("/api/v1/modules/cmo/brands/{$ossitea->id}", [
            'name' => 'OSSITEA',
        ])->assertOk()->assertJsonPath('data.name', 'OSSITEA');

        $company = Company::factory()->create();
        $outlet = Outlet::factory()->create([
            'company_id' => $company->id,
            'brand_id' => $ossitea->id,
        ]);

        $this->deleteJson("/api/v1/modules/cmo/brands/{$ossitea->id}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['brand']);

        $outlet->delete();

        $this->deleteJson("/api/v1/modules/cmo/brands/{$ossitea->id}")->assertOk();
        $this->assertSoftDeleted('brands', ['id' => $ossitea->id]);
    });

    it('allows CFO outlet users to read brands and queues POS sync on brand mutations', function () {
        Brand::factory()->create(['name' => 'Ossitea']);

        actingAsErpUserWithRole('cfo_outlet_user', [MenuPermission::CFO_OUTLET->value]);
        $this->getJson('/api/v1/modules/cmo/brands')->assertOk()->assertJsonCount(1, 'data');
        $this->postJson('/api/v1/modules/cmo/brands', ['name' => 'Kopiko'])->assertForbidden();

        actingAsErpUser();
        config()->set('pos_sync.enabled', true);
        config()->set('pos_sync.url', 'https://pos_foodlab.test');
        config()->set('pos_sync.secret', 'shared-test-secret');
        Queue::fake();

        $res = $this->postJson('/api/v1/modules/cmo/brands', ['name' => 'Kopiko'])->assertCreated();
        $brandId = $res->json('data.id');

        Queue::assertPushed(PushMasterDataToPosJob::class, function (PushMasterDataToPosJob $job) use ($brandId): bool {
            return ($job->payload['brands'][0]['erp_id'] ?? null) === $brandId
                && ($job->payload['brands'][0]['name'] ?? null) === 'Kopiko'
                && ($job->payload['brands'][0]['is_active'] ?? null) === true;
        });

        $this->deleteJson("/api/v1/modules/cmo/brands/{$brandId}")->assertOk();

        Queue::assertPushed(PushMasterDataToPosJob::class, function (PushMasterDataToPosJob $job) use ($brandId): bool {
            return ($job->payload['brands'][0]['erp_id'] ?? null) === $brandId
                && ($job->payload['brands'][0]['is_active'] ?? null) === false;
        });
    });
});
