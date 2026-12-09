<?php

use App\Enums\IslandGroup;
use App\Enums\KabupatenKotaType;
use App\Models\KabupatenKota;
use App\Models\Kecamatan;
use App\Models\Kelurahan;
use App\Models\Provinsi;
use App\Support\WilayahShorthand;
use Database\Seeders\WilayahSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\File;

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
            ->and(Provinsi::query()->whereNotNull('island_group')->count())->toBe(38)
            ->and(Provinsi::query()->where('island_group', IslandGroup::SUMATERA)->count())->toBe(10)
            ->and(Provinsi::query()->where('island_group', IslandGroup::JAWA)->count())->toBe(6)
            ->and(Provinsi::query()->where('island_group', IslandGroup::BALI)->count())->toBe(1)
            ->and(Provinsi::query()->where('island_group', IslandGroup::LOMBOK)->count())->toBe(2)
            ->and(Provinsi::query()->where('island_group', IslandGroup::KALIMANTAN)->count())->toBe(5)
            ->and(Provinsi::query()->where('island_group', IslandGroup::SULAWESI)->count())->toBe(6)
            ->and(Provinsi::query()->where('island_group', IslandGroup::MALUKU)->count())->toBe(2)
            ->and(Provinsi::query()->where('island_group', IslandGroup::PAPUA)->count())->toBe(6)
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
            ->and($bandung->shorthand)->toBe('Kota Bandung')
            ->and($bandung->type)->toBe(KabupatenKotaType::Kota)
            ->and($bandung->sum_population)->toBe(2591763)
            ->and($bandung->provinsi->code)->toBe('32')
            ->and($bandung->provinsi->name)->toBe('Jawa Barat')
            ->and($bandung->provinsi->shorthand)->toBe('JaBar')
            ->and($bandung->provinsi->island_group)->toBe(IslandGroup::JAWA)
            ->and($bandung->provinsi->sum_population)->toBeGreaterThan(0);

        expect(Provinsi::query()->where('code', '51')->value('island_group'))->toBe(IslandGroup::BALI)
            ->and(Provinsi::query()->where('code', '52')->value('island_group'))->toBe(IslandGroup::LOMBOK)
            ->and(Provinsi::query()->where('code', '53')->value('island_group'))->toBe(IslandGroup::LOMBOK)
            ->and(Provinsi::query()->where('code', '81')->value('island_group'))->toBe(IslandGroup::MALUKU)
            ->and(Provinsi::query()->where('code', '91')->value('island_group'))->toBe(IslandGroup::PAPUA);

        $kelurahan = Kelurahan::query()
            ->with('kecamatan.kabupatenKota.provinsi')
            ->where('code', '11.01.01.2001')
            ->firstOrFail();

        expect($kelurahan->name)->toBe('Keude Bakongan')
            ->and($kelurahan->shorthand)->not->toBeNull()
            ->and($kelurahan->sum_population)->toBeGreaterThan(0)
            ->and($kelurahan->kecamatan->name)->toBe('Bakongan')
            ->and($kelurahan->kecamatan->shorthand)->toBe('Bakongan')
            ->and($kelurahan->kecamatan->sum_population)->toBe(5575)
            ->and($kelurahan->kecamatan->kabupatenKota->name)->toBe('Kabupaten Aceh Selatan')
            ->and($kelurahan->kecamatan->kabupatenKota->shorthand)->toBe('Kab. AcSel')
            ->and($kelurahan->kecamatan->kabupatenKota->provinsi->name)->toBe('Aceh')
            ->and($kelurahan->kecamatan->kabupatenKota->provinsi->shorthand)->toBe('Aceh')
            ->and($kelurahan->kecamatan->kabupatenKota->provinsi->sum_population)->toBe(5623479);

        expect(WilayahShorthand::generate('Sulawesi Tenggara'))->toBe('SulTra')
            ->and(WilayahShorthand::generate('Sulawesi Tengah'))->toBe('SulTeng')
            ->and(WilayahShorthand::generate('Daerah Khusus Ibukota Jakarta'))->toBe('DKI Jakarta')
            ->and(WilayahShorthand::generate('Daerah Istimewa Yogyakarta'))->toBe('DIY')
            ->and(WilayahShorthand::generate('Kepulauan Bangka Belitung'))->toBe('Babel')
            ->and(WilayahShorthand::generate('Nusa Tenggara Barat'))->toBe('NTB')
            ->and(WilayahShorthand::generate('Kota Administrasi Jakarta Utara'))->toBe('Kota JakUt');

        expect(Kecamatan::query()->where('code', '21.02.13')->value('sum_population'))->toBe(4155);
        expect(Kecamatan::query()->where('code', '92.02.31')->value('sum_population'))->toBe(3137);
        expect(Kelurahan::query()->where('code', '11.02.03.2002')->value('sum_population'))->toBe(147);

        // Re-running seeder must be idempotent
        Artisan::call('db:seed', ['--class' => WilayahSeeder::class]);

        expect(Provinsi::query()->count())->toBe(38)
            ->and(KabupatenKota::query()->count())->toBe(514)
            ->and(Kecamatan::query()->count())->toBe(7285)
            ->and(Kelurahan::query()->count())->toBe(83762);

        // Trailing-whitespace names in wilayah.tsv.gz must be normalized cleanly
        expect(KabupatenKota::query()->where('code', '31.72')->value('name'))
            ->toBe('Kota Administrasi Jakarta Utara');
    });

    it('normalizes drifted names and types on existing wilayah records against wilayah.tsv.gz', function () {
        Artisan::call('db:seed', ['--class' => WilayahSeeder::class]);

        KabupatenKota::query()
            ->where('code', '32.73')
            ->update([
                'name' => '  Kota   Bandung Lama  ',
                'type' => KabupatenKotaType::Kabupaten->value,
            ]);

        Provinsi::query()
            ->where('code', '32')
            ->update(['name' => 'Jawa Barat Lama', 'shorthand' => 'JBL']);

        Artisan::call('db:seed', ['--class' => WilayahSeeder::class]);

        $bandung = KabupatenKota::query()->where('code', '32.73')->firstOrFail();
        $jabar = Provinsi::query()->where('code', '32')->firstOrFail();

        expect($bandung->name)->toBe('Kota Bandung')
            ->and($bandung->type)->toBe(KabupatenKotaType::Kota)
            ->and($jabar->name)->toBe('Jawa Barat')
            ->and($jabar->shorthand)->toBe('JBL');
    });

    it('serves single and collection GeoJSON boundaries across all 4 wilayah levels', function () {
        actingAsErpUser();
        Cache::flush();

        $tmpDir = storage_path('framework/testing/wilayah-boundaries-'.uniqid());
        File::ensureDirectoryExists($tmpDir.'/provinsi');
        File::ensureDirectoryExists($tmpDir.'/kabupaten_kota');
        File::ensureDirectoryExists($tmpDir.'/kecamatan');
        File::ensureDirectoryExists($tmpDir.'/kelurahan');

        try {
            $samplePolygon = static fn (float $x, float $y, string $code, string $name, ?string $parent = null): string => json_encode([
                'type' => 'Feature',
                'properties' => [
                    'code' => $code,
                    'parent_code' => $parent,
                    'name' => $name,
                ],
                'geometry' => [
                    'type' => 'Polygon',
                    'coordinates' => [[[
                        [$x, $y],
                        [$x + 0.1, $y],
                        [$x + 0.1, $y + 0.1],
                        [$x, $y + 0.1],
                        [$x, $y],
                    ]]],
                ],
            ], JSON_THROW_ON_ERROR);

            File::put($tmpDir.'/provinsi/32.geojson', $samplePolygon(107.0, -7.0, '32', 'Jawa Barat'));
            File::put($tmpDir.'/kabupaten_kota/32.73.geojson.gz', gzencode($samplePolygon(107.5, -6.9, '32.73', 'Kota Bandung', '32')));
            File::put($tmpDir.'/kecamatan/32.73.01.geojson.gz', gzencode($samplePolygon(107.55, -6.92, '32.73.01', 'Sukasari', '32.73')));
            File::put($tmpDir.'/kelurahan/32.73.01.1001.geojson.gz', gzencode($samplePolygon(107.58, -6.88, '32.73.01.1001', 'Sukarasa', '32.73.01')));

            Config::set('wilayah.boundaries_path', $tmpDir);

            // Single boundary lookup for all 4 levels
            $this->getJson('/api/v1/wilayah/boundary?level=provinsi&code=32')
                ->assertOk()
                ->assertJsonPath('data.level', 'provinsi')
                ->assertJsonPath('data.code', '32')
                ->assertJsonPath('data.name', 'Jawa Barat')
                ->assertJsonPath('data.feature.type', 'Feature')
                ->assertJsonPath('data.feature.geometry.type', 'Polygon');

            $this->getJson('/api/v1/wilayah/boundary?level=kabupaten_kota&code=32.73')
                ->assertOk()
                ->assertJsonPath('data.parent_code', '32')
                ->assertJsonPath('data.name', 'Kota Bandung');

            $this->getJson('/api/v1/wilayah/boundary?level=kecamatan&code=32.73.01')
                ->assertOk()
                ->assertJsonPath('data.parent_code', '32.73')
                ->assertJsonPath('data.name', 'Sukasari');

            $this->getJson('/api/v1/wilayah/boundary?level=kelurahan&code=32.73.01.1001')
                ->assertOk()
                ->assertJsonPath('data.parent_code', '32.73.01')
                ->assertJsonPath('data.name', 'Sukarasa');

            // Collection lookup
            $this->getJson('/api/v1/wilayah/boundaries?level=provinsi')
                ->assertOk()
                ->assertJsonPath('data.type', 'FeatureCollection')
                ->assertJsonPath('data.count', 1)
                ->assertJsonPath('data.features.0.properties.code', '32');

            $this->getJson('/api/v1/wilayah/boundaries?level=kabupaten_kota&parent_code=32')
                ->assertOk()
                ->assertJsonPath('data.count', 1)
                ->assertJsonPath('data.features.0.properties.code', '32.73');

            // Validation errors & 404
            $this->getJson('/api/v1/wilayah/boundary?level=invalid&code=32')
                ->assertUnprocessable();

            $this->getJson('/api/v1/wilayah/boundaries?level=kabupaten_kota')
                ->assertUnprocessable();

            $this->getJson('/api/v1/wilayah/boundary?level=provinsi&code=99')
                ->assertNotFound();
        } finally {
            File::deleteDirectory($tmpDir);
        }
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

    it('sorts provinsi, kabupaten_kotas, kecamatans, and kelurahans by sum_population', function () {
        actingAsErpUser();
        Cache::flush();

        // 1. Provinsi (including cache-bypass check after warming unfiltered cache)
        $provMid = Provinsi::factory()->create(['name' => 'Alpha Prov', 'sum_population' => 2000]);
        $provLarge = Provinsi::factory()->create(['name' => 'Beta Prov', 'sum_population' => 5000]);
        $provSmall = Provinsi::factory()->create(['name' => 'Gamma Prov', 'sum_population' => 500]);

        // Warm unfiltered cache (sorted by name ASC: Alpha, Beta, Gamma)
        $this->getJson('/api/v1/wilayah/provinsi')
            ->assertOk()
            ->assertJsonPath('data.0.id', $provMid->id)
            ->assertJsonPath('data.1.id', $provLarge->id)
            ->assertJsonPath('data.2.id', $provSmall->id);

        $this->getJson('/api/v1/wilayah/provinsi?sort=sum_population')
            ->assertOk()
            ->assertJsonPath('data.0.id', $provSmall->id)
            ->assertJsonPath('data.1.id', $provMid->id)
            ->assertJsonPath('data.2.id', $provLarge->id);

        $this->getJson('/api/v1/wilayah/provinsi?sort=-sum_population')
            ->assertOk()
            ->assertJsonPath('data.0.id', $provLarge->id)
            ->assertJsonPath('data.1.id', $provMid->id)
            ->assertJsonPath('data.2.id', $provSmall->id);

        // 2. KabupatenKota
        $kabMid = KabupatenKota::factory()->create(['provinsi_id' => $provLarge->id, 'name' => 'Alpha Kab', 'sum_population' => 1200]);
        $kabLarge = KabupatenKota::factory()->create(['provinsi_id' => $provLarge->id, 'name' => 'Beta Kab', 'sum_population' => 3000]);
        $kabSmall = KabupatenKota::factory()->create(['provinsi_id' => $provLarge->id, 'name' => 'Gamma Kab', 'sum_population' => 300]);

        $this->getJson("/api/v1/wilayah/kabupaten-kotas?provinsi_id={$provLarge->id}&sort=-sum_population")
            ->assertOk()
            ->assertJsonPath('data.0.id', $kabLarge->id)
            ->assertJsonPath('data.1.id', $kabMid->id)
            ->assertJsonPath('data.2.id', $kabSmall->id);

        // 3. Kecamatan
        $kecMid = Kecamatan::factory()->create(['kabupaten_kota_id' => $kabLarge->id, 'name' => 'Alpha Kec', 'sum_population' => 450]);
        $kecLarge = Kecamatan::factory()->create(['kabupaten_kota_id' => $kabLarge->id, 'name' => 'Beta Kec', 'sum_population' => 900]);
        $kecSmall = Kecamatan::factory()->create(['kabupaten_kota_id' => $kabLarge->id, 'name' => 'Gamma Kec', 'sum_population' => 150]);

        $this->getJson("/api/v1/wilayah/kecamatans?kabupaten_kota_id={$kabLarge->id}&sort=sum_population")
            ->assertOk()
            ->assertJsonPath('data.0.id', $kecSmall->id)
            ->assertJsonPath('data.1.id', $kecMid->id)
            ->assertJsonPath('data.2.id', $kecLarge->id);

        // 4. Kelurahan
        $kelMid = Kelurahan::factory()->create(['kecamatan_id' => $kecLarge->id, 'name' => 'Alpha Kel', 'sum_population' => 250]);
        $kelLarge = Kelurahan::factory()->create(['kecamatan_id' => $kecLarge->id, 'name' => 'Beta Kel', 'sum_population' => 600]);
        $kelSmall = Kelurahan::factory()->create(['kecamatan_id' => $kecLarge->id, 'name' => 'Gamma Kel', 'sum_population' => 80]);

        $this->getJson("/api/v1/wilayah/kelurahans?kecamatan_id={$kecLarge->id}&sort=-sum_population")
            ->assertOk()
            ->assertJsonPath('data.0.id', $kelLarge->id)
            ->assertJsonPath('data.1.id', $kelMid->id)
            ->assertJsonPath('data.2.id', $kelSmall->id);
    });

    it('exposes island_group enum and filters and sorts provinsi by island_group', function () {
        actingAsErpUser();
        Cache::flush();

        $this->getJson('/api/v1/wilayah/enums')
            ->assertOk()
            ->assertJsonCount(8, 'data.island_group')
            ->assertJsonPath('data.island_group.0.value', 'sumatera')
            ->assertJsonPath('data.island_group.2.value', 'bali')
            ->assertJsonPath('data.island_group.3.value', 'lombok')
            ->assertJsonPath('data.island_group.6.value', 'maluku');

        $provSumatera = Provinsi::factory()->create(['name' => 'Aceh Test', 'island_group' => IslandGroup::SUMATERA]);
        $provBali = Provinsi::factory()->create(['name' => 'Bali Test', 'island_group' => IslandGroup::BALI]);
        $provLombok = Provinsi::factory()->create(['name' => 'NTB Test', 'island_group' => IslandGroup::LOMBOK]);

        // Warm unfiltered cache first
        $this->getJson('/api/v1/wilayah/provinsi')
            ->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('data.0.island_group', 'sumatera')
            ->assertJsonPath('data.0.island_group_label', 'Sumatera');

        // Filter via Spatie filter[island_group] and flat alias
        $this->getJson('/api/v1/wilayah/provinsi?filter[island_group]=lombok')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $provLombok->id);

        $this->getJson('/api/v1/wilayah/provinsi?island_group=bali')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $provBali->id);

        // Sort by island_group (alphabetical: bali, lombok, sumatera)
        $this->getJson('/api/v1/wilayah/provinsi?sort=island_group')
            ->assertOk()
            ->assertJsonPath('data.0.id', $provBali->id)
            ->assertJsonPath('data.1.id', $provLombok->id)
            ->assertJsonPath('data.2.id', $provSumatera->id);

        $this->getJson('/api/v1/wilayah/provinsi?sort=-island_group')
            ->assertOk()
            ->assertJsonPath('data.0.id', $provSumatera->id)
            ->assertJsonPath('data.1.id', $provLombok->id)
            ->assertJsonPath('data.2.id', $provBali->id);
    });

    it('reads compressed GeoJSON boundaries from boundaries.sqlite', function () {
        actingAsErpUser();
        Cache::flush();

        $tmpDir = storage_path('framework/testing/wilayah-sqlite-'.uniqid());
        File::ensureDirectoryExists($tmpDir);

        try {
            $sqlitePath = $tmpDir.'/boundaries.sqlite';
            $pdo = new PDO('sqlite:'.$sqlitePath);
            $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
            $pdo->exec('
                CREATE TABLE boundaries (
                    level TEXT NOT NULL,
                    code TEXT NOT NULL,
                    parent_code TEXT,
                    name TEXT NOT NULL,
                    min_lng REAL NOT NULL,
                    min_lat REAL NOT NULL,
                    max_lng REAL NOT NULL,
                    max_lat REAL NOT NULL,
                    geojson_gz BLOB NOT NULL,
                    PRIMARY KEY (level, code)
                ) WITHOUT ROWID;
            ');

            $stmt = $pdo->prepare(
                'INSERT INTO boundaries (level, code, parent_code, name, min_lng, min_lat, max_lng, max_lat, geojson_gz)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $geomJson = json_encode([
                'type' => 'MultiPolygon',
                'coordinates' => [[[[106.7, -6.3], [106.9, -6.3], [106.9, -6.1], [106.7, -6.1], [106.7, -6.3]]]],
            ], JSON_THROW_ON_ERROR);

            $stmt->execute([
                'provinsi',
                '31',
                null,
                'Daerah Khusus Ibukota Jakarta',
                106.7,
                -6.3,
                106.9,
                -6.1,
                gzencode($geomJson),
            ]);

            Config::set('wilayah.boundaries_path', $tmpDir);

            $this->getJson('/api/v1/wilayah/boundary?level=provinsi&code=31')
                ->assertOk()
                ->assertJsonPath('data.code', '31')
                ->assertJsonPath('data.name', 'Daerah Khusus Ibukota Jakarta')
                ->assertJsonPath('data.feature.geometry.type', 'MultiPolygon')
                ->assertJsonPath('data.bbox.0', 106.7);

            $this->getJson('/api/v1/wilayah/boundaries?level=provinsi')
                ->assertOk()
                ->assertJsonPath('data.count', 1)
                ->assertJsonPath('data.features.0.properties.code', '31');
        } finally {
            $pdo = null;
            File::deleteDirectory($tmpDir);
        }
    });

    it('reads sharded admin.sqlite and kelurahan_*.sqlite via manifest.json', function () {
        actingAsErpUser();
        Cache::flush();

        $tmpDir = storage_path('framework/testing/wilayah-sharded-'.uniqid());
        File::ensureDirectoryExists($tmpDir);

        try {
            $createShard = static function (string $path): PDO {
                $pdo = new PDO('sqlite:'.$path);
                $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
                $pdo->exec('
                    CREATE TABLE boundaries (
                        level TEXT NOT NULL,
                        code TEXT NOT NULL,
                        parent_code TEXT,
                        name TEXT NOT NULL,
                        min_lng REAL NOT NULL,
                        min_lat REAL NOT NULL,
                        max_lng REAL NOT NULL,
                        max_lat REAL NOT NULL,
                        geojson_gz BLOB NOT NULL,
                        PRIMARY KEY (level, code)
                    ) WITHOUT ROWID;
                ');

                return $pdo;
            };

            $geomGz = gzencode(json_encode([
                'type' => 'Polygon',
                'coordinates' => [[[107.5, -6.9], [107.6, -6.9], [107.6, -6.8], [107.5, -6.8], [107.5, -6.9]]],
            ], JSON_THROW_ON_ERROR));

            $adminPdo = $createShard($tmpDir.'/admin.sqlite');
            $adminPdo->prepare(
                'INSERT INTO boundaries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute(['provinsi', '32', null, 'Jawa Barat', 107.5, -6.9, 107.6, -6.8, $geomGz]);

            $kel1Pdo = $createShard($tmpDir.'/kelurahan_1.sqlite');
            $kel1Pdo->prepare(
                'INSERT INTO boundaries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute(['kelurahan', '32.73.01.1001', '32.73.01', 'Sukarasa', 107.5, -6.9, 107.6, -6.8, $geomGz]);

            File::put($tmpDir.'/manifest.json', json_encode([
                'kelurahan_shards' => ['32' => 'kelurahan_1.sqlite'],
            ], JSON_THROW_ON_ERROR));

            Config::set('wilayah.boundaries_path', $tmpDir);

            $this->getJson('/api/v1/wilayah/boundary?level=provinsi&code=32')
                ->assertOk()
                ->assertJsonPath('data.name', 'Jawa Barat');

            $this->getJson('/api/v1/wilayah/boundary?level=kelurahan&code=32.73.01.1001')
                ->assertOk()
                ->assertJsonPath('data.name', 'Sukarasa');

            $this->getJson('/api/v1/wilayah/boundaries?level=kelurahan&parent_code=32.73.01')
                ->assertOk()
                ->assertJsonPath('data.count', 1)
                ->assertJsonPath('data.features.0.properties.code', '32.73.01.1001');
        } finally {
            $adminPdo = null;
            $kel1Pdo = null;
            File::deleteDirectory($tmpDir);
        }
    });
});
