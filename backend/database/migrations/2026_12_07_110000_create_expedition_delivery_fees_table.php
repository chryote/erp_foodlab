<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('expedition_delivery_fees', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('expedition_id');
            $table->unsignedBigInteger('provinsi_id');
            $table->unsignedBigInteger('kabupaten_kota_id')->nullable();
            $table->decimal('min_weight', 10, 2)->default('0.00');
            $table->decimal('max_weight', 10, 2)->nullable();
            $table->decimal('delivery_fee', 18, 2)->default('0.00');
            $table->string('estimasi', 50)->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs('CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END');

            $table->foreign('expedition_id', 'edf_expedition_id_foreign')
                ->references('id')
                ->on('expeditions')
                ->restrictOnDelete();
            $table->foreign('provinsi_id', 'edf_provinsi_id_foreign')
                ->references('id')
                ->on('provinsi')
                ->restrictOnDelete();
            $table->foreign('kabupaten_kota_id', 'edf_kabupaten_kota_id_foreign')
                ->references('id')
                ->on('kabupaten_kotas')
                ->restrictOnDelete();

            $table->unique(
                ['expedition_id', 'provinsi_id', 'kabupaten_kota_id', 'min_weight', 'max_weight', 'active_flag'],
                'edf_exp_prov_kab_min_max_active_unique'
            );
            $table->index(
                ['expedition_id', 'deleted_at', 'provinsi_id', 'kabupaten_kota_id'],
                'edf_exp_del_prov_kab_idx'
            );
            $table->index(
                ['deleted_at', 'provinsi_id', 'kabupaten_kota_id', 'id'],
                'edf_del_prov_kab_id_idx'
            );
            $table->index(
                ['expedition_id', 'deleted_at', 'min_weight', 'id'],
                'edf_exp_del_minw_id_idx'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('expedition_delivery_fees');
    }
};
