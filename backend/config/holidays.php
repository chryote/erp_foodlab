<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Google Calendar Public Holiday Sync Configuration
    |--------------------------------------------------------------------------
    |
    | Fetches Indonesian national public holidays ("Hari Libur Nasional")
    | while excluding "Cuti Bersama" and non-holiday observances. When an
    | API key is configured, Google Calendar API v3 is used; otherwise the
    | public Google Calendar iCal (.ics) feed is used as fallback.
    |
    */
    'google_calendar_api_key' => env('GOOGLE_CALENDAR_API_KEY'),

    'google_calendar_id' => env(
        'HOLIDAYS_GOOGLE_CALENDAR_ID',
        'id.indonesian#holiday@group.v.calendar.google.com'
    ),

    'google_calendar_ics_url' => env(
        'HOLIDAYS_GOOGLE_ICS_URL',
        'https://calendar.google.com/calendar/ical/id.indonesian%23holiday%40group.v.calendar.google.com/public/basic.ics'
    ),

    'timeout_seconds' => max(1, (int) env('HOLIDAYS_TIMEOUT_SECONDS', 15)),
];
