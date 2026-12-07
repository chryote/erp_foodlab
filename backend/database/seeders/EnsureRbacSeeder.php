<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class EnsureRbacSeeder extends Seeder
{
    public function run(): void
    {
        PermissionSeeder::ensureDefaults();
    }
}
