<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('provinsi', function (Blueprint $table) {
            $table->id();
            $table->string('code', 10);
            $table->string('name', 100);
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs('CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END');

            $table->unique(['code', 'active_flag'], 'provinsi_code_active_unique');
            $table->index(['deleted_at', 'name', 'id'], 'provinsi_del_name_id_idx');
            $table->index(['deleted_at', 'code', 'id'], 'provinsi_del_code_id_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('provinsi');
    }
};
