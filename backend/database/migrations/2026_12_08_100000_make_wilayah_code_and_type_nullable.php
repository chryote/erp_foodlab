<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('provinsi', function (Blueprint $table) {
            $table->string('code', 10)->nullable()->change();
        });

        Schema::table('kabupaten_kotas', function (Blueprint $table) {
            $table->string('code', 10)->nullable()->change();
            $table->string('type', 20)->nullable()->default(null)->change();
        });

        Schema::table('kecamatans', function (Blueprint $table) {
            $table->string('code', 15)->nullable()->change();
        });

        Schema::table('kelurahans', function (Blueprint $table) {
            $table->string('code', 20)->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('kelurahans', function (Blueprint $table) {
            $table->string('code', 20)->nullable(false)->change();
        });

        Schema::table('kecamatans', function (Blueprint $table) {
            $table->string('code', 15)->nullable(false)->change();
        });

        Schema::table('kabupaten_kotas', function (Blueprint $table) {
            $table->string('code', 10)->nullable(false)->change();
            $table->string('type', 20)->nullable(false)->default('Kabupaten')->change();
        });

        Schema::table('provinsi', function (Blueprint $table) {
            $table->string('code', 10)->nullable(false)->change();
        });
    }
};
