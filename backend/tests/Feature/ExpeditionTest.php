<?php

use App\Http\Resources\ExpeditionResource;
use App\Models\Company;
use App\Models\Expedition;
use App\Modules\CMO\Services\CmoService;
use App\Modules\CMO\Services\ExpeditionService;
use App\Support\CompanyOwnerScope;
use App\Support\IndexQuery;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

describe('Expedition CMO module', function () {
    beforeEach(function () {
        Cache::flush();
        actingAsErpUser();
    });

    it('supports CRUD, QueryBuilder filtering/sorting/includes/pagination, active_company scoping, caching, and JsonResource structure', function () {
        $companyA = Company::factory()->create(['name' => 'PT. CMO Alpha']);
        $companyB = Company::factory()->create(['name' => 'PT. CMO Beta']);

        // Warm dependent CMO overview cache to confirm writes invalidate it
        $this->getJson('/api/v1/modules/cmo')->assertOk();
        expect(Cache::has(CmoService::CACHE_KEY))->toBeTrue();

        // Create via SaveExpeditionRequest + DB::transaction (omitted delivery_fee defaults to 0.00; company_owner_id resolves from X-Active-Company-Id)
        $createRes = $this->postJson('/api/v1/modules/cmo/expeditions', [
            'name' => '  Kurir   100%  Cepat  ',
        ], [
            'X-Active-Company-Id' => (string) $companyA->id,
        ]);

        $createRes->assertCreated()
            ->assertJsonStructure([
                'data' => [
                    'id',
                    'company_owner_id',
                    'name',
                    'delivery_fee',
                    'company_owner' => ['id', 'name'],
                    'created_at',
                    'updated_at',
                    'deleted_at',
                ],
            ])
            ->assertJsonMissingPath('data.active_flag')
            ->assertJsonMissingPath('data.payment_packets')
            ->assertJsonPath('data.company_owner_id', $companyA->id)
            ->assertJsonPath('data.name', 'Kurir 100% Cepat')
            ->assertJsonPath('data.delivery_fee', 0)
            ->assertJsonPath('data.company_owner.id', $companyA->id);

        expect(Cache::has(CmoService::CACHE_KEY))->toBeFalse();

        $kurirCepatId = $createRes->json('data.id');
        $expAlpha = Expedition::factory()->create([
            'company_owner_id' => $companyA->id,
            'name' => 'JNE Alpha_Lab',
            'delivery_fee' => 15000.50,
        ]);
        $expBeta = Expedition::factory()->create([
            'company_owner_id' => $companyB->id,
            'name' => 'SiCepat Beta',
            'delivery_fee' => 30000.00,
        ]);

        // Unfiltered list uses defaultSort('name', 'id') and populates cache
        expect(Cache::has(ExpeditionService::CACHE_KEY_LIST))->toBeFalse();

        $this->getJson('/api/v1/modules/cmo/expeditions')
            ->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('meta.cache_key', ExpeditionService::CACHE_KEY_LIST)
            ->assertJsonPath('data.0.id', $expAlpha->id)
            ->assertJsonPath('data.1.id', $kurirCepatId)
            ->assertJsonPath('data.2.id', $expBeta->id);

        expect(Cache::has(ExpeditionService::CACHE_KEY_LIST))->toBeTrue();

        // Tenant-scoped: ?active_company=1 filters expeditions to the active company owner
        $this->getJson('/api/v1/modules/cmo/expeditions?active_company=1', [
            'X-Active-Company-Id' => (string) $companyA->id,
        ])->assertOk()->assertJsonCount(2, 'data');

        $this->getJson('/api/v1/modules/cmo/expeditions?active_company=1', [
            'X-Active-Company-Id' => (string) $companyB->id,
        ])->assertOk()->assertJsonCount(1, 'data');

        // Filters: company_owner_id, name/search with LIKE escaping & whitespace skipping, min/max delivery_fee
        $this->getJson("/api/v1/modules/cmo/expeditions?filter[company_owner_id]={$companyB->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $expBeta->id);

        $this->getJson('/api/v1/modules/cmo/expeditions?filter[name]='.urlencode('100%'))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $kurirCepatId);

        $this->getJson('/api/v1/modules/cmo/expeditions?filter[search]='.urlencode('Alpha_'))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $expAlpha->id);

        $this->getJson('/api/v1/modules/cmo/expeditions?search=Beta')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $expBeta->id);

        $this->getJson('/api/v1/modules/cmo/expeditions?filter[name]=%20%20%20')
            ->assertOk()
            ->assertJsonCount(3, 'data');

        $this->getJson('/api/v1/modules/cmo/expeditions?filter[min_delivery_fee]=15000&filter[max_delivery_fee]=25000')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $expAlpha->id);

        $this->getJson('/api/v1/modules/cmo/expeditions?min_delivery_fee=20000')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $expBeta->id);

        // Sorts, pagination + per_page cap & includes
        $this->getJson('/api/v1/modules/cmo/expeditions?sort=-delivery_fee&per_page=2&page=1')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.total', 3)
            ->assertJsonPath('meta.per_page', 2)
            ->assertJsonPath('data.0.id', $expBeta->id)
            ->assertJsonPath('data.1.id', $expAlpha->id);

        $this->getJson('/api/v1/modules/cmo/expeditions?sort=id&page=1&per_page=99999')
            ->assertOk()
            ->assertJsonPath('meta.per_page', IndexQuery::MAX_PER_PAGE)
            ->assertJsonPath('data.0.id', $kurirCepatId);

        $this->getJson('/api/v1/modules/cmo/expeditions?sort=-created_at')
            ->assertOk()
            ->assertJsonCount(3, 'data');

        $this->getJson('/api/v1/modules/cmo/expeditions?include=companyOwner')
            ->assertOk()
            ->assertJsonStructure(['data' => [['id', 'name', 'delivery_fee', 'company_owner']]]);

        // Show single expedition
        $this->getJson("/api/v1/modules/cmo/expeditions/{$kurirCepatId}")
            ->assertOk()
            ->assertJsonPath('data.id', $kurirCepatId)
            ->assertJsonPath('data.name', 'Kurir 100% Cepat')
            ->assertJsonPath('data.company_owner.id', $companyA->id);

        // PUT update keeping same name works and invalidates caches
        $this->putJson("/api/v1/modules/cmo/expeditions/{$kurirCepatId}", [
            'company_owner_id' => $companyA->id,
            'name' => 'Kurir 100% Cepat',
            'delivery_fee' => 12500.25,
        ])->assertOk()
            ->assertJsonPath('data.name', 'Kurir 100% Cepat')
            ->assertJsonPath('data.delivery_fee', 12500.25);

        expect(Cache::has(ExpeditionService::CACHE_KEY_LIST))->toBeFalse();

        // Partial PATCH with empty payload keeps existing values
        $this->patchJson("/api/v1/modules/cmo/expeditions/{$kurirCepatId}", [])
            ->assertOk()
            ->assertJsonPath('data.name', 'Kurir 100% Cepat')
            ->assertJsonPath('data.delivery_fee', 12500.25);

        // Partial PATCH updating only delivery_fee preserves name & company_owner_id
        $this->patchJson("/api/v1/modules/cmo/expeditions/{$kurirCepatId}", [
            'delivery_fee' => 18000.75,
        ])->assertOk()
            ->assertJsonPath('data.name', 'Kurir 100% Cepat')
            ->assertJsonPath('data.company_owner_id', $companyA->id)
            ->assertJsonPath('data.delivery_fee', 18000.75);

        // Partial PATCH updating name normalizes whitespace
        $this->patchJson("/api/v1/modules/cmo/expeditions/{$kurirCepatId}", [
            'name' => '  Kurir   Kilat  ',
        ])->assertOk()
            ->assertJsonPath('data.name', 'Kurir Kilat')
            ->assertJsonPath('data.delivery_fee', 18000.75);

        // Soft delete clears caches and hides record
        $this->getJson('/api/v1/modules/cmo')->assertOk();
        $this->getJson('/api/v1/modules/cmo/expeditions')->assertOk();
        $this->getJson('/api/v1/modules/cmo/expeditions', ['X-Active-Company-Id' => (string) $companyA->id])->assertOk();
        expect(Cache::has(ExpeditionService::CACHE_KEY_LIST))->toBeTrue();
        expect(Cache::has(CompanyOwnerScope::listCacheKey(ExpeditionService::CACHE_KEY_LIST, $companyA->id)))->toBeTrue();
        expect(Cache::has(CmoService::CACHE_KEY))->toBeTrue();

        $this->deleteJson("/api/v1/modules/cmo/expeditions/{$kurirCepatId}")
            ->assertOk()
            ->assertJsonStructure(['message']);

        expect(Cache::has(ExpeditionService::CACHE_KEY_LIST))->toBeFalse();
        expect(Cache::has(CompanyOwnerScope::listCacheKey(ExpeditionService::CACHE_KEY_LIST, $companyA->id)))->toBeFalse();
        expect(Cache::has(CmoService::CACHE_KEY))->toBeFalse();
        $this->assertSoftDeleted('expeditions', ['id' => $kurirCepatId]);
        $this->getJson("/api/v1/modules/cmo/expeditions/{$kurirCepatId}")->assertNotFound();
    });

    it('enforces validation bounds, cross-company uniqueness, active-duplicate rejection (case & whitespace), and reuse after soft delete', function () {
        $companyA = Company::factory()->create(['name' => 'PT. Ekspedisi Alpha']);
        $companyB = Company::factory()->create(['name' => 'PT. Ekspedisi Beta']);

        // Missing, empty/whitespace-only & >150-char names fail with 422
        $this->postJson('/api/v1/modules/cmo/expeditions', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);

        $this->postJson('/api/v1/modules/cmo/expeditions', [
            'company_owner_id' => $companyA->id,
            'name' => '   ',
        ])->assertUnprocessable()->assertJsonValidationErrors(['name']);

        $this->postJson('/api/v1/modules/cmo/expeditions', [
            'company_owner_id' => $companyA->id,
            'name' => str_repeat('E', 151),
        ])->assertUnprocessable()->assertJsonValidationErrors(['name']);

        // Delivery fee bounds: negative, > 2 decimals, > max decimal(18,2), and null fail with 422
        foreach ([-1, 100.123, '99999999999999999.99', null] as $invalidFee) {
            $this->postJson('/api/v1/modules/cmo/expeditions', [
                'company_owner_id' => $companyA->id,
                'name' => 'Kurir Valid',
                'delivery_fee' => $invalidFee,
            ])->assertUnprocessable()->assertJsonValidationErrors(['delivery_fee']);
        }

        // Invalid or soft-deleted company_owner_id fails with 422
        $deletedCompany = Company::factory()->create();
        $deletedCompany->delete();

        $this->postJson('/api/v1/modules/cmo/expeditions', [
            'company_owner_id' => 999999,
            'name' => 'Kurir Missing Owner',
        ])->assertUnprocessable()->assertJsonValidationErrors(['company_owner_id']);

        $this->postJson('/api/v1/modules/cmo/expeditions', [
            'company_owner_id' => $deletedCompany->id,
            'name' => 'Kurir Deleted Owner',
        ])->assertUnprocessable()->assertJsonValidationErrors(['company_owner_id']);

        // Create active expedition with normalized spacing
        $first = $this->postJson('/api/v1/modules/cmo/expeditions', [
            'company_owner_id' => $companyA->id,
            'name' => '  JNE   Express  ',
            'delivery_fee' => 15000,
        ])->assertCreated()
            ->assertJsonPath('data.name', 'JNE Express');

        $firstId = $first->json('data.id');

        // Exact, case-variant, and whitespace-padded duplicates in the SAME company fail with 422
        foreach (['JNE Express', 'jne express', '  JNE   EXPRESS '] as $duplicateName) {
            $this->postJson('/api/v1/modules/cmo/expeditions', [
                'company_owner_id' => $companyA->id,
                'name' => $duplicateName,
                'delivery_fee' => 20000,
            ])->assertUnprocessable()->assertJsonValidationErrors(['name']);
        }

        // Same name in a DIFFERENT company is allowed
        $otherCompanySameName = $this->postJson('/api/v1/modules/cmo/expeditions', [
            'company_owner_id' => $companyB->id,
            'name' => 'JNE Express',
            'delivery_fee' => 16000,
        ])->assertCreated();

        // Updating another expedition in companyA to a colliding name (PUT & PATCH) fails with 422
        $second = $this->postJson('/api/v1/modules/cmo/expeditions', [
            'company_owner_id' => $companyA->id,
            'name' => 'J&T Express',
            'delivery_fee' => 14000,
        ])->assertCreated();

        $secondId = $second->json('data.id');

        $this->putJson("/api/v1/modules/cmo/expeditions/{$secondId}", [
            'company_owner_id' => $companyA->id,
            'name' => 'jne express',
            'delivery_fee' => 14000,
        ])->assertUnprocessable()->assertJsonValidationErrors(['name']);

        $this->patchJson("/api/v1/modules/cmo/expeditions/{$secondId}", [
            'name' => '  JNE   EXPRESS  ',
        ])->assertUnprocessable()->assertJsonValidationErrors(['name']);

        // Moving companyB's expedition with colliding name into companyA fails with 422
        $this->patchJson('/api/v1/modules/cmo/expeditions/'.$otherCompanySameName->json('data.id'), [
            'company_owner_id' => $companyA->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['name']);

        // Soft delete frees the name for re-creation
        $this->deleteJson("/api/v1/modules/cmo/expeditions/{$firstId}")->assertOk();

        $recreated = $this->postJson('/api/v1/modules/cmo/expeditions', [
            'company_owner_id' => $companyA->id,
            'name' => 'JNE Express',
            'delivery_fee' => 17500,
        ])->assertCreated()
            ->assertJsonPath('data.name', 'JNE Express');

        expect($recreated->json('data.id'))->not->toBe($firstId);
    });

    it('renders ExpeditionResource conditional relations cleanly and serves OpenAPI docs', function () {
        $expedition = Expedition::factory()->create([
            'name' => 'Ekspedisi Resource Test',
            'delivery_fee' => 12500.50,
        ]);

        $unloaded = (new ExpeditionResource($expedition))->resolve(Request::create('/'));
        expect($unloaded)
            ->toHaveKeys(['id', 'company_owner_id', 'name', 'delivery_fee', 'created_at', 'updated_at', 'deleted_at'])
            ->not->toHaveKey('company_owner')
            ->not->toHaveKey('payment_packets');
        expect($unloaded['delivery_fee'])->toBe(12500.5);

        $expedition->load('companyOwner');
        $expedition->setRelation('paymentPackets', collect([['id' => 1, 'name' => 'Sample Packet']]));
        $loaded = (new ExpeditionResource($expedition))->resolve(Request::create('/'));
        expect($loaded['company_owner'])->not->toBeNull();
        expect($loaded['payment_packets'])->toHaveCount(1);

        $this->getJson('/docs/api.json')
            ->assertOk()
            ->assertJsonPath('openapi', fn ($v) => is_string($v) && $v !== '');
    });
});
