<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('outlets')) {
            return;
        }

        Schema::create('outlets', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('company_id')
                ->constrained('companies')
                ->restrictOnDelete();
            $table->string('code', 50)->nullable();
            $table->string('name', 150);
            $table->string('address', 255)->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs('CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END');

            $table->unique(['name', 'active_flag'], 'outlets_name_active_unique');
            $table->unique(['code', 'active_flag'], 'outlets_code_active_unique');
            $table->index(['company_id', 'deleted_at', 'name', 'id'], 'outlets_comp_del_name_id_idx');
            $table->index(['deleted_at', 'name', 'id'], 'outlets_del_name_id_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('outlets');
    }
};
