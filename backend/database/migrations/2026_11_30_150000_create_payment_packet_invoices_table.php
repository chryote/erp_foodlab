<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payment_packet_invoices', function (Blueprint $table) {
            $table->id();
            $table->string('order_id', 100);
            $table->unsignedBigInteger('company_owner_id');
            $table->unsignedBigInteger('payment_packet_id');
            $table->unsignedBigInteger('default_package_id');
            $table->string('default_package_name', 150);
            $table->decimal('default_package_price', 18, 2)->default('0.00');
            $table->decimal('expedition_delivery_fee', 18, 2)->default('0.00');
            $table->string('payment_status', 30)->default('pending');
            $table->decimal('gross_amount', 18, 2)->default('0.00');
            $table->string('bank', 50)->nullable();
            $table->string('va_number', 100)->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs('CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END');

            $table->foreign('company_owner_id', 'payment_packet_invoices_company_owner_id_foreign')
                ->references('id')
                ->on('companies')
                ->restrictOnDelete();

            $table->foreign('payment_packet_id', 'payment_packet_invoices_payment_packet_id_foreign')
                ->references('id')
                ->on('payment_packets')
                ->restrictOnDelete();

            $table->foreign('default_package_id', 'payment_packet_invoices_default_package_id_foreign')
                ->references('id')
                ->on('default_packages')
                ->restrictOnDelete();

            $table->unique(['company_owner_id', 'order_id', 'active_flag'], 'ppi_owner_order_active_unique');
            $table->index(['company_owner_id', 'deleted_at', 'payment_status', 'id'], 'ppinv_owner_del_status_id_idx');
            $table->index(['company_owner_id', 'deleted_at', 'payment_packet_id', 'id'], 'ppinv_owner_del_packet_id_idx');
            $table->index(['deleted_at', 'created_at', 'id'], 'ppinv_del_created_id_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_packet_invoices');
    }
};
