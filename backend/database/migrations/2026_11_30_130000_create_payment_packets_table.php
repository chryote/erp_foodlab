<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payment_packets', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('company_owner_id');
            $table->unsignedBigInteger('default_package_id');
            $table->unsignedBigInteger('expedition_id')->nullable();
            $table->string('payment_type', 30);
            $table->string('nik', 16);
            $table->string('name', 150);
            $table->string('jenis_kelamin', 20);
            $table->string('phone_number', 30);
            $table->string('wa_number', 30)->nullable();
            $table->text('send_address');
            $table->unsignedBigInteger('provinsi_id');
            $table->unsignedBigInteger('kabupaten_kota_id');
            $table->unsignedBigInteger('kecamatan_id');
            $table->unsignedBigInteger('kelurahan_id');
            $table->string('latitude_longitude', 100)->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs('CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END');

            $table->foreign('company_owner_id', 'payment_packets_company_owner_id_foreign')
                ->references('id')
                ->on('companies')
                ->restrictOnDelete();

            $table->foreign('default_package_id', 'payment_packets_default_package_id_foreign')
                ->references('id')
                ->on('default_packages')
                ->restrictOnDelete();

            $table->foreign('expedition_id', 'payment_packets_expedition_id_foreign')
                ->references('id')
                ->on('expeditions')
                ->restrictOnDelete();

            $table->foreign('provinsi_id', 'payment_packets_provinsi_id_foreign')
                ->references('id')
                ->on('provinsi')
                ->restrictOnDelete();

            $table->foreign('kabupaten_kota_id', 'payment_packets_kabupaten_kota_id_foreign')
                ->references('id')
                ->on('kabupaten_kotas')
                ->restrictOnDelete();

            $table->foreign('kecamatan_id', 'payment_packets_kecamatan_id_foreign')
                ->references('id')
                ->on('kecamatans')
                ->restrictOnDelete();

            $table->foreign('kelurahan_id', 'payment_packets_kelurahan_id_foreign')
                ->references('id')
                ->on('kelurahans')
                ->restrictOnDelete();

            $table->index(['company_owner_id', 'deleted_at', 'id'], 'pp_owner_del_id_idx');
            $table->index(['company_owner_id', 'deleted_at', 'payment_type', 'id'], 'pp_owner_del_type_id_idx');
            $table->index(['company_owner_id', 'deleted_at', 'nik'], 'pp_owner_del_nik_idx');
            $table->index(['deleted_at', 'created_at', 'id'], 'pp_del_created_id_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_packets');
    }
};
