<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('competitors', function (Blueprint $table) {
            $table->id();
            $table->string('name', 150);
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs('CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END');

            $table->unique(['name', 'active_flag'], 'competitors_name_active_unique');
            $table->index(['deleted_at', 'name', 'id'], 'competitors_del_name_id_idx');
        });

        Schema::create('competitor_places', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('competitor_id');
            $table->string('google_place_id', 255);
            $table->string('name', 255);
            $table->string('address', 500)->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->decimal('rating', 3, 2)->nullable();
            $table->unsignedInteger('user_ratings_total')->nullable();
            $table->string('business_status', 64)->nullable();
            $table->string('price_level', 64)->nullable();
            $table->boolean('open_now')->nullable();
            $table->json('weekday_hours')->nullable();
            $table->string('plus_code', 100)->nullable();
            $table->json('types')->nullable();
            $table->string('maps_url', 500)->nullable();
            $table->string('provinsi_name', 150)->default('Belum diketahui');
            $table->string('kabupaten_name', 150)->default('Belum diketahui');
            $table->string('kecamatan_name', 150)->default('Belum diketahui');
            $table->string('kelurahan_name', 150)->default('Belum diketahui');
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs('CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END');

            $table->foreign('competitor_id', 'cp_competitor_id_foreign')
                ->references('id')
                ->on('competitors')
                ->restrictOnDelete();

            $table->unique(
                ['competitor_id', 'google_place_id', 'active_flag'],
                'cp_comp_google_active_unique'
            );
            $table->index(['competitor_id', 'deleted_at', 'id'], 'cp_comp_del_id_idx');
            $table->index(
                ['deleted_at', 'competitor_id', 'provinsi_name', 'id'],
                'cp_del_comp_prov_id_idx'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('competitor_places');
        Schema::dropIfExists('competitors');
    }
};
