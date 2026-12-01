<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('kecamatans', function (Blueprint $table) {
            $table->id();
            $table->foreignId('kabupaten_kota_id')
                ->constrained('kabupaten_kotas')
                ->restrictOnDelete();
            $table->string('code', 15);
            $table->string('name', 100);
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs('CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END');

            $table->unique(['code', 'active_flag'], 'kecamatans_code_active_unique');
            $table->index(['kabupaten_kota_id', 'deleted_at', 'name', 'id'], 'kecamatans_kab_del_name_id_idx');
            $table->index(['deleted_at', 'name', 'id'], 'kecamatans_del_name_id_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('kecamatans');
    }
};
