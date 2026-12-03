<?php

use App\Enums\HolidaySource;
use App\Models\Holiday;
use App\Modules\HR\Services\HolidayService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

describe('Holiday HR module', function () {
    beforeEach(function () {
        Cache::flush();
        actingAsErpUser();
    });

    it('supports CRUD, QueryBuilder filtering/sorting, caching, and JsonResource structure', function () {
        $createRes = $this->postJson('/api/v1/modules/hr/holidays', [
            'holiday_date' => '2026-08-17',
            'name' => '  Hari   Kemerdekaan RI  ',
            'notes' => '  Libur nasional  ',
        ]);

        $createRes->assertCreated()
            ->assertJsonStructure([
                'data' => [
                    'id',
                    'holiday_date',
                    'name',
                    'year',
                    'month',
                    'source',
                    'source_label',
                    'external_uid',
                    'notes',
                    'created_at',
                    'updated_at',
                    'deleted_at',
                ],
            ])
            ->assertJsonMissingPath('data.active_flag')
            ->assertJsonPath('data.holiday_date', '2026-08-17')
            ->assertJsonPath('data.name', 'Hari Kemerdekaan RI')
            ->assertJsonPath('data.year', 2026)
            ->assertJsonPath('data.month', 8)
            ->assertJsonPath('data.source', HolidaySource::MANUAL->value)
            ->assertJsonPath('data.source_label', 'Input Manual')
            ->assertJsonPath('data.notes', 'Libur nasional');

        $augId = $createRes->json('data.id');

        $janHoliday = Holiday::factory()->create([
            'holiday_date' => '2026-01-01',
            'name' => 'Tahun Baru 2026',
            'source' => HolidaySource::GOOGLE_CALENDAR,
            'external_uid' => 'gcal-2026-01-01',
        ]);

        $nextYearHoliday = Holiday::factory()->create([
            'holiday_date' => '2027-01-01',
            'name' => 'Tahun Baru 2027',
            'source' => HolidaySource::MANUAL,
        ]);

        // Unfiltered list populates cache and defaults sort by holiday_date asc
        expect(Cache::has(HolidayService::CACHE_KEY_LIST))->toBeFalse();

        $this->getJson('/api/v1/modules/hr/holidays')
            ->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('meta.cache_key', HolidayService::CACHE_KEY_LIST)
            ->assertJsonPath('data.0.id', $janHoliday->id)
            ->assertJsonPath('data.1.id', $augId)
            ->assertJsonPath('data.2.id', $nextYearHoliday->id);

        expect(Cache::has(HolidayService::CACHE_KEY_LIST))->toBeTrue();

        // Filter by year, month, source, and search
        $this->getJson('/api/v1/modules/hr/holidays?year=2026&month=8')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $augId);

        $this->getJson('/api/v1/modules/hr/holidays?filter[year]=2026&filter[source]=google_calendar')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $janHoliday->id);

        $this->getJson('/api/v1/modules/hr/holidays?filter[search]=Kemerdekaan')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $augId);

        // SQL wildcards in search are escaped safely
        $this->getJson('/api/v1/modules/hr/holidays?filter[search]=%25')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        // Show single item
        $this->getJson("/api/v1/modules/hr/holidays/{$augId}")
            ->assertOk()
            ->assertJsonPath('data.id', $augId)
            ->assertJsonPath('data.name', 'Hari Kemerdekaan RI');

        // Update via PUT clears cache
        $this->putJson("/api/v1/modules/hr/holidays/{$augId}", [
            'holiday_date' => '2026-08-18',
            'name' => 'Hari Kemerdekaan RI (Revisi)',
            'notes' => 'Diubah HR',
        ])->assertOk()
            ->assertJsonPath('data.holiday_date', '2026-08-18')
            ->assertJsonPath('data.year', 2026)
            ->assertJsonPath('data.month', 8)
            ->assertJsonPath('data.name', 'Hari Kemerdekaan RI (Revisi)');

        expect(Cache::has(HolidayService::CACHE_KEY_LIST))->toBeFalse();

        // Partial PATCH updates name without requiring holiday_date, switches synced entry to manual
        $this->patchJson("/api/v1/modules/hr/holidays/{$janHoliday->id}", [
            'name' => 'Tahun Baru Masehi 2026',
        ])->assertOk()
            ->assertJsonPath('data.holiday_date', '2026-01-01')
            ->assertJsonPath('data.name', 'Tahun Baru Masehi 2026')
            ->assertJsonPath('data.source', HolidaySource::MANUAL->value);

        // Soft delete
        $this->deleteJson("/api/v1/modules/hr/holidays/{$augId}")
            ->assertOk()
            ->assertJsonStructure(['message']);

        $this->assertSoftDeleted('holidays', ['id' => $augId]);
        $this->getJson("/api/v1/modules/hr/holidays/{$augId}")->assertNotFound();
    });

    it('rejects duplicate active holiday dates with 422 and allows re-create after soft delete', function () {
        $created = $this->postJson('/api/v1/modules/hr/holidays', [
            'holiday_date' => '2026-05-01',
            'name' => 'Hari Buruh Internasional',
        ])->assertCreated();

        $holidayId = $created->json('data.id');

        $this->postJson('/api/v1/modules/hr/holidays', [
            'holiday_date' => '2026-05-01',
            'name' => 'Hari Buruh Duplikat',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['holiday_date']);

        $this->deleteJson("/api/v1/modules/hr/holidays/{$holidayId}")->assertOk();

        // Can re-create same date after soft delete
        $this->postJson('/api/v1/modules/hr/holidays', [
            'holiday_date' => '2026-05-01',
            'name' => 'Hari Buruh Internasional',
        ])->assertCreated();
    });

    it('syncs Indonesian public holidays from Google Calendar public ICS feed while excluding cuti bersama and observances', function () {
        config()->set('holidays.google_calendar_api_key', '');
        config()->set('holidays.google_calendar_ics_url', 'https://calendar.google.com/calendar/ical/test/basic.ics');

        // Pre-existing manual holiday should be preserved (not overwritten by sync)
        Holiday::factory()->create([
            'holiday_date' => '2026-01-01',
            'name' => 'Tahun Baru (Custom HR)',
            'source' => HolidaySource::MANUAL,
        ]);

        // Pre-existing google_calendar holiday should be updated if remote name changed
        Holiday::factory()->create([
            'holiday_date' => '2026-08-17',
            'name' => 'Hari Kemerdekaan Lama',
            'source' => HolidaySource::GOOGLE_CALENDAR,
            'external_uid' => 'old-uid',
        ]);

        $icsBody = implode("\r\n", [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'BEGIN:VEVENT',
            'UID:id-2026-01-01@google.com',
            'DTSTART;VALUE=DATE:20260101',
            'DTEND;VALUE=DATE:20260102',
            'SUMMARY:Tahun Baru 2026 Masehi',
            'DESCRIPTION:Hari libur nasional',
            'END:VEVENT',
            'BEGIN:VEVENT',
            'UID:id-2026-03-20@google.com',
            'DTSTART;VALUE=DATE:20260320',
            'DTEND;VALUE=DATE:20260321',
            'SUMMARY:Cuti Bersama Hari Raya Idulfitri',
            'DESCRIPTION:Hari libur nasional',
            'END:VEVENT',
            'BEGIN:VEVENT',
            'UID:id-2026-03-21@google.com',
            'DTSTART;VALUE=DATE:20260321',
            'DTEND;VALUE=DATE:20260323',
            'SUMMARY:Hari Raya Idulfitri 1447 Hijriah',
            'DESCRIPTION:Hari libur nasional',
            'END:VEVENT',
            'BEGIN:VEVENT',
            'UID:id-2026-04-21@google.com',
            'DTSTART;VALUE=DATE:20260421',
            'DTEND;VALUE=DATE:20260422',
            'SUMMARY:Hari Kartini',
            'DESCRIPTION:Observance',
            'END:VEVENT',
            'BEGIN:VEVENT',
            'UID:id-2026-08-17@google.com',
            'DTSTART;VALUE=DATE:20260817',
            'DTEND;VALUE=DATE:20260818',
            'SUMMARY:Hari Kemerdekaan Republik Indonesia',
            'DESCRIPTION:Public holiday',
            'END:VEVENT',
            'BEGIN:VEVENT',
            'UID:id-2027-01-01@google.com',
            'DTSTART;VALUE=DATE:20270101',
            'DTEND;VALUE=DATE:20270102',
            'SUMMARY:Tahun Baru 2027',
            'DESCRIPTION:Hari libur nasional',
            'END:VEVENT',
            'END:VCALENDAR',
        ]);

        Http::fake([
            'https://calendar.google.com/calendar/ical/test/basic.ics' => Http::response($icsBody, 200),
        ]);

        $syncRes = $this->postJson('/api/v1/modules/hr/holidays/sync', [
            'year' => 2026,
        ]);

        $syncRes->assertOk()
            ->assertJsonPath('data.year', 2026)
            ->assertJsonPath('data.provider', 'google_calendar_ics')
            ->assertJsonPath('data.fetched_count', 4) // 01-01, 03-21, 03-22, 08-17
            ->assertJsonPath('data.created_count', 2) // 03-21, 03-22
            ->assertJsonPath('data.updated_count', 1) // 08-17
            ->assertJsonPath('data.skipped_count', 1); // 01-01 manual preserved

        // Manual entry preserved
        $this->assertDatabaseHas('holidays', [
            'holiday_date' => '2026-01-01',
            'name' => 'Tahun Baru (Custom HR)',
            'source' => HolidaySource::MANUAL->value,
        ]);

        // Multi-day public holiday imported
        $this->assertDatabaseHas('holidays', [
            'holiday_date' => '2026-03-21',
            'name' => 'Hari Raya Idulfitri 1447 Hijriah',
            'source' => HolidaySource::GOOGLE_CALENDAR->value,
        ]);
        $this->assertDatabaseHas('holidays', [
            'holiday_date' => '2026-03-22',
            'name' => 'Hari Raya Idulfitri 1447 Hijriah',
            'source' => HolidaySource::GOOGLE_CALENDAR->value,
        ]);

        // Cuti Bersama, Observance, and 2027 entry excluded
        expect(Holiday::query()->whereDate('holiday_date', '2026-03-20')->exists())->toBeFalse();
        expect(Holiday::query()->whereDate('holiday_date', '2026-04-21')->exists())->toBeFalse();
        expect(Holiday::query()->where('year', 2027)->exists())->toBeFalse();

        // Re-sync is idempotent
        $reSyncRes = $this->postJson('/api/v1/modules/hr/holidays/sync', [
            'year' => 2026,
        ]);

        $reSyncRes->assertOk()
            ->assertJsonPath('data.created_count', 0)
            ->assertJsonPath('data.updated_count', 0)
            ->assertJsonPath('data.skipped_count', 4);
    });

    it('syncs Indonesian public holidays via Google Calendar API v3 when an API key is configured and handles errors cleanly', function () {
        config()->set('holidays.google_calendar_api_key', 'fake-gcp-key');
        config()->set('holidays.google_calendar_id', 'id.indonesian#holiday@group.v.calendar.google.com');

        Http::fake([
            'https://www.googleapis.com/calendar/v3/calendars/*' => Http::response([
                'items' => [
                    [
                        'id' => 'evt-natal',
                        'summary' => 'Hari Raya Natal',
                        'description' => 'Public holiday',
                        'start' => ['date' => '2026-12-25'],
                        'end' => ['date' => '2026-12-26'],
                    ],
                    [
                        'id' => 'evt-cuti-natal',
                        'summary' => 'Cuti Bersama Natal',
                        'description' => 'Joint holiday',
                        'start' => ['date' => '2026-12-24'],
                        'end' => ['date' => '2026-12-25'],
                    ],
                ],
            ], 200),
        ]);

        $this->postJson('/api/v1/modules/hr/holidays/sync', ['year' => 2026])
            ->assertOk()
            ->assertJsonPath('data.provider', 'google_calendar_api')
            ->assertJsonPath('data.fetched_count', 1)
            ->assertJsonPath('data.created_count', 1);

        expect(Holiday::query()->whereDate('holiday_date', '2026-12-25')->exists())->toBeTrue();
        expect(Holiday::query()->whereDate('holiday_date', '2026-12-24')->exists())->toBeFalse();
    });

    it('returns 422 validation errors when Google Calendar sync fails or year is out of bounds', function () {
        config()->set('holidays.google_calendar_api_key', 'fake-gcp-key');
        config()->set('holidays.google_calendar_id', 'id.indonesian#holiday@group.v.calendar.google.com');

        Http::fake([
            'https://www.googleapis.com/calendar/v3/calendars/*' => Http::response(['error' => 'forbidden'], 403),
        ]);

        $this->postJson('/api/v1/modules/hr/holidays/sync', ['year' => 2026])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['sync']);

        // Invalid sync year fails validation
        $this->postJson('/api/v1/modules/hr/holidays/sync', ['year' => 1999])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['year']);
    });
});
