<?php

use App\Enums\MenuPermission;
use App\Models\KabupatenKota;
use App\Models\Kecamatan;
use App\Models\Kelurahan;
use App\Models\Provinsi;
use App\Models\User;
use App\Modules\CHO\Services\ProvinsiService;
use Database\Seeders\PermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Laravel\Sanctum\Sanctum;

uses(RefreshDatabase::class);

describe('CHO Manajemen Wilayah CRUD API', function () {
    beforeEach(function () {
        Cache::flush();
        PermissionSeeder::seedDefaults();
    });

    it('enforces menu.cho.manajemen_wilayah permission across all 4 wilayah CRUD endpoints', function () {
        $provinsi = Provinsi::factory()->create(['name' => 'Jawa Barat']);

        actingAsErpUserWithRole('staff', [MenuPermission::CHO_VIEW_KARYAWAN->value]);
        $this->getJson('/api/v1/modules/cho/wilayah/provinsi')->assertForbidden();
        $this->postJson('/api/v1/modules/cho/wilayah/provinsi', ['name' => 'Baru'])->assertForbidden();
        $this->getJson('/api/v1/modules/cho/wilayah/kabupaten-kotas')->assertForbidden();
        $this->getJson('/api/v1/modules/cho/wilayah/kecamatans')->assertForbidden();
        $this->getJson('/api/v1/modules/cho/wilayah/kelurahans')->assertForbidden();

        // Seeded 'cho' role receives menu.cho.manajemen_wilayah automatically
        $choUser = User::factory()->create();
        $choUser->assignRole('cho');
        Sanctum::actingAs($choUser);

        $this->getJson('/api/v1/modules/cho/wilayah/provinsi')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $provinsi->id);
    });

    it('supports full CRUD with nullable code/type and only name and sum_population inputs across all 4 levels', function () {
        actingAsErpUser();
        expect(MenuPermission::CHO_MANAJEMEN_WILAYAH->value)->toBe('menu.cho.manajemen_wilayah');

        // Warm public provinsi cache first to verify CHO write invalidates it
        $this->getJson('/api/v1/wilayah/provinsi')->assertOk()->assertJsonCount(0, 'data');
        expect(Cache::has(ProvinsiService::CACHE_KEY_LIST))->toBeTrue();

        // 1. Provinsi CRUD (code stays null, shorthand auto-generated when omitted)
        $provCreate = $this->postJson('/api/v1/modules/cho/wilayah/provinsi', [
            'name' => '  Jawa   Barat  ',
            'island_group' => 'jawa',
            'sum_population' => 49565200,
        ])->assertCreated()
            ->assertJsonPath('data.name', 'Jawa Barat')
            ->assertJsonPath('data.shorthand', 'JaBar')
            ->assertJsonPath('data.island_group', 'jawa')
            ->assertJsonPath('data.island_group_label', 'Jawa')
            ->assertJsonPath('data.code', null)
            ->assertJsonPath('data.sum_population', 49565200);

        $provId = (int) $provCreate->json('data.id');
        expect(Cache::has(ProvinsiService::CACHE_KEY_LIST))->toBeFalse();
        $this->getJson('/api/v1/wilayah/provinsi')->assertOk()->assertJsonCount(1, 'data');

        // Filter by island_group and check CHO enums include island_group
        $this->getJson('/api/v1/modules/cho/wilayah/provinsi?filter[island_group]=jawa')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $provId);

        $this->getJson('/api/v1/modules/cho/enums')
            ->assertOk()
            ->assertJsonCount(8, 'data.island_group');

        // Search by shorthand works
        $this->getJson('/api/v1/modules/cho/wilayah/provinsi?filter[search]=JaBar')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $provId);

        // Partial PATCH updates only sum_population while keeping name, shorthand, and island_group
        $this->patchJson("/api/v1/modules/cho/wilayah/provinsi/{$provId}", [
            'sum_population' => 50000000,
        ])->assertOk()
            ->assertJsonPath('data.name', 'Jawa Barat')
            ->assertJsonPath('data.shorthand', 'JaBar')
            ->assertJsonPath('data.island_group', 'jawa')
            ->assertJsonPath('data.sum_population', 50000000);

        // PUT updates name, custom shorthand, and allows clearing island_group and sum_population to null
        $this->putJson("/api/v1/modules/cho/wilayah/provinsi/{$provId}", [
            'name' => 'Jawa Barat Updated',
            'shorthand' => '  JBR  ',
            'island_group' => '',
            'sum_population' => '',
        ])->assertOk()
            ->assertJsonPath('data.name', 'Jawa Barat Updated')
            ->assertJsonPath('data.shorthand', 'JBR')
            ->assertJsonPath('data.island_group', null)
            ->assertJsonPath('data.island_group_label', null)
            ->assertJsonPath('data.sum_population', null);

        // 2. Kabupaten/Kota CRUD (code & type stay null, shorthand auto-generated)
        $kabCreate = $this->postJson('/api/v1/modules/cho/wilayah/kabupaten-kotas', [
            'provinsi_id' => $provId,
            'name' => 'Kota Bandung',
            'sum_population' => 2591763,
        ])->assertCreated()
            ->assertJsonPath('data.provinsi_id', $provId)
            ->assertJsonPath('data.name', 'Kota Bandung')
            ->assertJsonPath('data.shorthand', 'Kota Bandung')
            ->assertJsonPath('data.code', null)
            ->assertJsonPath('data.type', null)
            ->assertJsonPath('data.sum_population', 2591763);

        $kabId = (int) $kabCreate->json('data.id');

        $this->getJson("/api/v1/modules/cho/wilayah/kabupaten-kotas?filter[provinsi_id]={$provId}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.provinsi.name', 'Jawa Barat Updated');

        $this->patchJson("/api/v1/modules/cho/wilayah/kabupaten-kotas/{$kabId}", [
            'name' => 'Kota Bandung Raya',
            'shorthand' => 'KBR',
        ])->assertOk()
            ->assertJsonPath('data.name', 'Kota Bandung Raya')
            ->assertJsonPath('data.shorthand', 'KBR')
            ->assertJsonPath('data.sum_population', 2591763);

        // 3. Kecamatan CRUD (code stays null, custom shorthand on create)
        $kecCreate = $this->postJson('/api/v1/modules/cho/wilayah/kecamatans', [
            'kabupaten_kota_id' => $kabId,
            'name' => 'Coblong',
            'shorthand' => 'CBL',
            'sum_population' => 112000,
        ])->assertCreated()
            ->assertJsonPath('data.kabupaten_kota_id', $kabId)
            ->assertJsonPath('data.name', 'Coblong')
            ->assertJsonPath('data.shorthand', 'CBL')
            ->assertJsonPath('data.code', null)
            ->assertJsonPath('data.sum_population', 112000);

        $kecId = (int) $kecCreate->json('data.id');

        $this->getJson("/api/v1/modules/cho/wilayah/kecamatans?filter[kabupaten_kota_id]={$kabId}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.kabupaten_kota.name', 'Kota Bandung Raya');

        $this->patchJson("/api/v1/modules/cho/wilayah/kecamatans/{$kecId}", [
            'sum_population' => 115000,
        ])->assertOk()
            ->assertJsonPath('data.name', 'Coblong')
            ->assertJsonPath('data.sum_population', 115000);

        // 4. Kelurahan CRUD (code stays null)
        $kelCreate = $this->postJson('/api/v1/modules/cho/wilayah/kelurahans', [
            'kecamatan_id' => $kecId,
            'name' => 'Dago',
            'sum_population' => 31500,
        ])->assertCreated()
            ->assertJsonPath('data.kecamatan_id', $kecId)
            ->assertJsonPath('data.name', 'Dago')
            ->assertJsonPath('data.code', null)
            ->assertJsonPath('data.sum_population', 31500);

        $kelId = (int) $kelCreate->json('data.id');

        $this->getJson("/api/v1/modules/cho/wilayah/kelurahans?filter[kecamatan_id]={$kecId}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.kecamatan.name', 'Coblong');

        $this->patchJson("/api/v1/modules/cho/wilayah/kelurahans/{$kelId}", [
            'name' => 'Kelurahan Dago',
            'sum_population' => null,
        ])->assertOk()
            ->assertJsonPath('data.name', 'Kelurahan Dago')
            ->assertJsonPath('data.sum_population', null);

        // Soft-delete bottom-up succeeds cleanly
        $this->deleteJson("/api/v1/modules/cho/wilayah/kelurahans/{$kelId}")->assertOk();
        $this->assertSoftDeleted('kelurahans', ['id' => $kelId]);

        $this->deleteJson("/api/v1/modules/cho/wilayah/kecamatans/{$kecId}")->assertOk();
        $this->assertSoftDeleted('kecamatans', ['id' => $kecId]);

        $this->deleteJson("/api/v1/modules/cho/wilayah/kabupaten-kotas/{$kabId}")->assertOk();
        $this->assertSoftDeleted('kabupaten_kotas', ['id' => $kabId]);

        $this->deleteJson("/api/v1/modules/cho/wilayah/provinsi/{$provId}")->assertOk();
        $this->assertSoftDeleted('provinsi', ['id' => $provId]);
    });

    it('enforces uniqueness, parent integrity, delete guards, search escaping, and Idempotency-Key', function () {
        actingAsErpUser();

        $provA = Provinsi::factory()->create(['name' => '100% Jawa Timur', 'code' => null]);
        $provB = Provinsi::factory()->create(['name' => 'Bali', 'code' => null]);

        // Multiple active records with null code are allowed
        expect($provA->code)->toBeNull()
            ->and($provB->code)->toBeNull();

        // Duplicate provinsi (case & whitespace variant) rejected with 422
        $this->postJson('/api/v1/modules/cho/wilayah/provinsi', [
            'name' => '  100%   JAWA TIMUR ',
        ])->assertUnprocessable()->assertJsonValidationErrors(['name']);

        // Negative sum_population and invalid island_group rejected with 422
        $this->postJson('/api/v1/modules/cho/wilayah/provinsi', [
            'name' => 'Kalimantan Barat',
            'sum_population' => -5,
        ])->assertUnprocessable()->assertJsonValidationErrors(['sum_population']);

        $this->postJson('/api/v1/modules/cho/wilayah/provinsi', [
            'name' => 'Kalimantan Barat',
            'island_group' => 'atlantis',
        ])->assertUnprocessable()->assertJsonValidationErrors(['island_group']);

        // LIKE escaping on search
        $this->getJson('/api/v1/modules/cho/wilayah/provinsi?filter[search]='.urlencode('100%'))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $provA->id);

        // Kabupaten/Kota uniqueness scoped by provinsi_id
        $kabA = KabupatenKota::factory()->create(['provinsi_id' => $provA->id, 'name' => 'Malang', 'code' => null, 'type' => null]);
        $kabB = KabupatenKota::factory()->create(['provinsi_id' => $provB->id, 'name' => 'Badung', 'code' => null, 'type' => null]);

        $this->postJson('/api/v1/modules/cho/wilayah/kabupaten-kotas', [
            'provinsi_id' => $provA->id,
            'name' => '  malang ',
        ])->assertUnprocessable()->assertJsonValidationErrors(['name']);

        // Same name allowed under a different provinsi
        $this->postJson('/api/v1/modules/cho/wilayah/kabupaten-kotas', [
            'provinsi_id' => $provB->id,
            'name' => 'Malang Cabang',
        ])->assertCreated();

        $kabDistinct = KabupatenKota::factory()->create(['provinsi_id' => $provA->id, 'name' => 'Sidoarjo', 'code' => null, 'type' => null]);
        Kecamatan::factory()->create(['kabupaten_kota_id' => $kabDistinct->id, 'name' => 'Waru', 'code' => null]);

        // Child creation & parent lock
        $kecA = Kecamatan::factory()->create(['kabupaten_kota_id' => $kabA->id, 'name' => 'Klojen', 'code' => null]);
        $kelA = Kelurahan::factory()->create(['kecamatan_id' => $kecA->id, 'name' => 'Kauman', 'code' => null]);

        // Cannot delete or reassign parent while active children exist
        $this->deleteJson("/api/v1/modules/cho/wilayah/provinsi/{$provA->id}")->assertUnprocessable();
        $this->deleteJson("/api/v1/modules/cho/wilayah/kabupaten-kotas/{$kabA->id}")->assertUnprocessable();
        $this->deleteJson("/api/v1/modules/cho/wilayah/kecamatans/{$kecA->id}")->assertUnprocessable();

        $this->patchJson("/api/v1/modules/cho/wilayah/kabupaten-kotas/{$kabDistinct->id}", [
            'provinsi_id' => $provB->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['provinsi_id']);

        $this->patchJson("/api/v1/modules/cho/wilayah/kecamatans/{$kecA->id}", [
            'kabupaten_kota_id' => $kabB->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['kabupaten_kota_id']);

        // Idempotency-Key deduplicates POST & rejects mismatched payload
        $idemHeaders = ['Idempotency-Key' => 'idem-cho-wilayah-001'];
        $first = $this->postJson('/api/v1/modules/cho/wilayah/kelurahans', [
            'kecamatan_id' => $kecA->id,
            'name' => 'Bareng',
            'sum_population' => 15000,
        ], $idemHeaders)->assertCreated();

        $replay = $this->postJson('/api/v1/modules/cho/wilayah/kelurahans', [
            'kecamatan_id' => $kecA->id,
            'name' => 'Bareng',
            'sum_population' => 15000,
        ], $idemHeaders)->assertCreated();

        expect($replay->headers->get('X-Idempotency-Replayed'))->toBe('true')
            ->and($replay->json('data.id'))->toBe($first->json('data.id'));

        $this->postJson('/api/v1/modules/cho/wilayah/kelurahans', [
            'kecamatan_id' => $kecA->id,
            'name' => 'Bareng Lain',
            'sum_population' => 15000,
        ], $idemHeaders)->assertUnprocessable()->assertJsonValidationErrors(['idempotency_key']);

        // Soft-delete allows re-creation with the same name
        $this->deleteJson("/api/v1/modules/cho/wilayah/kelurahans/{$kelA->id}")->assertOk();
        $this->postJson('/api/v1/modules/cho/wilayah/kelurahans', [
            'kecamatan_id' => $kecA->id,
            'name' => 'Kauman',
            'sum_population' => 12345,
        ])->assertCreated();
    });
});
