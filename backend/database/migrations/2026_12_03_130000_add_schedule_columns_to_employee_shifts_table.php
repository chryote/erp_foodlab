<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('employee_shifts', function (Blueprint $table) {
            $table->json('work_days')->nullable()->after('is_overnight');
            $table->time('saturday_start_time')->nullable()->after('work_days');
            $table->time('saturday_end_time')->nullable()->after('saturday_start_time');
        });
    }

    public function down(): void
    {
        Schema::table('employee_shifts', function (Blueprint $table) {
            $table->dropColumn(['work_days', 'saturday_start_time', 'saturday_end_time']);
        });
    }
};
