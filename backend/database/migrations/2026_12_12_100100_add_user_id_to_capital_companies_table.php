<?php

use App\Models\User;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('capital_companies', function (Blueprint $table): void {
            $table->foreignId('user_id')
                ->nullable()
                ->after('company_id')
                ->constrained('users')
                ->restrictOnDelete();

            $table->index(['user_id', 'deleted_at'], 'capital_companies_user_deleted_idx');
        });

        $existingUsernames = DB::table('users')
            ->pluck('username')
            ->map(static fn ($u): string => mb_strtolower((string) $u, 'UTF-8'))
            ->flip()
            ->all();

        $staffRoleId = Schema::hasTable('roles')
            ? DB::table('roles')->where('name', 'staff')->where('guard_name', 'web')->value('id')
            : null;

        $stakeholders = DB::table('capital_companies')
            ->whereNull('deleted_at')
            ->whereNull('user_id')
            ->orderBy('id')
            ->get(['id', 'stakeholder_name']);

        $usersByStakeholderKey = [];
        $now = now();

        foreach ($stakeholders as $stakeholder) {
            $rawName = trim((string) ($stakeholder->stakeholder_name ?? ''));
            $normalized = preg_replace('/\s+/u', ' ', $rawName) ?? $rawName;
            if ($normalized === '') {
                continue;
            }

            $key = mb_strtolower($normalized, 'UTF-8');

            if (! isset($usersByStakeholderKey[$key])) {
                $firstWord = preg_split('/\s+/u', $normalized, 2)[0] ?? '';
                $base = mb_strtolower($firstWord !== '' ? $firstWord : 'user', 'UTF-8');
                $base = mb_substr($base, 0, 120, 'UTF-8');

                $candidate = $base;
                $suffix = 2;
                while (isset($existingUsernames[$candidate])) {
                    $candidate = $base.$suffix;
                    $suffix++;
                }
                $existingUsernames[$candidate] = true;

                $userId = DB::table('users')->insertGetId([
                    'name' => $normalized,
                    'username' => $candidate,
                    'email' => null,
                    'email_verified_at' => $now,
                    'password' => Hash::make(User::DEFAULT_EMPLOYEE_PASSWORD),
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);

                if ($staffRoleId !== null && Schema::hasTable('model_has_roles')) {
                    DB::table('model_has_roles')->insertOrIgnore([
                        'role_id' => $staffRoleId,
                        'model_type' => User::class,
                        'model_id' => $userId,
                    ]);
                }

                $usersByStakeholderKey[$key] = $userId;
            }

            DB::table('capital_companies')
                ->where('id', $stakeholder->id)
                ->update(['user_id' => $usersByStakeholderKey[$key]]);
        }
    }

    public function down(): void
    {
        Schema::table('capital_companies', function (Blueprint $table): void {
            $table->dropForeign(['user_id']);
            $table->dropIndex('capital_companies_user_deleted_idx');
            $table->dropColumn('user_id');
        });
    }
};
