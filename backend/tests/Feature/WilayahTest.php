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

uses(RefreshDatabase::class);

describe('Indonesian Administrative Regions (Wilayah)', function () {
    it('creates hierarchy via factories and resolves Eloquent relationships', function () {
        $kelurahan = Kelurahan::factory()->create();
        $kecamatan = $kelurahan->kecamatan;
        $kabupaten = $kecamatan->kabupatenKota;
        $provinsi = $kabupaten->provinsi;

        expect($provinsi)->toBeInstanceOf(Provinsi::class)
            ->and($kabupaten)->toBeInstanceOf(KabupatenKota::class)
            ->and($kabupaten->type)->toBeInstanceOf(KabupatenKotaType::class)
            ->and($kecamatan)->toBeInstanceOf(Kecamatan::class)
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
            ->and(KabupatenKota::query()->count())->toBe(514)
            ->and(KabupatenKota::query()->where('type', KabupatenKotaType::Kabupaten)->count())->toBe(416)
            ->and(KabupatenKota::query()->where('type', KabupatenKotaType::Kota)->count())->toBe(98)
            ->and(Kecamatan::query()->count())->toBe(7285)
            ->and(Kelurahan::query()->count())->toBe(83762);

        $bandung = KabupatenKota::query()
            ->with('provinsi')
            ->where('code', '32.73')
            ->firstOrFail();

        expect($bandung->name)->toBe('Kota Bandung')
            ->and($bandung->type)->toBe(KabupatenKotaType::Kota)
            ->and($bandung->provinsi->code)->toBe('32')
            ->and($bandung->provinsi->name)->toBe('Jawa Barat');

        $kelurahan = Kelurahan::query()
            ->with('kecamatan.kabupatenKota.provinsi')
            ->where('code', '11.01.01.2001')
            ->firstOrFail();

        expect($kelurahan->name)->toBe('Keude Bakongan')
            ->and($kelurahan->kecamatan->name)->toBe('Bakongan')
            ->and($kelurahan->kecamatan->kabupatenKota->name)->toBe('Kabupaten Aceh Selatan')
            ->and($kelurahan->kecamatan->kabupatenKota->provinsi->name)->toBe('Aceh');

        // Re-running seeder must be idempotent
        Artisan::call('db:seed', ['--class' => WilayahSeeder::class]);

        expect(Provinsi::query()->count())->toBe(38)
            ->and(KabupatenKota::query()->count())->toBe(514)
            ->and(Kecamatan::query()->count())->toBe(7285)
            ->and(Kelurahan::query()->count())->toBe(83762);
    });
});
