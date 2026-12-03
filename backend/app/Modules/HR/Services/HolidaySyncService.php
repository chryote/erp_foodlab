<?php

namespace App\Modules\HR\Services;

use App\Enums\HolidaySource;
use App\Models\Holiday;
use App\Support\InputNormalizer;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;

class HolidaySyncService
{
    private const MAX_EVENT_SPAN_DAYS = 30;

    public function __construct(
        protected HolidayService $holidayService,
    ) {}

    /**
     * Sync Indonesian national public holidays (excluding cuti bersama and observances)
     * for the given year using Google Calendar API v3 or the public iCal (.ics) feed.
     *
     * @return array{
     *     year: int,
     *     provider: string,
     *     fetched_count: int,
     *     created_count: int,
     *     updated_count: int,
     *     skipped_count: int,
     *     holidays: Collection<int, Holiday>
     * }
     */
    public function syncYear(int $year): array
    {
        $apiKey = trim((string) config('holidays.google_calendar_api_key', ''));

        if ($apiKey !== '') {
            $provider = 'google_calendar_api';
            $events = $this->fetchFromGoogleCalendarApi($year, $apiKey);
        } else {
            $provider = 'google_calendar_ics';
            $events = $this->fetchFromGoogleIcsFeed($year);
        }

        $createdCount = 0;
        $updatedCount = 0;
        $skippedCount = 0;

        DB::transaction(function () use (
            $events,
            &$createdCount,
            &$updatedCount,
            &$skippedCount
        ): void {
            if ($events === []) {
                return;
            }

            $dates = array_keys($events);
            $existingByDate = Holiday::query()
                ->whereNull('deleted_at')
                ->whereIn('holiday_date', $dates)
                ->lockForUpdate()
                ->get()
                ->keyBy(fn (Holiday $holiday): string => $holiday->holiday_date->format('Y-m-d'));

            foreach ($events as $date => $event) {
                /** @var Holiday|null $existing */
                $existing = $existingByDate->get($date);

                if ($existing !== null) {
                    $existingSource = $existing->source instanceof HolidaySource
                        ? $existing->source
                        : HolidaySource::tryFrom((string) $existing->source);

                    if ($existingSource === HolidaySource::MANUAL) {
                        $skippedCount++;

                        continue;
                    }

                    $needsUpdate = $existing->name !== $event['name']
                        || $existing->external_uid !== $event['external_uid'];

                    if ($needsUpdate) {
                        $existing->update([
                            'name' => $event['name'],
                            'external_uid' => $event['external_uid'],
                            'source' => HolidaySource::GOOGLE_CALENDAR->value,
                        ]);
                        $updatedCount++;
                    } else {
                        $skippedCount++;
                    }

                    continue;
                }

                $parsedDate = CarbonImmutable::createFromFormat('!Y-m-d', $date);
                if ($parsedDate === false) {
                    continue;
                }

                Holiday::query()->create([
                    'holiday_date' => $date,
                    'name' => $event['name'],
                    'year' => $parsedDate->year,
                    'month' => $parsedDate->month,
                    'source' => HolidaySource::GOOGLE_CALENDAR->value,
                    'external_uid' => $event['external_uid'],
                ]);
                $createdCount++;
            }
        });

        $this->holidayService->forgetListCache();

        $holidays = Holiday::query()
            ->where('year', $year)
            ->orderBy('holiday_date')
            ->orderBy('id')
            ->get();

        return [
            'year' => $year,
            'provider' => $provider,
            'fetched_count' => count($events),
            'created_count' => $createdCount,
            'updated_count' => $updatedCount,
            'skipped_count' => $skippedCount,
            'holidays' => $holidays,
        ];
    }

    /**
     * @return array<string, array{name: string, external_uid: string|null}>
     */
    private function fetchFromGoogleCalendarApi(int $year, string $apiKey): array
    {
        $calendarId = (string) config(
            'holidays.google_calendar_id',
            'id.indonesian#holiday@group.v.calendar.google.com'
        );
        $timeout = (int) config('holidays.timeout_seconds', 15);
        $url = sprintf(
            'https://www.googleapis.com/calendar/v3/calendars/%s/events',
            rawurlencode($calendarId)
        );

        try {
            $response = Http::timeout($timeout)->get($url, [
                'key' => $apiKey,
                'timeMin' => sprintf('%04d-01-01T00:00:00Z', $year),
                'timeMax' => sprintf('%04d-12-31T23:59:59Z', $year),
                'singleEvents' => 'true',
                'orderBy' => 'startTime',
                'maxResults' => 250,
            ]);
        } catch (\Throwable $exception) {
            throw ValidationException::withMessages([
                'sync' => ['Gagal terhubung ke Google Calendar API: '.$exception->getMessage()],
            ]);
        }

        if (! $response->successful()) {
            throw ValidationException::withMessages([
                'sync' => ['Google Calendar API mengembalikan status '.$response->status().'.'],
            ]);
        }

        $items = $response->json('items');
        if (! is_array($items)) {
            throw ValidationException::withMessages([
                'sync' => ['Format respons Google Calendar API tidak valid.'],
            ]);
        }

        $events = [];
        foreach ($items as $item) {
            if (! is_array($item)) {
                continue;
            }

            $summary = InputNormalizer::text((string) ($item['summary'] ?? '')) ?? '';
            $description = (string) ($item['description'] ?? '');
            $uid = isset($item['id']) ? InputNormalizer::nullableText((string) $item['id']) : null;
            $startRaw = (string) ($item['start']['date'] ?? $item['start']['dateTime'] ?? '');
            $endRaw = (string) ($item['end']['date'] ?? $item['end']['dateTime'] ?? '');

            $this->collectPublicHolidayDates(
                $events,
                $year,
                $summary,
                $description,
                $uid,
                $startRaw,
                $endRaw
            );
        }

        ksort($events);

        return $events;
    }

    /**
     * @return array<string, array{name: string, external_uid: string|null}>
     */
    private function fetchFromGoogleIcsFeed(int $year): array
    {
        $url = (string) config(
            'holidays.google_calendar_ics_url',
            'https://calendar.google.com/calendar/ical/id.indonesian%23holiday%40group.v.calendar.google.com/public/basic.ics'
        );
        $timeout = (int) config('holidays.timeout_seconds', 15);

        try {
            $response = Http::timeout($timeout)->get($url);
        } catch (\Throwable $exception) {
            throw ValidationException::withMessages([
                'sync' => ['Gagal mengunduh kalender Google Calendar (.ics): '.$exception->getMessage()],
            ]);
        }

        if (! $response->successful()) {
            throw ValidationException::withMessages([
                'sync' => ['Feed Google Calendar (.ics) mengembalikan status '.$response->status().'.'],
            ]);
        }

        $body = $response->body();
        if (! str_contains($body, 'BEGIN:VCALENDAR')) {
            throw ValidationException::withMessages([
                'sync' => ['Format kalender Google Calendar (.ics) tidak valid.'],
            ]);
        }

        return $this->parseIcsEvents($body, $year);
    }

    /**
     * @return array<string, array{name: string, external_uid: string|null}>
     */
    public function parseIcsEvents(string $icsContent, int $year): array
    {
        // RFC 5545 line unfolding (CRLF/LF followed by space or horizontal tab).
        $unfolded = preg_replace("/\r?\n[ \t]/", '', $icsContent) ?? $icsContent;
        $lines = preg_split("/\r?\n/", $unfolded) ?: [];

        $events = [];
        $inEvent = false;
        $current = [];

        foreach ($lines as $line) {
            $trimmed = trim($line);
            if ($trimmed === 'BEGIN:VEVENT') {
                $inEvent = true;
                $current = [];

                continue;
            }

            if ($trimmed === 'END:VEVENT') {
                if ($inEvent) {
                    $summary = InputNormalizer::text($this->unescapeIcsText((string) ($current['SUMMARY'] ?? ''))) ?? '';
                    $description = $this->unescapeIcsText((string) ($current['DESCRIPTION'] ?? ''));
                    $uid = isset($current['UID'])
                        ? InputNormalizer::nullableText((string) $current['UID'])
                        : null;
                    $startRaw = (string) ($current['DTSTART'] ?? '');
                    $endRaw = (string) ($current['DTEND'] ?? '');

                    $this->collectPublicHolidayDates(
                        $events,
                        $year,
                        $summary,
                        $description,
                        $uid,
                        $startRaw,
                        $endRaw
                    );
                }

                $inEvent = false;
                $current = [];

                continue;
            }

            if (! $inEvent || ! str_contains($line, ':')) {
                continue;
            }

            [$rawKey, $rawValue] = explode(':', $line, 2);
            $key = strtoupper(explode(';', $rawKey, 2)[0]);
            $current[$key] = $rawValue;
        }

        ksort($events);

        return $events;
    }

    /**
     * @param  array<string, array{name: string, external_uid: string|null}>  $events
     */
    private function collectPublicHolidayDates(
        array &$events,
        int $targetYear,
        string $summary,
        string $description,
        ?string $uid,
        string $startRaw,
        string $endRaw,
    ): void {
        if ($summary === '' || ! $this->isPublicHoliday($summary, $description)) {
            return;
        }

        $startDate = $this->parseEventDate($startRaw);
        if ($startDate === null) {
            return;
        }

        $endDate = $this->parseEventDate($endRaw);
        $spanDays = 1;
        if ($endDate !== null && $endDate->gt($startDate)) {
            $spanDays = min(self::MAX_EVENT_SPAN_DAYS, (int) $startDate->diffInDays($endDate));
        }

        $name = mb_substr($summary, 0, 150);

        for ($offset = 0; $offset < $spanDays; $offset++) {
            $day = $startDate->addDays($offset);
            if ($day->year !== $targetYear) {
                continue;
            }

            $key = $day->format('Y-m-d');
            if (! isset($events[$key])) {
                $events[$key] = [
                    'name' => $name,
                    'external_uid' => $uid !== null ? mb_substr($uid, 0, 255) : null,
                ];
            }
        }
    }

    private function isPublicHoliday(string $summary, string $description): bool
    {
        $combinedLower = strtolower($summary.' '.$description);

        if (
            str_contains($combinedLower, 'cuti bersama')
            || str_contains($combinedLower, 'joint holiday')
        ) {
            return false;
        }

        $descriptionLower = strtolower(trim($description));
        if (
            $descriptionLower !== ''
            && (str_contains($descriptionLower, 'observance') || str_contains($descriptionLower, 'peringatan'))
            && ! str_contains($descriptionLower, 'public holiday')
            && ! str_contains($descriptionLower, 'hari libur nasional')
        ) {
            return false;
        }

        return true;
    }

    private function parseEventDate(string $raw): ?CarbonImmutable
    {
        $trimmed = trim($raw);
        if ($trimmed === '') {
            return null;
        }

        if (preg_match('/^(\d{4})-(\d{2})-(\d{2})/', $trimmed, $matches) === 1) {
            $parsed = CarbonImmutable::createFromFormat('!Y-m-d', "{$matches[1]}-{$matches[2]}-{$matches[3]}");

            return $parsed !== false ? $parsed : null;
        }

        if (preg_match('/^(\d{4})(\d{2})(\d{2})/', $trimmed, $matches) === 1) {
            $parsed = CarbonImmutable::createFromFormat('!Y-m-d', "{$matches[1]}-{$matches[2]}-{$matches[3]}");

            return $parsed !== false ? $parsed : null;
        }

        return null;
    }

    private function unescapeIcsText(string $value): string
    {
        return str_replace(
            ['\\\\', '\\,', '\\;', '\\n', '\\N'],
            ['\\', ',', ';', ' ', ' '],
            $value
        );
    }
}
