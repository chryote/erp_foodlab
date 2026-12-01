<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payment_packet_contract_documents', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('payment_packet_contract_id');
            $table->string('document_type', 50);
            $table->string('file_url', 255);
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs('CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END');

            $table->foreign('payment_packet_contract_id', 'ppcd_contract_id_foreign')
                ->references('id')
                ->on('payment_packet_contracts')
                ->restrictOnDelete();

            $table->unique(
                ['payment_packet_contract_id', 'document_type', 'active_flag'],
                'ppcd_contract_type_active_unique'
            );
            $table->index(['payment_packet_contract_id', 'deleted_at', 'id'], 'ppcd_contract_del_id_idx');
            $table->index(['deleted_at', 'document_type', 'id'], 'ppcd_del_type_id_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_packet_contract_documents');
    }
};
