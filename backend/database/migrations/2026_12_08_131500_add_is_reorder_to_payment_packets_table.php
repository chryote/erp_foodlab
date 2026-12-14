<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payment_packets', function (Blueprint $table) {
            $table->boolean('is_reorder')->default(false)->after('payment_type');
        });
    }

    public function down(): void
    {
        Schema::table('payment_packets', function (Blueprint $table) {
            $table->dropColumn('is_reorder');
        });
    }
};
