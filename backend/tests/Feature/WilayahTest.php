<?php

use App\Enums\KabupatenKotaType;
use App\Models\KabupatenKota;
use App\Models\Kecamatan;
use App\Models\Kelurahan;
use App\Models\Provinsi;
use Database\Seeders\WilayahSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;

uses(RefreshDatabase::class);

describe('Indonesian Administrative Regions (Wilayah)', function () {
    it('creates hierarchy via factories and resolves Eloquent relationships', function () {
        $kelurahan = Kelurahan::factory()->create();
        $kecamatan = $kelurahan->kecamatan;
        $kabupaten = $kecamatan->kabupatenKota;
        $provinsi = $kabupaten->provinsi;

        expect($provinsi)->toBeInstanceOf(Provinsi::class)
            ->and($provinsi->sum_population)->toBeInt()
            ->and($kabupaten)->toBeInstanceOf(KabupatenKota::class)
            ->and($kabupaten->type)->toBeInstanceOf(KabupatenKotaType::class)
            ->and($kabupaten->sum_population)->toBeInt()
            ->and($kecamatan)->toBeInstanceOf(Kecamatan::class)
            ->and($kecamatan->sum_population)->toBeNull()
            ->and($kelurahan->sum_population)->toBeNull()
            ->and($provinsi->kabupatenKotas->pluck('id')->all())->toContain($kabupaten->id)
            ->and($kabupaten->kecamatans->pluck('id')->all())->toContain($kecamatan->id)
            ->and($kecamatan->kelurahans->pluck('id')->all())->toContain($kelurahan->id);
    });

    it('enforces active_flag uniqueness on code, hides active_flag, and supports re-creation after soft delete', function () {
        $provinsi = Provinsi::factory()->create([
            'code' => '99',
            'name' => 'Provinsi Uji Coba',
        ]);

        expect(array_key_exists('active_flag', $provinsi->toArray()))->toBeFalse();

        expect(fn () => Provinsi::factory()->create([
            'code' => '99',
            'name' => 'Provinsi Duplikat',
        ]))->toThrow(QueryException::class);

        $provinsi->delete();
        expect(Provinsi::withTrashed()->find($provinsi->id)?->deleted_at)->not->toBeNull();

        $recreated = Provinsi::factory()->create([
            'code' => '99',
            'name' => 'Provinsi Pengganti',
        ]);

        expect($recreated->id)->not->toBe($provinsi->id)
            ->and($recreated->code)->toBe('99');
    });

    it('restricts hard deletion when active child records exist', function () {
        $kecamatan = Kecamatan::factory()->create();
        Kelurahan::factory()->create(['kecamatan_id' => $kecamatan->id]);

        expect(fn () => $kecamatan->forceDelete())->toThrow(QueryException::class);
    });

    it('seeds all 38 provinces, 514 regencies/cities, 7285 districts, and 83762 villages idempotently', function () {
        Artisan::call('db:seed', ['--class' => WilayahSeeder::class]);

        expect(Provinsi::query()->count())->toBe(38)
            ->and(Provinsi::query()->whereNotNull('sum_population')->count())->toBe(38)
            ->and(KabupatenKota::query()->count())->toBe(514)
            ->and(KabupatenKota::query()->whereNotNull('sum_population')->count())->toBe(514)
            ->and(KabupatenKota::query()->where('type', KabupatenKotaType::Kabupaten)->count())->toBe(416)
            ->and(KabupatenKota::query()->where('type', KabupatenKotaType::Kota)->count())->toBe(98)
            ->and(Kecamatan::query()->count())->toBe(7285)
            ->and(Kecamatan::query()->whereNotNull('sum_population')->count())->toBe(7283)
            ->and(Kecamatan::query()->whereNull('sum_population')->count())->toBe(2)
            ->and(Kelurahan::query()->count())->toBe(83762)
            ->and(Kelurahan::query()->whereNotNull('sum_population')->count())->toBe(83232)
            ->and(Kelurahan::query()->whereNull('sum_population')->count())->toBe(530);

        $bandung = KabupatenKota::query()
            ->with('provinsi')
            ->where('code', '32.73')
            ->firstOrFail();

        expect($bandung->name)->toBe('Kota Bandung')
            ->and($bandung->type)->toBe(KabupatenKotaType::Kota)
            ->and($bandung->sum_population)->toBe(2591763)
            ->and($bandung->provinsi->code)->toBe('32')
            ->and($bandung->provinsi->name)->toBe('Jawa Barat')
            ->and($bandung->provinsi->sum_population)->toBeGreaterThan(0);

        $kelurahan = Kelurahan::query()
            ->with('kecamatan.kabupatenKota.provinsi')
            ->where('code', '11.01.01.2001')
            ->firstOrFail();

        expect($kelurahan->name)->toBe('Keude Bakongan')
            ->and($kelurahan->sum_population)->toBeGreaterThan(0)
            ->and($kelurahan->kecamatan->name)->toBe('Bakongan')
            ->and($kelurahan->kecamatan->sum_population)->toBe(5575)
            ->and($kelurahan->kecamatan->kabupatenKota->name)->toBe('Kabupaten Aceh Selatan')
            ->and($kelurahan->kecamatan->kabupatenKota->provinsi->name)->toBe('Aceh')
            ->and($kelurahan->kecamatan->kabupatenKota->provinsi->sum_population)->toBe(5623479);

        expect(Kecamatan::query()->where('code', '21.02.13')->value('sum_population'))->toBe(4155);
        expect(Kecamatan::query()->where('code', '92.02.31')->value('sum_population'))->toBe(3137);
        expect(Kelurahan::query()->where('code', '11.02.03.2002')->value('sum_population'))->toBe(147);

        // Re-running seeder must be idempotent
        Artisan::call('db:seed', ['--class' => WilayahSeeder::class]);

        expect(Provinsi::query()->count())->toBe(38)
            ->and(KabupatenKota::query()->count())->toBe(514)
            ->and(Kecamatan::query()->count())->toBe(7285)
            ->and(Kelurahan::query()->count())->toBe(83762);
    });

    it('filters provinsi, kabupaten_kotas, kecamatans, and kelurahans by sum_population_more_than (>=)', function () {
        actingAsErpUser();
        Cache::flush();

        // 1. Provinsi (including cache-bypass check after warming unfiltered cache)
        $provSmall = Provinsi::factory()->create(['name' => 'Prov Small', 'sum_population' => 999]);
        $provExact = Provinsi::factory()->create(['name' => 'Prov Exact', 'sum_population' => 1000]);
        $provLarge = Provinsi::factory()->create(['name' => 'Prov Large', 'sum_population' => 5000]);
        $provNull = Provinsi::factory()->create(['name' => 'Prov Null', 'sum_population' => null]);

        // Warm unfiltered cache
        $this->getJson('/api/v1/wilayah/provinsi')
            ->assertOk()
            ->assertJsonCount(4, 'data');

        $this->getJson('/api/v1/wilayah/provinsi?filter[sum_population_more_than]=1000')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $provExact->id)
            ->assertJsonPath('data.1.id', $provLarge->id);

        // Flat legacy alias must also bypass cache and filter identically
        $this->getJson('/api/v1/wilayah/provinsi?sum_population_more_than=1000')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $provExact->id)
            ->assertJsonPath('data.1.id', $provLarge->id);

        // Decimal threshold rounds up so 1000.5 excludes 1000
        $this->getJson('/api/v1/wilayah/provinsi?filter[sum_population_more_than]=1000.5')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $provLarge->id);

        // Blank or non-numeric values are ignored cleanly
        $this->getJson('/api/v1/wilayah/provinsi?filter[sum_population_more_than]=abc')
            ->assertOk()
            ->assertJsonCount(4, 'data');

        expect($provSmall->id)->not->toBe($provNull->id);

        // 2. KabupatenKota (with parent filter + flat alias)
        $kabSmall = KabupatenKota::factory()->create(['provinsi_id' => $provLarge->id, 'name' => 'Kab Small', 'sum_population' => 499]);
        $kabExact = KabupatenKota::factory()->create(['provinsi_id' => $provLarge->id, 'name' => 'Kab Exact', 'sum_population' => 500]);
        $kabLarge = KabupatenKota::factory()->create(['provinsi_id' => $provLarge->id, 'name' => 'Kab Large', 'sum_population' => 2500]);
        KabupatenKota::factory()->create(['provinsi_id' => $provLarge->id, 'name' => 'Kab Null', 'sum_population' => null]);

        $this->getJson("/api/v1/wilayah/kabupaten-kotas?provinsi_id={$provLarge->id}&filter[sum_population_more_than]=500")
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $kabExact->id)
            ->assertJsonPath('data.1.id', $kabLarge->id);

        $this->getJson('/api/v1/wilayah/kabupaten-kotas?sum_population_more_than=2500')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $kabLarge->id);

        expect($kabSmall->id)->not->toBe($kabLarge->id);

        // 3. Kecamatan (with parent filter + flat alias)
        $kecSmall = Kecamatan::factory()->create(['kabupaten_kota_id' => $kabLarge->id, 'name' => 'Kec Small', 'sum_population' => 199]);
        $kecExact = Kecamatan::factory()->create(['kabupaten_kota_id' => $kabLarge->id, 'name' => 'Kec Exact', 'sum_population' => 200]);
        $kecLarge = Kecamatan::factory()->create(['kabupaten_kota_id' => $kabLarge->id, 'name' => 'Kec Large', 'sum_population' => 800]);
        Kecamatan::factory()->create(['kabupaten_kota_id' => $kabLarge->id, 'name' => 'Kec Null', 'sum_population' => null]);

        $this->getJson("/api/v1/wilayah/kecamatans?kabupaten_kota_id={$kabLarge->id}&filter[sum_population_more_than]=200")
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $kecExact->id)
            ->assertJsonPath('data.1.id', $kecLarge->id);

        $this->getJson('/api/v1/wilayah/kecamatans?sum_population_more_than=800')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $kecLarge->id);

        expect($kecSmall->id)->not->toBe($kecLarge->id);

        // 4. Kelurahan (with parent filter + flat alias)
        $kelSmall = Kelurahan::factory()->create(['kecamatan_id' => $kecLarge->id, 'name' => 'Kel Small', 'sum_population' => 99]);
        $kelExact = Kelurahan::factory()->create(['kecamatan_id' => $kecLarge->id, 'name' => 'Kel Exact', 'sum_population' => 100]);
        $kelLarge = Kelurahan::factory()->create(['kecamatan_id' => $kecLarge->id, 'name' => 'Kel Large', 'sum_population' => 350]);
        Kelurahan::factory()->create(['kecamatan_id' => $kecLarge->id, 'name' => 'Kel Null', 'sum_population' => null]);

        $this->getJson("/api/v1/wilayah/kelurahans?kecamatan_id={$kecLarge->id}&filter[sum_population_more_than]=100")
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $kelExact->id)
            ->assertJsonPath('data.1.id', $kelLarge->id);

        $this->getJson('/api/v1/wilayah/kelurahans?sum_population_more_than=350')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $kelLarge->id);

        expect($kelSmall->id)->not->toBe($kelLarge->id);
    });
});
