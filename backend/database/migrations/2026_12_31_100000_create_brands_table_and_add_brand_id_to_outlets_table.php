<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('brands')) {
            Schema::create('brands', function (Blueprint $table): void {
                $table->id();
                $table->string('name', 150);
                $table->timestamps();
                $table->softDeletes();
                $table->unsignedTinyInteger('active_flag')
                    ->nullable()
                    ->virtualAs('CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END');

                $table->unique(['name', 'active_flag'], 'brands_name_active_unique');
                $table->index(['deleted_at', 'name', 'id'], 'brands_del_name_id_idx');
            });
        }

        if (Schema::hasTable('outlets') && ! Schema::hasColumn('outlets', 'brand_id')) {
            Schema::table('outlets', function (Blueprint $table): void {
                $table->foreignId('brand_id')
                    ->nullable()
                    ->after('company_id')
                    ->constrained('brands')
                    ->restrictOnDelete();
                $table->index('brand_id', 'outlets_brand_id_index');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('outlets') && Schema::hasColumn('outlets', 'brand_id')) {
            Schema::table('outlets', function (Blueprint $table): void {
                $table->dropForeign(['brand_id']);
                $table->dropIndex('outlets_brand_id_index');
                $table->dropColumn('brand_id');
            });
        }

        Schema::dropIfExists('brands');
    }
};
