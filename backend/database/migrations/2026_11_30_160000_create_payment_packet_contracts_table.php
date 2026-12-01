<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payment_packet_contracts', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('payment_packet_id');
            $table->unsignedBigInteger('payment_packet_contract_document_id')->nullable();
            $table->boolean('is_signed')->default(false);
            $table->timestamp('signed_at')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs('CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END');

            $table->foreign('payment_packet_id', 'ppc_payment_packet_id_foreign')
                ->references('id')
                ->on('payment_packets')
                ->restrictOnDelete();

            $table->unique(['payment_packet_id', 'active_flag'], 'ppc_packet_active_unique');
            $table->index(['payment_packet_id', 'deleted_at', 'id'], 'ppc_packet_del_id_idx');
            $table->index(['deleted_at', 'id'], 'ppc_del_id_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_packet_contracts');
    }
};
