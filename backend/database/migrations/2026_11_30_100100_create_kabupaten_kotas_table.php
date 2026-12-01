<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('kabupaten_kotas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('provinsi_id')
                ->constrained('provinsi')
                ->restrictOnDelete();
            $table->string('code', 10);
            $table->string('name', 100);
            $table->string('type', 20)->default('Kabupaten');
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs('CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END');

            $table->unique(['code', 'active_flag'], 'kabupaten_kotas_code_active_unique');
            $table->index(['provinsi_id', 'deleted_at', 'name', 'id'], 'kabupaten_kotas_prov_del_name_id_idx');
            $table->index(['deleted_at', 'name', 'id'], 'kabupaten_kotas_del_name_id_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('kabupaten_kotas');
    }
};
