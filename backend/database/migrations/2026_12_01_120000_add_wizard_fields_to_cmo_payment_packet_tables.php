<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payment_packets', function (Blueprint $table) {
            $table->string('email', 150)->nullable()->after('jenis_kelamin');
            $table->index(['company_owner_id', 'deleted_at', 'email'], 'pp_owner_del_email_idx');
        });

        Schema::table('payment_packet_items', function (Blueprint $table) {
            $table->boolean('is_addition')->default(false)->after('item_id');
            $table->dropUnique('ppi_packet_item_active_unique');
            $table->unique(
                ['payment_packet_id', 'item_id', 'is_addition', 'active_flag'],
                'ppi_packet_item_active_unique'
            );
            $table->index(['payment_packet_id', 'is_addition', 'deleted_at'], 'ppi_packet_add_del_idx');
        });

        Schema::table('payment_packet_invoices', function (Blueprint $table) {
            $table->decimal('additional_items_total', 18, 2)->default('0.00')->after('default_package_price');
        });
    }

    public function down(): void
    {
        Schema::table('payment_packet_invoices', function (Blueprint $table) {
            $table->dropColumn('additional_items_total');
        });

        Schema::table('payment_packet_items', function (Blueprint $table) {
            $table->dropIndex('ppi_packet_add_del_idx');
            $table->dropUnique('ppi_packet_item_active_unique');
            $table->unique(
                ['payment_packet_id', 'item_id', 'active_flag'],
                'ppi_packet_item_active_unique'
            );
            $table->dropColumn('is_addition');
        });

        Schema::table('payment_packets', function (Blueprint $table) {
            $table->dropIndex('pp_owner_del_email_idx');
            $table->dropColumn('email');
        });
    }
};
