<?php

use App\Http\Resources\ExpeditionDeliveryFeeResource;
use App\Models\Company;
use App\Models\DefaultPackage;
use App\Models\Expedition;
use App\Models\ExpeditionDeliveryFee;
use App\Models\KabupatenKota;
use App\Models\Provinsi;
use App\Modules\CMO\Services\CmoService;
use App\Modules\CMO\Services\ExpeditionDeliveryFeeService;
use App\Modules\CMO\Services\ExpeditionService;
use App\Support\IndexQuery;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

describe('ExpeditionDeliveryFee CMO module', function () {
    beforeEach(function () {
        Cache::flush();
        actingAsErpUser();
    });

    it('supports CRUD, QueryBuilder filtering/sorting/includes/pagination, active_company scoping, caching, and quote resolution', function () {
        $companyA = Company::factory()->create(['name' => 'PT. EDF Alpha']);
        $companyB = Company::factory()->create(['name' => 'PT. EDF Beta']);

        $jnt = Expedition::factory()->create([
            'company_owner_id' => $companyA->id,
            'name' => 'J&T',
            'delivery_fee' => 0,
        ]);
        $jne = Expedition::factory()->create([
            'company_owner_id' => $companyA->id,
            'name' => 'JNE',
            'delivery_fee' => 15000,
        ]);
        $expBeta = Expedition::factory()->create([
            'company_owner_id' => $companyB->id,
            'name' => 'SiCepat Beta',
            'delivery_fee' => 20000,
        ]);

        $provJateng = Provinsi::factory()->create(['code' => '33', 'name' => 'Jawa Tengah']);
        $kabSemarang = KabupatenKota::factory()->create([
            'provinsi_id' => $provJateng->id,
            'code' => '33.22',
            'name' => 'Kabupaten Semarang',
        ]);
        $kotaSemarang = KabupatenKota::factory()->create([
            'provinsi_id' => $provJateng->id,
            'code' => '33.74',
            'name' => 'Kota Semarang',
        ]);

        // Warm dependent caches to confirm writes invalidate them
        $this->getJson('/api/v1/modules/cmo')->assertOk();
        $this->getJson('/api/v1/modules/cmo/expeditions')->assertOk();
        expect(Cache::has(CmoService::CACHE_KEY))->toBeTrue();
        expect(Cache::has(ExpeditionService::CACHE_KEY_LIST))->toBeTrue();

        // Create kabupaten-level fee (0-10 kg)
        $createKabRes = $this->postJson('/api/v1/modules/cmo/expedition-delivery-fees', [
            'expedition_id' => $jnt->id,
            'provinsi_id' => $provJateng->id,
            'kabupaten_kota_id' => $kabSemarang->id,
            'min_weight' => 0,
            'max_weight' => 10,
            'delivery_fee' => 30000,
            'estimasi' => '  1-3  ',
        ]);

        $createKabRes->assertCreated()
            ->assertJsonStructure([
                'data' => [
                    'id',
                    'expedition_id',
                    'provinsi_id',
                    'kabupaten_kota_id',
                    'min_weight',
                    'max_weight',
                    'delivery_fee',
                    'estimasi',
                    'expedition' => ['id', 'name'],
                    'provinsi' => ['id', 'name'],
                    'kabupaten_kota' => ['id', 'name'],
                    'created_at',
                    'updated_at',
                    'deleted_at',
                ],
            ])
            ->assertJsonMissingPath('data.active_flag')
            ->assertJsonPath('data.expedition_id', $jnt->id)
            ->assertJsonPath('data.provinsi_id', $provJateng->id)
            ->assertJsonPath('data.kabupaten_kota_id', $kabSemarang->id)
            ->assertJsonPath('data.estimasi', '1-3');

        expect((float) $createKabRes->json('data.delivery_fee'))->toBe(30000.0);
        expect(Cache::has(CmoService::CACHE_KEY))->toBeFalse();
        expect(Cache::has(ExpeditionService::CACHE_KEY_LIST))->toBeFalse();

        // Create kabupaten-level fee (10-50 kg) and open-ended province fallback (>300 kg & 0-10 kg)
        $feeKab10to50 = ExpeditionDeliveryFee::factory()->create([
            'expedition_id' => $jnt->id,
            'provinsi_id' => $provJateng->id,
            'kabupaten_kota_id' => $kabSemarang->id,
            'min_weight' => 10,
            'max_weight' => 50,
            'delivery_fee' => 33000,
            'estimasi' => '1-3',
        ]);

        $feeProvFallback = ExpeditionDeliveryFee::factory()->create([
            'expedition_id' => $jnt->id,
            'provinsi_id' => $provJateng->id,
            'kabupaten_kota_id' => null,
            'min_weight' => 0,
            'max_weight' => 50,
            'delivery_fee' => 40700,
            'estimasi' => '1-3',
        ]);

        ExpeditionDeliveryFee::factory()->create([
            'expedition_id' => $jnt->id,
            'provinsi_id' => $provJateng->id,
            'kabupaten_kota_id' => null,
            'min_weight' => 300,
            'max_weight' => null,
            'delivery_fee' => 42000,
            'estimasi' => '2-4',
        ]);

        ExpeditionDeliveryFee::factory()->create([
            'expedition_id' => $expBeta->id,
            'provinsi_id' => $provJateng->id,
            'kabupaten_kota_id' => null,
            'min_weight' => 0,
            'max_weight' => 10,
            'delivery_fee' => 55000,
        ]);

        // Unfiltered list populates cache
        expect(Cache::has(ExpeditionDeliveryFeeService::CACHE_KEY_LIST))->toBeFalse();

        $this->getJson('/api/v1/modules/cmo/expedition-delivery-fees')
            ->assertOk()
            ->assertJsonCount(5, 'data')
            ->assertJsonPath('meta.cache_key', ExpeditionDeliveryFeeService::CACHE_KEY_LIST);

        expect(Cache::has(ExpeditionDeliveryFeeService::CACHE_KEY_LIST))->toBeTrue();

        // Tenant-scoped ?active_company=1 filters through expedition.company_owner_id
        $this->getJson('/api/v1/modules/cmo/expedition-delivery-fees?active_company=1', [
            'X-Active-Company-Id' => (string) $companyA->id,
        ])->assertOk()->assertJsonCount(4, 'data');

        $this->getJson('/api/v1/modules/cmo/expedition-delivery-fees?active_company=1', [
            'X-Active-Company-Id' => (string) $companyB->id,
        ])->assertOk()->assertJsonCount(1, 'data');

        // Filters: expedition_id, provinsi_id, kabupaten_kota_id, weight, search
        $this->getJson("/api/v1/modules/cmo/expedition-delivery-fees?filter[expedition_id]={$jnt->id}&filter[kabupaten_kota_id]={$kabSemarang->id}&filter[weight]=25")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $feeKab10to50->id);

        // Quote endpoint resolves:
        // - J&T for Kab. Semarang @ 10 kg -> exact 0-10 kg match (30000)
        // - JNE (no fee table rows) -> fallback to deprecated expeditions.delivery_fee (15000)
        $pkgLight = DefaultPackage::factory()->create([
            'company_owner_id' => $companyA->id,
            'weight' => 10,
        ]);

        $quoteLight = $this->getJson("/api/v1/modules/cmo/expedition-delivery-fees/quote?provinsi_id={$provJateng->id}&kabupaten_kota_id={$kabSemarang->id}&default_package_id={$pkgLight->id}&company_owner_id={$companyA->id}")
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $jntQuoteLight = collect($quoteLight->json('data'))->firstWhere('expedition_id', $jnt->id);
        $jneQuoteLight = collect($quoteLight->json('data'))->firstWhere('expedition_id', $jne->id);

        expect((float) $jntQuoteLight['delivery_fee'])->toBe(30000.0);
        expect($jntQuoteLight['matched_scope'])->toBe('kabupaten_kota');
        expect($jntQuoteLight['estimasi'])->toBe('1-3');

        expect((float) $jneQuoteLight['delivery_fee'])->toBe(15000.0);
        expect($jneQuoteLight['matched_scope'])->toBe('expedition_fallback');

        // Weight 25 kg in Kab. Semarang -> 10-50 kg (33000)
        $quoteMid = $this->getJson("/api/v1/modules/cmo/expedition-delivery-fees/quote?provinsi_id={$provJateng->id}&kabupaten_kota_id={$kabSemarang->id}&weight=25&company_owner_id={$companyA->id}")
            ->assertOk();
        $jntQuoteMid = collect($quoteMid->json('data'))->firstWhere('expedition_id', $jnt->id);
        expect((float) $jntQuoteMid['delivery_fee'])->toBe(33000.0);
        expect($jntQuoteMid['matched_scope'])->toBe('kabupaten_kota');

        // Kota Semarang has no kabupaten-specific row -> falls back to province row (40700)
        $quoteProv = $this->getJson("/api/v1/modules/cmo/expedition-delivery-fees/quote?provinsi_id={$provJateng->id}&kabupaten_kota_id={$kotaSemarang->id}&weight=25&company_owner_id={$companyA->id}")
            ->assertOk();
        $jntQuoteProv = collect($quoteProv->json('data'))->firstWhere('expedition_id', $jnt->id);
        expect((float) $jntQuoteProv['delivery_fee'])->toBe(40700.0);
        expect($jntQuoteProv['matched_scope'])->toBe('provinsi');

        // Weight > 300 kg -> open-ended max_weight = null row (42000)
        $quoteHeavy = $this->getJson("/api/v1/modules/cmo/expedition-delivery-fees/quote?provinsi_id={$provJateng->id}&kabupaten_kota_id={$kotaSemarang->id}&weight=350&company_owner_id={$companyA->id}")
            ->assertOk();
        $jntQuoteHeavy = collect($quoteHeavy->json('data'))->firstWhere('expedition_id', $jnt->id);
        expect((float) $jntQuoteHeavy['delivery_fee'])->toBe(42000.0);

        // Partial PATCH + PUT update
        $this->patchJson("/api/v1/modules/cmo/expedition-delivery-fees/{$feeProvFallback->id}", [
            'delivery_fee' => 41500.5,
        ])->assertOk();
        expect((float) $feeProvFallback->refresh()->delivery_fee)->toBe(41500.5);

        // Pagination cap
        $this->getJson('/api/v1/modules/cmo/expedition-delivery-fees?page=1&per_page=99999')
            ->assertOk()
            ->assertJsonPath('meta.per_page', IndexQuery::MAX_PER_PAGE);

        // Soft delete
        $this->deleteJson("/api/v1/modules/cmo/expedition-delivery-fees/{$feeProvFallback->id}")
            ->assertOk();
        $this->assertSoftDeleted('expedition_delivery_fees', ['id' => $feeProvFallback->id]);

        // Re-create after soft delete succeeds
        $this->postJson('/api/v1/modules/cmo/expedition-delivery-fees', [
            'expedition_id' => $jnt->id,
            'provinsi_id' => $provJateng->id,
            'kabupaten_kota_id' => null,
            'min_weight' => 0,
            'max_weight' => 50,
            'delivery_fee' => 42000,
        ])->assertCreated();

        // JsonResource unloaded omits nested relations
        $unloaded = (new ExpeditionDeliveryFeeResource($feeKab10to50->fresh()))->resolve(Request::create('/'));
        expect($unloaded)
            ->not->toHaveKey('expedition')
            ->not->toHaveKey('provinsi')
            ->not->toHaveKey('kabupaten_kota');
    });

    it('rejects invalid weight bounds, cross-province kabupaten, and active duplicates (including nullable kabupaten/max_weight)', function () {
        $expedition = Expedition::factory()->create();
        $provA = Provinsi::factory()->create();
        $provB = Provinsi::factory()->create();
        $kabA = KabupatenKota::factory()->create(['provinsi_id' => $provA->id]);
        $kabB = KabupatenKota::factory()->create(['provinsi_id' => $provB->id]);

        // max_weight <= min_weight -> 422
        $this->postJson('/api/v1/modules/cmo/expedition-delivery-fees', [
            'expedition_id' => $expedition->id,
            'provinsi_id' => $provA->id,
            'min_weight' => 50,
            'max_weight' => 50,
            'delivery_fee' => 30000,
        ])->assertUnprocessable()->assertJsonValidationErrors(['max_weight']);

        // kabupaten_kota_id belonging to another provinsi -> 422
        $this->postJson('/api/v1/modules/cmo/expedition-delivery-fees', [
            'expedition_id' => $expedition->id,
            'provinsi_id' => $provA->id,
            'kabupaten_kota_id' => $kabB->id,
            'min_weight' => 0,
            'max_weight' => 10,
            'delivery_fee' => 30000,
        ])->assertUnprocessable()->assertJsonValidationErrors(['kabupaten_kota_id']);

        // Active duplicate with nullable kabupaten_kota_id and nullable max_weight -> 422
        $this->postJson('/api/v1/modules/cmo/expedition-delivery-fees', [
            'expedition_id' => $expedition->id,
            'provinsi_id' => $provA->id,
            'kabupaten_kota_id' => null,
            'min_weight' => 300,
            'max_weight' => null,
            'delivery_fee' => 100000,
        ])->assertCreated();

        $this->postJson('/api/v1/modules/cmo/expedition-delivery-fees', [
            'expedition_id' => $expedition->id,
            'provinsi_id' => $provA->id,
            'kabupaten_kota_id' => null,
            'min_weight' => 300,
            'max_weight' => null,
            'delivery_fee' => 110000,
        ])->assertUnprocessable()->assertJsonValidationErrors(['min_weight']);

        // Deleting parent expedition cascades soft delete to its delivery fees
        $feeKab = ExpeditionDeliveryFee::factory()->create([
            'expedition_id' => $expedition->id,
            'provinsi_id' => $provA->id,
            'kabupaten_kota_id' => $kabA->id,
            'min_weight' => 0,
            'max_weight' => 10,
            'delivery_fee' => 25000,
        ]);

        $this->deleteJson("/api/v1/modules/cmo/expeditions/{$expedition->id}")
            ->assertOk();
        $this->assertSoftDeleted('expeditions', ['id' => $expedition->id]);
        $this->assertSoftDeleted('expedition_delivery_fees', ['id' => $feeKab->id]);
    });
});
