<?php

use App\Enums\HolidaySource;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const ACTIVE_FLAG_EXPRESSION = 'CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END';

    public function up(): void
    {
        Schema::create('holidays', function (Blueprint $table) {
            $table->id();
            $table->date('holiday_date');
            $table->string('name', 150);
            $table->unsignedSmallInteger('year');
            $table->unsignedTinyInteger('month');
            $table->string('source', 30)->default(HolidaySource::MANUAL->value);
            $table->string('external_uid', 255)->nullable();
            $table->string('notes', 500)->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs(self::ACTIVE_FLAG_EXPRESSION);

            $table->unique(['holiday_date', 'active_flag'], 'holidays_date_active_unique');
            $table->index(['deleted_at', 'year', 'month', 'holiday_date', 'id'], 'holidays_del_year_month_date_id_idx');
            $table->index(['deleted_at', 'holiday_date', 'id'], 'holidays_del_date_id_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('holidays');
    }
};
