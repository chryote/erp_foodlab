<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('kelurahans', function (Blueprint $table) {
            $table->id();
            $table->foreignId('kecamatan_id')
                ->constrained('kecamatans')
                ->restrictOnDelete();
            $table->string('code', 20);
            $table->string('name', 150);
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs('CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END');

            $table->unique(['code', 'active_flag'], 'kelurahans_code_active_unique');
            $table->index(['kecamatan_id', 'deleted_at', 'name', 'id'], 'kelurahans_kec_del_name_id_idx');
            $table->index(['deleted_at', 'name', 'id'], 'kelurahans_del_name_id_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('kelurahans');
    }
};
