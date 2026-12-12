<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->string('username', 150)->nullable()->after('name');
            $table->string('email')->nullable()->change();
        });

        $usedUsernames = [];
        $users = DB::table('users')->orderBy('id')->get(['id', 'name', 'email']);

        foreach ($users as $user) {
            $rawName = trim((string) ($user->name ?? ''));
            if ($rawName === '') {
                $rawName = trim((string) ($user->email ?? ''));
            }
            $normalized = preg_replace('/\s+/u', ' ', $rawName) ?? $rawName;
            $firstWord = preg_split('/\s+/u', $normalized, 2)[0] ?? '';
            $base = mb_strtolower($firstWord !== '' ? $firstWord : 'user', 'UTF-8');
            $base = mb_substr($base, 0, 120, 'UTF-8');

            $candidate = $base;
            $suffix = 2;
            while (isset($usedUsernames[$candidate])) {
                $candidate = $base.$suffix;
                $suffix++;
            }

            $usedUsernames[$candidate] = true;

            DB::table('users')
                ->where('id', $user->id)
                ->update(['username' => $candidate]);
        }

        Schema::table('users', function (Blueprint $table): void {
            $table->string('username', 150)->nullable(false)->change();
            $table->unique('username', 'users_username_unique');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropUnique('users_username_unique');
            $table->dropColumn('username');
            $table->string('email')->nullable(false)->change();
        });
    }
};
