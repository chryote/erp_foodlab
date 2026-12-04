<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('employees', function (Blueprint $table): void {
            $table->foreignId('user_id')
                ->nullable()
                ->after('company_id')
                ->constrained('users')
                ->restrictOnDelete();

            $table->unique(['user_id', 'active_flag'], 'employees_user_active_unique');
        });
    }

    public function down(): void
    {
        Schema::table('employees', function (Blueprint $table): void {
            $table->dropForeign(['user_id']);
            $table->dropUnique('employees_user_active_unique');
            $table->dropColumn('user_id');
        });
    }
};
