<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('outlets')) {
            return;
        }

        Schema::table('outlets', function (Blueprint $table): void {
            if (! Schema::hasColumn('outlets', 'area')) {
                $table->string('area', 100)->nullable()->after('address');
            }
            if (! Schema::hasColumn('outlets', 'city_id')) {
                $table->foreignId('city_id')
                    ->nullable()
                    ->after('area')
                    ->constrained('kabupaten_kotas')
                    ->restrictOnDelete();
                $table->index('city_id', 'outlets_city_id_index');
            }
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('outlets')) {
            return;
        }

        Schema::table('outlets', function (Blueprint $table): void {
            if (Schema::hasColumn('outlets', 'city_id')) {
                $table->dropForeign(['city_id']);
                $table->dropIndex('outlets_city_id_index');
                $table->dropColumn('city_id');
            }
            if (Schema::hasColumn('outlets', 'area')) {
                $table->dropColumn('area');
            }
        });
    }
};
