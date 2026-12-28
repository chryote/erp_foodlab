<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('pos:sync-master-data')
    ->everyFifteenMinutes()
    ->when(fn (): bool => (bool) config('pos_sync.enabled') && filled(config('pos_sync.secret')))
    ->withoutOverlapping();
