<?php

use App\Enums\ItemType;
use App\Enums\PaymentInvoiceStatus;
use App\Enums\PaymentType;
use App\Http\Resources\PaymentPacketResource;
use App\Models\Company;
use App\Models\DefaultPackage;
use App\Models\Expedition;
use App\Models\ExpeditionDeliveryFee;
use App\Models\Item;
use App\Models\KabupatenKota;
use App\Models\Kecamatan;
use App\Models\Kelurahan;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketContract;
use App\Models\PaymentPacketInvoice;
use App\Models\Provinsi;
use App\Modules\CMO\Services\CmoService;
use App\Modules\CMO\Services\PaymentPacketService;
use App\Support\CompanyOwnerScope;
use App\Support\IndexQuery;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

describe('PaymentPacket CMO module', function () {
    beforeEach(function () {
        Cache::flush();
        actingAsErpUser();
    });

    it('supports CRUD, QueryBuilder filtering/sorting/includes/pagination, active_company scoping, caching, and JsonResource structure', function () {
        $companyA = Company::factory()->create(['name' => 'PT. Packet Alpha']);
        $companyB = Company::factory()->create(['name' => 'PT. Packet Beta']);

        $packageA = DefaultPackage::factory()->create(['company_owner_id' => $companyA->id]);
        $packageB = DefaultPackage::factory()->create(['company_owner_id' => $companyB->id]);
        $expeditionA = Expedition::factory()->create(['company_owner_id' => $companyA->id, 'name' => 'JNE Packet']);
        $expeditionB = Expedition::factory()->create(['company_owner_id' => $companyB->id, 'name' => 'SiCepat Packet']);

        $kelurahan1 = Kelurahan::factory()->create();
        $kecamatan1 = $kelurahan1->kecamatan;
        $kabupaten1 = $kecamatan1->kabupatenKota;
        $provinsi1 = $kabupaten1->provinsi;

        $kelurahan2 = Kelurahan::factory()->create();
        $kecamatan2 = $kelurahan2->kecamatan;
        $kabupaten2 = $kecamatan2->kabupatenKota;
        $provinsi2 = $kabupaten2->provinsi;

        // Warm dependent CMO overview cache to confirm writes invalidate it
        $this->getJson('/api/v1/modules/cmo')->assertOk();
        expect(Cache::has(CmoService::CACHE_KEY))->toBeTrue();

        // Create via SavePaymentPacketRequest (company_owner_id resolves from X-Active-Company-Id)
        $createRes = $this->postJson('/api/v1/modules/cmo/payment-packets', [
            'default_package_id' => $packageA->id,
            'expedition_id' => $expeditionA->id,
            'payment_type' => PaymentType::Dp->value,
            'nik' => '3273010101900001',
            'name' => '  Budi   100%   Santoso  ',
            'jenis_kelamin' => 'Laki-laki',
            'phone_number' => ' 081234567890 ',
            'wa_number' => '   ',
            'send_address' => "  Jl. Merdeka   No. 10  \n Bandung  ",
            'outlet_address' => "  Jl. Gerai   Utama No. 5  \n Bandung  ",
            'provinsi_id' => $provinsi1->id,
            'kabupaten_kota_id' => $kabupaten1->id,
            'kecamatan_id' => $kecamatan1->id,
            'kelurahan_id' => $kelurahan1->id,
            'latitude_longitude' => ' -6.917464,   107.619123 ',
        ], [
            'X-Active-Company-Id' => (string) $companyA->id,
        ]);

        $createRes->assertCreated()
            ->assertJsonStructure([
                'data' => [
                    'id',
                    'company_owner_id',
                    'default_package_id',
                    'expedition_id',
                    'payment_type',
                    'is_reorder',
                    'nik',
                    'name',
                    'jenis_kelamin',
                    'phone_number',
                    'wa_number',
                    'send_address',
                    'outlet_address',
                    'provinsi_id',
                    'kabupaten_kota_id',
                    'kecamatan_id',
                    'kelurahan_id',
                    'latitude_longitude',
                    'company_owner' => ['id', 'name'],
                    'default_package' => ['id', 'brand_name'],
                    'expedition' => ['id', 'name'],
                    'provinsi' => ['id', 'name'],
                    'kabupaten_kota' => ['id', 'name'],
                    'kecamatan' => ['id', 'name'],
                    'kelurahan' => ['id', 'name'],
                    'created_at',
                    'updated_at',
                    'deleted_at',
                ],
            ])
            ->assertJsonMissingPath('data.active_flag')
            ->assertJsonMissingPath('data.items')
            ->assertJsonMissingPath('data.invoices')
            ->assertJsonMissingPath('data.contract')
            ->assertJsonPath('data.company_owner_id', $companyA->id)
            ->assertJsonPath('data.name', 'Budi 100% Santoso')
            ->assertJsonPath('data.wa_number', null)
            ->assertJsonPath('data.send_address', 'Jl. Merdeka No. 10 Bandung')
            ->assertJsonPath('data.outlet_address', 'Jl. Gerai Utama No. 5 Bandung')
            ->assertJsonPath('data.latitude_longitude', '-6.917464, 107.619123')
            ->assertJsonPath('data.payment_type', 'DP')
            ->assertJsonPath('data.is_reorder', false);

        expect(Cache::has(CmoService::CACHE_KEY))->toBeFalse();

        $packetBudiId = $createRes->json('data.id');

        $packetAlpha = PaymentPacket::factory()->create([
            'company_owner_id' => $companyA->id,
            'default_package_id' => $packageA->id,
            'expedition_id' => $expeditionA->id,
            'payment_type' => PaymentType::Pelunasan->value,
            'nik' => '3273010101910002',
            'name' => 'Siti Alpha_Lab',
            'jenis_kelamin' => 'Perempuan',
            'phone_number' => '081299990001',
            'wa_number' => '081299990002',
            'provinsi_id' => $provinsi1->id,
            'kabupaten_kota_id' => $kabupaten1->id,
            'kecamatan_id' => $kecamatan1->id,
            'kelurahan_id' => $kelurahan1->id,
        ]);

        $packetBeta = PaymentPacket::factory()->create([
            'company_owner_id' => $companyB->id,
            'default_package_id' => $packageB->id,
            'expedition_id' => $expeditionB->id,
            'payment_type' => PaymentType::LangsungLunas->value,
            'nik' => '3273010101920003',
            'name' => 'Agus Beta',
            'jenis_kelamin' => 'Laki-laki',
            'phone_number' => '081388880003',
            'wa_number' => null,
            'provinsi_id' => $provinsi2->id,
            'kabupaten_kota_id' => $kabupaten2->id,
            'kecamatan_id' => $kecamatan2->id,
            'kelurahan_id' => $kelurahan2->id,
        ]);

        // Unfiltered list uses defaultSort('-created_at', '-id') and populates cache
        expect(Cache::has(PaymentPacketService::CACHE_KEY_LIST))->toBeFalse();

        $this->getJson('/api/v1/modules/cmo/payment-packets')
            ->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('meta.cache_key', PaymentPacketService::CACHE_KEY_LIST)
            ->assertJsonPath('data.0.id', $packetBeta->id)
            ->assertJsonPath('data.1.id', $packetAlpha->id)
            ->assertJsonPath('data.2.id', $packetBudiId);

        expect(Cache::has(PaymentPacketService::CACHE_KEY_LIST))->toBeTrue();

        // Tenant-scoped: ?active_company=1 filters payment packets to the active company owner
        $this->getJson('/api/v1/modules/cmo/payment-packets?active_company=1', [
            'X-Active-Company-Id' => (string) $companyA->id,
        ])->assertOk()->assertJsonCount(2, 'data');

        $this->getJson('/api/v1/modules/cmo/payment-packets?active_company=1', [
            'X-Active-Company-Id' => (string) $companyB->id,
        ])->assertOk()->assertJsonCount(1, 'data');

        // Filters: exact FKs, payment_type, LIKE escaping on name/nik/phone_number/search & whitespace skipping
        $this->getJson("/api/v1/modules/cmo/payment-packets?filter[company_owner_id]={$companyB->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $packetBeta->id);

        $this->getJson('/api/v1/modules/cmo/payment-packets?filter[payment_type]='.urlencode('Langsung Lunas'))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $packetBeta->id);

        $this->getJson('/api/v1/modules/cmo/payment-packets?payment_type=Pelunasan')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $packetAlpha->id);

        $this->getJson('/api/v1/modules/cmo/payment-packets?filter[is_reorder]=0')
            ->assertOk()
            ->assertJsonCount(3, 'data');

        $this->getJson('/api/v1/modules/cmo/payment-packets?filter[is_reorder]=1')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        $this->getJson("/api/v1/modules/cmo/payment-packets?filter[provinsi_id]={$provinsi2->id}&filter[kabupaten_kota_id]={$kabupaten2->id}&filter[kecamatan_id]={$kecamatan2->id}&filter[kelurahan_id]={$kelurahan2->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $packetBeta->id);

        $this->getJson('/api/v1/modules/cmo/payment-packets?filter[name]='.urlencode('100%'))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $packetBudiId);

        $this->getJson('/api/v1/modules/cmo/payment-packets?filter[search]='.urlencode('Alpha_'))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $packetAlpha->id);

        $this->getJson('/api/v1/modules/cmo/payment-packets?filter[nik]=3273010101910002')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $packetAlpha->id);

        $this->getJson('/api/v1/modules/cmo/payment-packets?filter[phone_number]=08138888')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $packetBeta->id);

        $this->getJson('/api/v1/modules/cmo/payment-packets?filter[name]=%20%20%20')
            ->assertOk()
            ->assertJsonCount(3, 'data');

        // Sorts, pagination + per_page cap & includes
        $this->getJson('/api/v1/modules/cmo/payment-packets?sort=name&per_page=2&page=1')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.total', 3)
            ->assertJsonPath('meta.per_page', 2)
            ->assertJsonPath('data.0.id', $packetBeta->id)
            ->assertJsonPath('data.1.id', $packetBudiId);

        $this->getJson('/api/v1/modules/cmo/payment-packets?sort=id&page=1&per_page=99999')
            ->assertOk()
            ->assertJsonPath('meta.per_page', IndexQuery::MAX_PER_PAGE)
            ->assertJsonPath('data.0.id', $packetBudiId);

        $this->getJson('/api/v1/modules/cmo/payment-packets?include=companyOwner,defaultPackage,expedition,provinsi,kabupatenKota,kecamatan,kelurahan')
            ->assertOk()
            ->assertJsonStructure(['data' => [['id', 'name', 'company_owner', 'default_package', 'expedition', 'provinsi', 'kabupaten_kota', 'kecamatan', 'kelurahan']]]);

        // Show single payment packet
        $this->getJson("/api/v1/modules/cmo/payment-packets/{$packetBudiId}")
            ->assertOk()
            ->assertJsonPath('data.id', $packetBudiId)
            ->assertJsonPath('data.name', 'Budi 100% Santoso')
            ->assertJsonPath('data.kelurahan.id', $kelurahan1->id);

        // PUT update invalidates caches
        $this->putJson("/api/v1/modules/cmo/payment-packets/{$packetBudiId}", [
            'company_owner_id' => $companyA->id,
            'default_package_id' => $packageA->id,
            'expedition_id' => null,
            'payment_type' => PaymentType::Pelunasan->value,
            'nik' => '3273010101900099',
            'name' => 'Budi Santoso Updated',
            'jenis_kelamin' => 'Laki-laki',
            'phone_number' => '081234567899',
            'wa_number' => '081234567899',
            'send_address' => 'Jl. Sudirman No. 1',
            'outlet_address' => 'Jl. Sudirman Gerai No. 2',
            'provinsi_id' => $provinsi2->id,
            'kabupaten_kota_id' => $kabupaten2->id,
            'kecamatan_id' => $kecamatan2->id,
            'kelurahan_id' => $kelurahan2->id,
            'latitude_longitude' => null,
        ])->assertOk()
            ->assertJsonPath('data.name', 'Budi Santoso Updated')
            ->assertJsonPath('data.expedition_id', null)
            ->assertJsonPath('data.payment_type', 'Pelunasan')
            ->assertJsonPath('data.outlet_address', 'Jl. Sudirman Gerai No. 2')
            ->assertJsonPath('data.provinsi_id', $provinsi2->id)
            ->assertJsonPath('data.kelurahan_id', $kelurahan2->id);

        expect(Cache::has(PaymentPacketService::CACHE_KEY_LIST))->toBeFalse();

        // Partial PATCH with empty payload keeps existing values
        $this->patchJson("/api/v1/modules/cmo/payment-packets/{$packetBudiId}", [])
            ->assertOk()
            ->assertJsonPath('data.name', 'Budi Santoso Updated')
            ->assertJsonPath('data.nik', '3273010101900099')
            ->assertJsonPath('data.kelurahan_id', $kelurahan2->id);

        // Partial PATCH updating only name & wa_number preserves other fields
        $this->patchJson("/api/v1/modules/cmo/payment-packets/{$packetBudiId}", [
            'name' => '  Budi   Revisi  ',
            'wa_number' => '  ',
        ])->assertOk()
            ->assertJsonPath('data.name', 'Budi Revisi')
            ->assertJsonPath('data.wa_number', null)
            ->assertJsonPath('data.outlet_address', 'Jl. Sudirman Gerai No. 2')
            ->assertJsonPath('data.payment_type', 'Pelunasan')
            ->assertJsonPath('data.is_reorder', false)
            ->assertJsonPath('data.default_package_id', $packageA->id)
            ->assertJsonPath('data.kelurahan_id', $kelurahan2->id);

        // Partial PATCH updating is_reorder=true persists and survives subsequent PUT without is_reorder
        $this->patchJson("/api/v1/modules/cmo/payment-packets/{$packetBudiId}", [
            'is_reorder' => true,
        ])->assertOk()
            ->assertJsonPath('data.is_reorder', true);

        $this->getJson('/api/v1/modules/cmo/payment-packets?filter[is_reorder]=1')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $packetBudiId);

        // Parent Expedition / DefaultPackage referenced by active PaymentPacket cannot be deleted
        $this->deleteJson("/api/v1/modules/cmo/expeditions/{$expeditionA->id}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['expedition']);

        $this->deleteJson("/api/v1/modules/cpo/default-packages/{$packageA->id}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['default_package']);

        // Soft delete clears caches and hides record
        $this->getJson('/api/v1/modules/cmo')->assertOk();
        $this->getJson('/api/v1/modules/cmo/payment-packets')->assertOk();
        $this->getJson('/api/v1/modules/cmo/payment-packets', ['X-Active-Company-Id' => (string) $companyA->id])->assertOk();
        expect(Cache::has(PaymentPacketService::CACHE_KEY_LIST))->toBeTrue();
        expect(Cache::has(CompanyOwnerScope::listCacheKey(PaymentPacketService::CACHE_KEY_LIST, $companyA->id)))->toBeTrue();
        expect(Cache::has(CmoService::CACHE_KEY))->toBeTrue();

        $this->deleteJson("/api/v1/modules/cmo/payment-packets/{$packetBudiId}")
            ->assertOk()
            ->assertJsonStructure(['message']);

        expect(Cache::has(PaymentPacketService::CACHE_KEY_LIST))->toBeFalse();
        expect(Cache::has(CompanyOwnerScope::listCacheKey(PaymentPacketService::CACHE_KEY_LIST, $companyA->id)))->toBeFalse();
        expect(Cache::has(CmoService::CACHE_KEY))->toBeFalse();
        $this->assertSoftDeleted('payment_packets', ['id' => $packetBudiId]);
        $this->getJson("/api/v1/modules/cmo/payment-packets/{$packetBudiId}")->assertNotFound();
    });

    it('enforces validation bounds, enums, NIK, coordinates, Wilayah hierarchy, and cross-company tenant ownership', function () {
        $companyA = Company::factory()->create(['name' => 'PT. Packet Tenant A']);
        $companyB = Company::factory()->create(['name' => 'PT. Packet Tenant B']);

        $packageA = DefaultPackage::factory()->create(['company_owner_id' => $companyA->id]);
        $packageB = DefaultPackage::factory()->create(['company_owner_id' => $companyB->id]);
        $globalPackage = DefaultPackage::factory()->create(['company_owner_id' => null]);

        $expeditionA = Expedition::factory()->create(['company_owner_id' => $companyA->id]);
        $expeditionB = Expedition::factory()->create(['company_owner_id' => $companyB->id]);
        $globalExpedition = Expedition::factory()->create(['company_owner_id' => null]);

        $kel1 = Kelurahan::factory()->create();
        $kec1 = $kel1->kecamatan;
        $kab1 = $kec1->kabupatenKota;
        $prov1 = $kab1->provinsi;

        $kel2 = Kelurahan::factory()->create();
        $kec2 = $kel2->kecamatan;
        $kab2 = $kec2->kabupatenKota;
        $prov2 = $kab2->provinsi;

        $basePayload = [
            'company_owner_id' => $companyA->id,
            'default_package_id' => $packageA->id,
            'expedition_id' => $expeditionA->id,
            'payment_type' => PaymentType::Dp->value,
            'nik' => '3273010101900001',
            'name' => 'Pelanggan Uji',
            'jenis_kelamin' => 'Laki-laki',
            'phone_number' => '081234567890',
            'wa_number' => '081234567890',
            'send_address' => 'Jl. Kebon Sirih No. 1',
            'provinsi_id' => $prov1->id,
            'kabupaten_kota_id' => $kab1->id,
            'kecamatan_id' => $kec1->id,
            'kelurahan_id' => $kel1->id,
            'latitude_longitude' => '-6.208800, 106.845600',
        ];

        // Empty payload fails with 422 on all required fields
        $this->postJson('/api/v1/modules/cmo/payment-packets', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors([
                'company_owner_id',
                'default_package_id',
                'payment_type',
                'nik',
                'name',
                'jenis_kelamin',
                'phone_number',
                'send_address',
                'provinsi_id',
                'kabupaten_kota_id',
                'kecamatan_id',
                'kelurahan_id',
            ]);

        // Explicit null company_owner_id fails with 422
        $this->postJson('/api/v1/modules/cmo/payment-packets', [
            ...$basePayload,
            'company_owner_id' => null,
        ])->assertUnprocessable()->assertJsonValidationErrors(['company_owner_id']);

        // Invalid payment_type, is_reorder, nik, jenis_kelamin, latitude_longitude fail with 422
        $this->postJson('/api/v1/modules/cmo/payment-packets', [
            ...$basePayload,
            'payment_type' => 'Cicilan',
            'is_reorder' => 'not-a-boolean',
            'nik' => '12345',
            'jenis_kelamin' => 'Other',
            'latitude_longitude' => 'invalid-coords',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['payment_type', 'is_reorder', 'nik', 'jenis_kelamin', 'latitude_longitude']);

        $this->postJson('/api/v1/modules/cmo/payment-packets', [
            ...$basePayload,
            'nik' => '327301010190000A',
        ])->assertUnprocessable()->assertJsonValidationErrors(['nik']);

        // Cross-company default_package_id and expedition_id fail with 422
        $this->postJson('/api/v1/modules/cmo/payment-packets', [
            ...$basePayload,
            'default_package_id' => $packageB->id,
            'expedition_id' => $expeditionB->id,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['default_package_id', 'expedition_id']);

        // Global (company_owner_id IS NULL) default_package_id & expedition_id are allowed
        $globalRes = $this->postJson('/api/v1/modules/cmo/payment-packets', [
            ...$basePayload,
            'default_package_id' => $globalPackage->id,
            'expedition_id' => $globalExpedition->id,
        ])->assertCreated();

        $packetId = $globalRes->json('data.id');

        // Mismatched Wilayah hierarchy on POST fails with 422
        $this->postJson('/api/v1/modules/cmo/payment-packets', [
            ...$basePayload,
            'provinsi_id' => $prov2->id,
            'kabupaten_kota_id' => $kab1->id,
            'kecamatan_id' => $kec1->id,
            'kelurahan_id' => $kel1->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['kabupaten_kota_id']);

        $this->postJson('/api/v1/modules/cmo/payment-packets', [
            ...$basePayload,
            'provinsi_id' => $prov1->id,
            'kabupaten_kota_id' => $kab1->id,
            'kecamatan_id' => $kec2->id,
            'kelurahan_id' => $kel2->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['kecamatan_id']);

        $this->postJson('/api/v1/modules/cmo/payment-packets', [
            ...$basePayload,
            'provinsi_id' => $prov1->id,
            'kabupaten_kota_id' => $kab1->id,
            'kecamatan_id' => $kec1->id,
            'kelurahan_id' => $kel2->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['kelurahan_id']);

        // Partial PATCH breaking Wilayah hierarchy or company_owner_id ownership fails with 422
        $this->patchJson("/api/v1/modules/cmo/payment-packets/{$packetId}", [
            'kelurahan_id' => $kel2->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['kelurahan_id']);

        // Moving to companyB while still pointing to companyA's packageA fails with 422
        $packetA = $this->postJson('/api/v1/modules/cmo/payment-packets', $basePayload)->assertCreated()->json('data.id');
        $this->patchJson("/api/v1/modules/cmo/payment-packets/{$packetA}", [
            'company_owner_id' => $companyB->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['default_package_id', 'expedition_id']);

        // Soft-deleted parent FK fails with 422
        $deletedPackage = DefaultPackage::factory()->create(['company_owner_id' => $companyA->id]);
        $deletedPackage->delete();
        $this->postJson('/api/v1/modules/cmo/payment-packets', [
            ...$basePayload,
            'default_package_id' => $deletedPackage->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['default_package_id']);
    });

    it('renders PaymentPacketResource conditional relations cleanly and serves OpenAPI docs', function () {
        $packet = PaymentPacket::factory()->create([
            'payment_type' => PaymentType::Dp,
            'name' => 'Resource Test Customer',
        ]);

        $unloaded = (new PaymentPacketResource($packet))->resolve(Request::create('/'));
        expect($unloaded)
            ->toHaveKeys([
                'id',
                'company_owner_id',
                'default_package_id',
                'expedition_id',
                'payment_type',
                'is_reorder',
                'nik',
                'name',
                'jenis_kelamin',
                'phone_number',
                'wa_number',
                'send_address',
                'provinsi_id',
                'kabupaten_kota_id',
                'kecamatan_id',
                'kelurahan_id',
                'latitude_longitude',
                'created_at',
                'updated_at',
                'deleted_at',
            ])
            ->not->toHaveKey('company_owner')
            ->not->toHaveKey('default_package')
            ->not->toHaveKey('expedition')
            ->not->toHaveKey('provinsi')
            ->not->toHaveKey('kabupaten_kota')
            ->not->toHaveKey('kecamatan')
            ->not->toHaveKey('kelurahan')
            ->not->toHaveKey('items')
            ->not->toHaveKey('invoices')
            ->not->toHaveKey('contract');

        expect($unloaded['payment_type'])->toBe('DP');
        expect($unloaded['is_reorder'])->toBeFalse();

        $packet->load(['companyOwner', 'defaultPackage', 'expedition', 'provinsi', 'kabupatenKota', 'kecamatan', 'kelurahan']);
        $loaded = (new PaymentPacketResource($packet))->resolve(Request::create('/'));
        expect($loaded['company_owner'])->not->toBeNull();
        expect($loaded['default_package'])->not->toBeNull();
        expect($loaded['expedition'])->not->toBeNull();
        expect($loaded['provinsi'])->not->toBeNull();
        expect($loaded['kabupaten_kota'])->not->toBeNull();
        expect($loaded['kecamatan'])->not->toBeNull();
        expect($loaded['kelurahan'])->not->toBeNull();

        $this->getJson('/docs/api.json')
            ->assertOk()
            ->assertJsonPath('openapi', fn ($v) => is_string($v) && $v !== '');
    });

    it('supports wizard flow: email persistence, brand_name filter, sync-items (is_addition false/true), generate-invoice, and wilayah lookup endpoints', function () {
        $company = Company::factory()->create(['name' => 'PT. Wizard CMO']);
        $vendor = \App\Models\PacketVendor::factory()->create(['company_owner_id' => $company->id, 'name' => 'Vendor Wizard']);
        $packetMaster = \App\Models\Packet::factory()->create(['company_owner_id' => $company->id, 'name' => 'Paket Hemat']);
        $defaultPackage = DefaultPackage::factory()->create([
            'company_owner_id' => $company->id,
            'company_id' => null,
            'packet_vendor_id' => $vendor->id,
            'packet_id' => $packetMaster->id,
            'brand_name' => 'Brand Wizard',
            'price' => 5000000.00,
        ]);
        $expedition = Expedition::factory()->create([
            'company_owner_id' => $company->id,
            'name' => 'JNE Wizard',
            'delivery_fee' => 25000.00,
        ]);

        $itemDefault = \App\Models\Item::factory()->create([
            'company_owner_id' => $company->id,
            'company_id' => $company->id,
            'name' => 'Tepung Default',
        ]);
        $itemExtra = \App\Models\Item::factory()->create([
            'company_owner_id' => $company->id,
            'company_id' => $company->id,
            'name' => 'Saus Tambahan',
        ]);

        $kelurahan = Kelurahan::factory()->create();
        $kecamatan = $kelurahan->kecamatan;
        $kabupaten = $kecamatan->kabupatenKota;
        $provinsi = $kabupaten->provinsi;

        // Wilayah endpoints
        $this->getJson('/api/v1/wilayah/provinsi')
            ->assertOk()
            ->assertJsonPath('data.0.id', $provinsi->id);

        $this->getJson("/api/v1/wilayah/kabupaten-kotas?provinsi_id={$provinsi->id}")
            ->assertOk()
            ->assertJsonPath('data.0.id', $kabupaten->id);

        $this->getJson("/api/v1/wilayah/kecamatans?kabupaten_kota_id={$kabupaten->id}")
            ->assertOk()
            ->assertJsonPath('data.0.id', $kecamatan->id);

        $this->getJson("/api/v1/wilayah/kelurahans?kecamatan_id={$kecamatan->id}")
            ->assertOk()
            ->assertJsonPath('data.0.id', $kelurahan->id);

        // Screen 1: create PaymentPacket with email and expedition_id=null
        $createRes = $this->postJson('/api/v1/modules/cmo/payment-packets', [
            'default_package_id' => $defaultPackage->id,
            'payment_type' => PaymentType::Dp->value,
            'nik' => '3273010101901111',
            'name' => 'Pelanggan Wizard',
            'jenis_kelamin' => 'Laki-laki',
            'email' => '  WIZARD@Example.COM ',
            'phone_number' => '081234567890',
            'wa_number' => '081234567890',
            'send_address' => 'Jl. Wizard No. 1',
            'provinsi_id' => $provinsi->id,
            'kabupaten_kota_id' => $kabupaten->id,
            'kecamatan_id' => $kecamatan->id,
            'kelurahan_id' => $kelurahan->id,
            'latitude_longitude' => '-6.917464, 107.619123',
        ], [
            'X-Active-Company-Id' => (string) $company->id,
        ])->assertCreated()
            ->assertJsonPath('data.email', 'wizard@example.com')
            ->assertJsonPath('data.expedition_id', null);

        $packetId = (int) $createRes->json('data.id');

        // Filter by brand_name
        $this->getJson('/api/v1/modules/cmo/payment-packets?filter[brand_name]='.urlencode('Brand Wizard'))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $packetId);

        // Screen 2: update expedition_id
        $this->patchJson("/api/v1/modules/cmo/payment-packets/{$packetId}", [
            'expedition_id' => $expedition->id,
        ])->assertOk()
            ->assertJsonPath('data.expedition_id', $expedition->id);

        // Screen 3: sync-items with is_addition=false and is_addition=true (even same item_id allowed across false & true)
        $syncRes = $this->postJson("/api/v1/modules/cmo/payment-packets/{$packetId}/sync-items", [
            'items' => [
                [
                    'item_id' => $itemDefault->id,
                    'is_addition' => false,
                    'quantity' => 2,
                    'price' => 50000,
                ],
                [
                    'item_id' => $itemDefault->id,
                    'is_addition' => true,
                    'quantity' => 1,
                    'price' => 50000,
                ],
                [
                    'item_id' => $itemExtra->id,
                    'is_addition' => true,
                    'quantity' => 3,
                    'price' => 15000,
                ],
            ],
        ])->assertOk();

        expect($syncRes->json('data.items'))->toHaveCount(3);

        // Screen 4: generate-invoice sums additional items (50000 + 45000 = 95000) + package (5000000) + delivery (25000) = 5120000
        $invoiceRes = $this->postJson("/api/v1/modules/cmo/payment-packets/{$packetId}/generate-invoice", [
            'bank' => 'BCA',
            'va_number' => '880011223344',
        ])->assertCreated()
            ->assertJsonPath('data.default_package_name', 'Paket Hemat')
            ->assertJsonPath('data.payment_status', 'pending');

        expect((float) $invoiceRes->json('data.default_package_price'))->toBe(5000000.0);
        expect((float) $invoiceRes->json('data.additional_items_total'))->toBe(95000.0);
        expect((float) $invoiceRes->json('data.expedition_delivery_fee'))->toBe(25000.0);
        expect((float) $invoiceRes->json('data.gross_amount'))->toBe(5120000.0);

        $invoiceId = $invoiceRes->json('data.id');

        // Re-syncing items and re-generating invoice updates existing pending invoice without creating duplicate
        $this->postJson("/api/v1/modules/cmo/payment-packets/{$packetId}/sync-items", [
            'items' => [
                [
                    'item_id' => $itemDefault->id,
                    'is_addition' => false,
                    'quantity' => 2,
                    'price' => 50000,
                ],
                [
                    'item_id' => $itemExtra->id,
                    'is_addition' => true,
                    'quantity' => 2,
                    'price' => 15000,
                ],
            ],
        ])->assertOk();

        $reInvoiceRes = $this->postJson("/api/v1/modules/cmo/payment-packets/{$packetId}/generate-invoice", [])
            ->assertOk()
            ->assertJsonPath('data.id', $invoiceId);

        expect((float) $reInvoiceRes->json('data.additional_items_total'))->toBe(30000.0);
        expect((float) $reInvoiceRes->json('data.gross_amount'))->toBe(5055000.0);
    });

    it('reuses existing paid PaymentPacketInvoice on generate-invoice without generating a new invoice', function () {
        $company = Company::factory()->create();
        $package = DefaultPackage::factory()->create([
            'company_owner_id' => $company->id,
            'price' => 500000.00,
        ]);
        $expedition = Expedition::factory()->create([
            'company_owner_id' => $company->id,
            'delivery_fee' => 25000.00,
        ]);
        $packet = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'default_package_id' => $package->id,
            'expedition_id' => $expedition->id,
        ]);

        $paidAt = now()->subHour()->startOfSecond();
        $paidInvoice = PaymentPacketInvoice::factory()->create([
            'order_id' => 'INV-PAID-EXISTING-001',
            'company_owner_id' => $company->id,
            'payment_packet_id' => $packet->id,
            'default_package_id' => $package->id,
            'default_package_price' => 500000.00,
            'additional_items_total' => 0.00,
            'expedition_delivery_fee' => 25000.00,
            'gross_amount' => 525000.00,
            'payment_status' => PaymentInvoiceStatus::Paid,
            'bank' => 'BCA',
            'va_number' => '29150000999888777',
            'paid_at' => $paidAt,
        ]);

        $contract = PaymentPacketContract::factory()->create([
            'payment_packet_id' => $packet->id,
        ]);

        $res = $this->postJson("/api/v1/modules/cmo/payment-packets/{$packet->id}/generate-invoice", [
            'bank' => 'mandiri',
            'va_number' => '70012 - 111222333444',
        ])->assertOk()
            ->assertJsonPath('data.id', $paidInvoice->id)
            ->assertJsonPath('data.order_id', 'INV-PAID-EXISTING-001')
            ->assertJsonPath('data.payment_status', PaymentInvoiceStatus::Paid->value)
            ->assertJsonPath('data.bank', 'BCA')
            ->assertJsonPath('data.va_number', '29150000999888777')
            ->assertJsonPath('data.contract.id', $contract->id);

        expect((float) $res->json('data.gross_amount'))->toBe(525000.0);
        expect(
            PaymentPacketInvoice::query()
                ->where('payment_packet_id', $packet->id)
                ->whereNull('deleted_at')
                ->count()
        )->toBe(1);

        // Once the paid invoice is soft-deleted, generating a new invoice is allowed again
        $paidInvoice->delete();

        $newRes = $this->postJson("/api/v1/modules/cmo/payment-packets/{$packet->id}/generate-invoice", [
            'bank' => 'mandiri',
            'va_number' => '70012 - 111222333444',
        ])->assertCreated()
            ->assertJsonPath('data.payment_status', PaymentInvoiceStatus::Pending->value)
            ->assertJsonPath('data.bank', 'mandiri');

        expect($newRes->json('data.id'))->not->toBe($paidInvoice->id);
    });

    it('bills reorder invoices with zero package price, item-weight-based expedition fee, and skips contract creation when paid', function () {
        $company = Company::factory()->create();
        $prov = Provinsi::factory()->create(['code' => '32', 'name' => 'Jawa Barat']);
        $kab = KabupatenKota::factory()->create(['provinsi_id' => $prov->id, 'code' => '32.73', 'name' => 'Kota Bandung']);
        $kec = Kecamatan::factory()->create(['kabupaten_kota_id' => $kab->id]);
        $kel = Kelurahan::factory()->create(['kecamatan_id' => $kec->id]);

        // DefaultPackage has high price (5,000,000) and light weight (1 kg) to prove reorder ignores both
        $package = DefaultPackage::factory()->create([
            'company_owner_id' => $company->id,
            'price' => 5000000.00,
            'weight' => 1.00,
        ]);

        $expedition = Expedition::factory()->create([
            'company_owner_id' => $company->id,
            'delivery_fee' => 10000.00,
        ]);

        ExpeditionDeliveryFee::factory()->create([
            'expedition_id' => $expedition->id,
            'provinsi_id' => $prov->id,
            'kabupaten_kota_id' => $kab->id,
            'min_weight' => 0,
            'max_weight' => 5,
            'delivery_fee' => 20000.00,
        ]);
        ExpeditionDeliveryFee::factory()->create([
            'expedition_id' => $expedition->id,
            'provinsi_id' => $prov->id,
            'kabupaten_kota_id' => $kab->id,
            'min_weight' => 5,
            'max_weight' => 20,
            'delivery_fee' => 45000.00,
        ]);

        $itemA = Item::factory()->create([
            'company_owner_id' => $company->id,
            'company_id' => $company->id,
            'weight' => 2.50,
        ]);
        $itemB = Item::factory()->create([
            'company_owner_id' => $company->id,
            'company_id' => $company->id,
            'weight' => 3.00,
        ]);

        $nonBahanItem = Item::factory()->create([
            'company_owner_id' => $company->id,
            'company_id' => $company->id,
            'type' => ItemType::Sarpras,
        ]);

        // Reorder packet: 2 * 2.5 + 2 * 3.0 = 11.0 kg -> matches 5-20 kg bracket (45,000)
        $reorderPacket = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'default_package_id' => $package->id,
            'expedition_id' => $expedition->id,
            'payment_type' => PaymentType::LangsungLunas->value,
            'is_reorder' => true,
            'provinsi_id' => $prov->id,
            'kabupaten_kota_id' => $kab->id,
            'kecamatan_id' => $kec->id,
            'kelurahan_id' => $kel->id,
        ]);

        // Non-Bahan items must be rejected on reorder sync-items
        $this->postJson("/api/v1/modules/cmo/payment-packets/{$reorderPacket->id}/sync-items", [
            'items' => [
                [
                    'item_id' => $nonBahanItem->id,
                    'is_addition' => true,
                    'quantity' => 1,
                    'price' => 100000.00,
                ],
            ],
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['items.0.item_id']);

        $this->postJson("/api/v1/modules/cmo/payment-packets/{$reorderPacket->id}/sync-items", [
            'items' => [
                [
                    'item_id' => $itemA->id,
                    'is_addition' => true,
                    'quantity' => 2,
                    'price' => 50000.00,
                ],
                [
                    'item_id' => $itemB->id,
                    'is_addition' => true,
                    'quantity' => 2,
                    'price' => 75000.00,
                ],
            ],
        ])->assertOk();

        // show() resolves delivery fee from total items weight (11 kg -> 45,000)
        $showRes = $this->getJson("/api/v1/modules/cmo/payment-packets/{$reorderPacket->id}")
            ->assertOk();
        expect((float) $showRes->json('data.resolved_delivery_fee'))->toBe(45000.0);

        // generate-invoice bills default_package_price = 0, items = 250,000, delivery = 45,000 -> gross = 295,000
        $invoiceRes = $this->postJson("/api/v1/modules/cmo/payment-packets/{$reorderPacket->id}/generate-invoice", [
            'use_midtrans' => false,
        ])->assertCreated();

        expect((float) $invoiceRes->json('data.default_package_price'))->toBe(0.0);
        expect((float) $invoiceRes->json('data.additional_items_total'))->toBe(250000.0);
        expect((float) $invoiceRes->json('data.expedition_delivery_fee'))->toBe(45000.0);
        expect((float) $invoiceRes->json('data.gross_amount'))->toBe(295000.0);

        // Marking reorder invoice paid skips contract creation
        $invoiceId = (int) $invoiceRes->json('data.id');
        $paidRes = $this->patchJson("/api/v1/modules/cmo/payment-packet-invoices/{$invoiceId}", [
            'payment_status' => PaymentInvoiceStatus::Paid->value,
        ])->assertOk();

        expect($paidRes->json('data.contract'))->toBeNull();
        expect(PaymentPacketContract::query()->where('payment_packet_id', $reorderPacket->id)->exists())->toBeFalse();
    });
});
