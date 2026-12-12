<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('provinsi', function (Blueprint $table) {
            $table->string('shorthand', 50)->nullable()->after('name');
        });

        Schema::table('kabupaten_kotas', function (Blueprint $table) {
            $table->string('shorthand', 50)->nullable()->after('name');
        });

        Schema::table('kecamatans', function (Blueprint $table) {
            $table->string('shorthand', 50)->nullable()->after('name');
        });

        Schema::table('kelurahans', function (Blueprint $table) {
            $table->string('shorthand', 50)->nullable()->after('name');
        });
    }

    public function down(): void
    {
        Schema::table('kelurahans', function (Blueprint $table) {
            $table->dropColumn('shorthand');
        });

        Schema::table('kecamatans', function (Blueprint $table) {
            $table->dropColumn('shorthand');
        });

        Schema::table('kabupaten_kotas', function (Blueprint $table) {
            $table->dropColumn('shorthand');
        });

        Schema::table('provinsi', function (Blueprint $table) {
            $table->dropColumn('shorthand');
        });
    }
};
