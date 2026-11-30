<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payment_packet_items', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('payment_packet_id');
            $table->unsignedBigInteger('item_id');
            $table->unsignedInteger('quantity')->default(1);
            $table->decimal('price', 18, 2)->default('0.00');
            $table->decimal('total', 18, 2)->default('0.00');
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs('CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END');

            $table->foreign('payment_packet_id', 'payment_packet_items_payment_packet_id_foreign')
                ->references('id')
                ->on('payment_packets')
                ->restrictOnDelete();

            $table->foreign('item_id', 'payment_packet_items_item_id_foreign')
                ->references('id')
                ->on('items')
                ->restrictOnDelete();

            $table->unique(['payment_packet_id', 'item_id', 'active_flag'], 'ppi_packet_item_active_unique');
            $table->index(['payment_packet_id', 'deleted_at', 'id'], 'ppi_packet_del_id_idx');
            $table->index(['item_id', 'deleted_at', 'id'], 'ppi_item_del_id_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_packet_items');
    }
};
