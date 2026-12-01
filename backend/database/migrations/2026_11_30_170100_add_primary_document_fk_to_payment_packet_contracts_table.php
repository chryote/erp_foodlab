<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payment_packet_contracts', function (Blueprint $table) {
            $table->foreign('payment_packet_contract_document_id', 'ppc_primary_document_id_foreign')
                ->references('id')
                ->on('payment_packet_contract_documents')
                ->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('payment_packet_contracts', function (Blueprint $table) {
            $table->dropForeign(['payment_packet_contract_document_id']);
        });
    }
};
