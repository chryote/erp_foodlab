<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('expeditions', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('company_owner_id')->nullable();
            $table->string('name', 150);
            $table->decimal('delivery_fee', 18, 2)->default('0.00');
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs('CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END');

            $table->foreign('company_owner_id', 'expeditions_company_owner_id_foreign')
                ->references('id')
                ->on('companies')
                ->restrictOnDelete();

            $table->unique(['company_owner_id', 'name', 'active_flag'], 'expeditions_owner_name_active_unique');
            $table->index(['company_owner_id', 'deleted_at', 'name', 'id'], 'expeditions_owner_del_name_id_idx');
            $table->index(['deleted_at', 'name', 'id'], 'expeditions_del_name_id_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('expeditions');
    }
};
