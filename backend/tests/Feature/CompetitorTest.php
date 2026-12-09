<?php

use App\Models\Competitor;
use App\Models\CompetitorPlace;
use App\Models\Provinsi;
use App\Modules\CMO\Services\CompetitorPlaceService;
use App\Modules\CMO\Services\CompetitorService;
use App\Support\IndexQuery;
use Illuminate\Support\Facades\Cache;

describe('Competitor & CompetitorPlace CMO module', function () {
    beforeEach(function () {
        Cache::flush();
        actingAsErpUser();
    });

    it('supports Competitor CRUD, filtering, sorting, pagination, caching, and soft-delete cascade', function () {
        $createRes = $this->postJson('/api/v1/modules/cmo/competitors', [
            'name' => '  Nescafe   Indonesia  ',
        ]);

        $createRes->assertCreated()
            ->assertJsonStructure([
                'data' => [
                    'id',
                    'name',
                    'places_count',
                    'created_at',
                    'updated_at',
                    'deleted_at',
                ],
            ])
            ->assertJsonMissingPath('data.active_flag')
            ->assertJsonPath('data.name', 'Nescafe Indonesia')
            ->assertJsonPath('data.places_count', 0);

        $nescafeId = $createRes->json('data.id');
        $kopiKenangan = Competitor::factory()->create(['name' => 'Kopi Kenangan']);
        CompetitorPlace::factory()->create([
            'competitor_id' => $nescafeId,
            'google_place_id' => 'place-nescafe-1',
            'name' => 'Nescafe Corner Bandung',
        ]);

        expect(Cache::has(CompetitorService::CACHE_KEY_LIST))->toBeFalse();

        $this->getJson('/api/v1/modules/cmo/competitors')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.cache_key', CompetitorService::CACHE_KEY_LIST)
            ->assertJsonPath('data.0.id', $kopiKenangan->id)
            ->assertJsonPath('data.1.id', $nescafeId)
            ->assertJsonPath('data.1.places_count', 1);

        expect(Cache::has(CompetitorService::CACHE_KEY_LIST))->toBeTrue();

        // Search & pagination
        $this->getJson('/api/v1/modules/cmo/competitors?search=nescafe')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $nescafeId);

        $this->getJson('/api/v1/modules/cmo/competitors?page=1&per_page=99999')
            ->assertOk()
            ->assertJsonPath('meta.per_page', IndexQuery::MAX_PER_PAGE);

        // Show & PUT / PATCH
        $this->getJson("/api/v1/modules/cmo/competitors/{$nescafeId}")
            ->assertOk()
            ->assertJsonPath('data.places_count', 1);

        $this->putJson("/api/v1/modules/cmo/competitors/{$nescafeId}", [
            'name' => 'Nescafe',
        ])->assertOk()
            ->assertJsonPath('data.name', 'Nescafe');

        $this->patchJson("/api/v1/modules/cmo/competitors/{$nescafeId}", [
            'name' => 'Nescafe Official',
        ])->assertOk()
            ->assertJsonPath('data.name', 'Nescafe Official');

        // Delete soft-deletes child places too
        $this->deleteJson("/api/v1/modules/cmo/competitors/{$nescafeId}")
            ->assertOk();

        $this->assertSoftDeleted('competitors', ['id' => $nescafeId]);
        $this->assertSoftDeleted('competitor_places', ['google_place_id' => 'place-nescafe-1']);

        // Re-creating after soft-delete succeeds
        $this->postJson('/api/v1/modules/cmo/competitors', [
            'name' => 'Nescafe Official',
        ])->assertCreated();
    });

    it('rejects duplicate Competitor names case-insensitively including Nescafe vs NESCAFE and whitespace variants', function () {
        $existing = Competitor::factory()->create(['name' => 'Nescafe']);
        $other = Competitor::factory()->create(['name' => 'Fore Coffee']);

        $this->postJson('/api/v1/modules/cmo/competitors', [
            'name' => 'NESCAFE',
        ])->assertUnprocessable()->assertJsonValidationErrors(['name']);

        $this->postJson('/api/v1/modules/cmo/competitors', [
            'name' => '  nescafe  ',
        ])->assertUnprocessable()->assertJsonValidationErrors(['name']);

        $this->patchJson("/api/v1/modules/cmo/competitors/{$other->id}", [
            'name' => 'NESCAFE',
        ])->assertUnprocessable()->assertJsonValidationErrors(['name']);

        // Updating self with different casing is allowed
        $this->patchJson("/api/v1/modules/cmo/competitors/{$existing->id}", [
            'name' => 'NESCAFE',
        ])->assertOk()->assertJsonPath('data.name', 'NESCAFE');
    });

    it('syncs CompetitorPlace records without duplicates and resolves Nescafe / NESCAFE case-insensitively', function () {
        $competitor = Competitor::factory()->create(['name' => 'Nescafe']);

        // Initial sync using uppercase "NESCAFE" resolves to "Nescafe" and deduplicates incoming places
        $firstSync = $this->postJson('/api/v1/modules/cmo/competitor-places/sync', [
            'competitor_name' => 'NESCAFE',
            'places' => [
                [
                    'google_place_id' => 'gp-1',
                    'name' => 'Nescafe Corner Jakarta',
                    'address' => 'Jl. Sudirman No. 1',
                    'latitude' => -6.208763,
                    'longitude' => 106.845599,
                    'rating' => 4.5,
                    'user_ratings_total' => 100,
                    'business_status' => 'OPERATIONAL',
                    'weekday_hours' => ['Senin: 08.00–22.00'],
                    'types' => ['cafe'],
                    'maps_url' => 'https://maps.google.com/?query_place_id=gp-1',
                    'provinsi_name' => 'DKI Jakarta',
                    'kabupaten_name' => 'Jakarta Selatan',
                    'kecamatan_name' => 'Setiabudi',
                    'kelurahan_name' => 'Karet',
                ],
                // Duplicate google_place_id in same payload should only insert once
                [
                    'google_place_id' => 'gp-1',
                    'name' => 'Nescafe Corner Jakarta',
                    'provinsi_name' => 'DKI Jakarta',
                ],
                [
                    'google_place_id' => 'gp-2',
                    'name' => 'Nescafe Bandung',
                    'rating' => 4.2,
                    'user_ratings_total' => 50,
                    'provinsi_name' => 'Jawa Barat',
                    'kabupaten_name' => 'Kota Bandung',
                ],
            ],
        ]);

        $firstSync->assertOk()
            ->assertJsonPath('meta.created', 2)
            ->assertJsonPath('meta.updated', 0)
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('competitor.id', $competitor->id)
            ->assertJsonCount(2, 'data');

        // Refresh sync: updates gp-1 rating, skips unchanged gp-2, adds new gp-3
        $refreshSync = $this->postJson('/api/v1/modules/cmo/competitor-places/sync', [
            'competitor_id' => $competitor->id,
            'places' => [
                [
                    'google_place_id' => 'gp-1',
                    'name' => 'Nescafe Corner Jakarta',
                    'address' => 'Jl. Sudirman No. 1',
                    'latitude' => -6.208763,
                    'longitude' => 106.845599,
                    'rating' => 4.8,
                    'user_ratings_total' => 125,
                    'business_status' => 'OPERATIONAL',
                    'weekday_hours' => ['Senin: 08.00–22.00'],
                    'types' => ['cafe'],
                    'maps_url' => 'https://maps.google.com/?query_place_id=gp-1',
                    'provinsi_name' => 'DKI Jakarta',
                    'kabupaten_name' => 'Jakarta Selatan',
                    'kecamatan_name' => 'Setiabudi',
                    'kelurahan_name' => 'Karet',
                ],
                [
                    'google_place_id' => 'gp-2',
                    'name' => 'Nescafe Bandung',
                    'rating' => 4.2,
                    'user_ratings_total' => 50,
                    'provinsi_name' => 'Jawa Barat',
                    'kabupaten_name' => 'Kota Bandung',
                ],
                [
                    'google_place_id' => 'gp-3',
                    'name' => 'Nescafe Surabaya',
                    'rating' => 4.9,
                    'user_ratings_total' => 80,
                    'provinsi_name' => 'Jawa Timur',
                    'kabupaten_name' => 'Kota Surabaya',
                ],
            ],
        ]);

        $refreshSync->assertOk()
            ->assertJsonPath('meta.created', 1)
            ->assertJsonPath('meta.updated', 1)
            ->assertJsonPath('meta.skipped', 1)
            ->assertJsonPath('meta.total', 3)
            ->assertJsonCount(3, 'data');

        expect(CompetitorPlace::query()->where('competitor_id', $competitor->id)->count())->toBe(3);

        // Fetch places filtered by competitor_id
        $this->getJson("/api/v1/modules/cmo/competitor-places?competitor_id={$competitor->id}")
            ->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('data.0.google_place_id', 'gp-3');

        // Unfiltered cached list
        $this->getJson('/api/v1/modules/cmo/competitor-places')
            ->assertOk()
            ->assertJsonPath('meta.cache_key', CompetitorPlaceService::CACHE_KEY_LIST)
            ->assertJsonCount(3, 'data');

        // Unregistered competitor_name fails 422
        $this->postJson('/api/v1/modules/cmo/competitor-places/sync', [
            'competitor_name' => 'Unknown Brand',
            'places' => [],
        ])->assertUnprocessable()->assertJsonValidationErrors(['competitor_name']);
    });

    it('supports CompetitorPlace single CRUD and rejects duplicate google_place_id per competitor', function () {
        $competitor = Competitor::factory()->create(['name' => 'Nescafe']);

        $createRes = $this->postJson('/api/v1/modules/cmo/competitor-places', [
            'competitor_id' => $competitor->id,
            'google_place_id' => 'gp-single-1',
            'name' => 'Nescafe Single Outlet',
            'provinsi_name' => 'Jawa Barat',
        ]);

        $createRes->assertCreated()
            ->assertJsonPath('data.google_place_id', 'gp-single-1')
            ->assertJsonMissingPath('data.active_flag');

        $placeId = $createRes->json('data.id');

        // Duplicate google_place_id for same competitor fails 422
        $this->postJson('/api/v1/modules/cmo/competitor-places', [
            'competitor_id' => $competitor->id,
            'google_place_id' => 'gp-single-1',
            'name' => 'Duplicate Outlet',
        ])->assertUnprocessable()->assertJsonValidationErrors(['google_place_id']);

        $this->patchJson("/api/v1/modules/cmo/competitor-places/{$placeId}", [
            'rating' => 4.6,
        ])->assertOk()->assertJsonPath('data.rating', 4.6);

        $this->deleteJson("/api/v1/modules/cmo/competitor-places/{$placeId}")
            ->assertOk();

        $this->assertSoftDeleted('competitor_places', ['id' => $placeId]);
    });

    it('consolidates English and variant Google province names into canonical database provinsi names', function () {
        Provinsi::factory()->create(['code' => '71', 'name' => 'Sulawesi Utara']);
        Provinsi::factory()->create(['code' => '94', 'name' => 'Papua Tengah']);
        Provinsi::factory()->create(['code' => '31', 'name' => 'Daerah Khusus Ibukota Jakarta']);
        Provinsi::factory()->create(['code' => '32', 'name' => 'Jawa Barat']);

        $competitor = Competitor::factory()->create(['name' => 'Nescafe']);

        // Pre-existing non-canonical rows (like legacy imports before normalization)
        $legacySulut = CompetitorPlace::factory()->create([
            'competitor_id' => $competitor->id,
            'google_place_id' => 'legacy-1',
            'provinsi_name' => 'North Sulawesi',
        ]);
        $legacyPapua = CompetitorPlace::factory()->create([
            'competitor_id' => $competitor->id,
            'google_place_id' => 'legacy-2',
            'provinsi_name' => 'Central Papua',
        ]);
        $legacyJakarta = CompetitorPlace::factory()->create([
            'competitor_id' => $competitor->id,
            'google_place_id' => 'legacy-3',
            'provinsi_name' => 'Jakarta',
        ]);

        // Consolidate existing rows via endpoint
        $this->postJson('/api/v1/modules/cmo/competitor-places/consolidate-provinces', [
            'competitor_id' => $competitor->id,
        ])->assertOk()
            ->assertJsonPath('meta.scanned', 3)
            ->assertJsonPath('meta.updated', 3);

        expect($legacySulut->fresh()->provinsi_name)->toBe('Sulawesi Utara');
        expect($legacyPapua->fresh()->provinsi_name)->toBe('Papua Tengah');
        expect($legacyJakarta->fresh()->provinsi_name)->toBe('Daerah Khusus Ibukota Jakarta');

        // Syncing new English province name canonicalizes automatically
        $this->postJson('/api/v1/modules/cmo/competitor-places/sync', [
            'competitor_id' => $competitor->id,
            'places' => [
                [
                    'google_place_id' => 'new-west-java',
                    'name' => 'Nescafe Bandung',
                    'provinsi_name' => 'West Java',
                ],
            ],
        ])->assertOk();

        expect(
            CompetitorPlace::query()->where('google_place_id', 'new-west-java')->value('provinsi_name')
        )->toBe('Jawa Barat');
    });

    it('filters CompetitorPlace results by Competitor master name across Nescafe, NESCAFE, and Nescafé (é) variants', function () {
        $competitor = Competitor::factory()->create(['name' => 'Nescafe']);

        // Legacy non-matching & accented rows already in DB
        CompetitorPlace::factory()->create([
            'competitor_id' => $competitor->id,
            'google_place_id' => 'keep-accent',
            'name' => 'Nescafé Corner Bali',
            'provinsi_name' => 'Bali',
        ]);
        $noise = CompetitorPlace::factory()->create([
            'competitor_id' => $competitor->id,
            'google_place_id' => 'drop-noise',
            'name' => 'N.A.C Coffee',
            'provinsi_name' => 'Aceh',
        ]);

        // Filtered query for competitor_id excludes N.A.C Coffee while keeping Nescafé
        $this->getJson("/api/v1/modules/cmo/competitor-places?competitor_id={$competitor->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.google_place_id', 'keep-accent');

        // Sync skips unrelated places and stores Nescafe / NESCAFE / Nescafé variants
        $syncRes = $this->postJson('/api/v1/modules/cmo/competitor-places/sync', [
            'competitor_id' => $competitor->id,
            'places' => [
                ['google_place_id' => 'ok-1', 'name' => 'Nescafe', 'provinsi_name' => 'Jawa Barat'],
                ['google_place_id' => 'ok-2', 'name' => 'NESCAFE RENON', 'provinsi_name' => 'Bali'],
                ['google_place_id' => 'ok-3', 'name' => 'Kedai Nescafé', 'provinsi_name' => 'DKI Jakarta'],
                ['google_place_id' => 'bad-1', 'name' => 'Nespresso Plaza Indonesia', 'provinsi_name' => 'DKI Jakarta'],
                ['google_place_id' => 'bad-2', 'name' => 'TOMORO COFFEE', 'provinsi_name' => 'DKI Jakarta'],
            ],
        ]);

        $syncRes->assertOk()
            ->assertJsonPath('meta.created', 3)
            ->assertJsonPath('meta.filtered_out', 2)
            ->assertJsonPath('meta.total', 4);

        expect(CompetitorPlace::query()->where('google_place_id', 'bad-1')->exists())->toBeFalse();
        expect(CompetitorPlace::query()->where('google_place_id', 'bad-2')->exists())->toBeFalse();

        // Prune cleans up legacy non-matching row
        $pruned = app(CompetitorPlaceService::class)->pruneNonMatchingPlaces($competitor->id);
        expect($pruned['pruned'])->toBe(1);
        $this->assertSoftDeleted('competitor_places', ['id' => $noise->id]);
    });
});
