<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payment_packets', function (Blueprint $table): void {
            $table->text('outlet_address')->nullable()->after('send_address');
        });
    }

    public function down(): void
    {
        Schema::table('payment_packets', function (Blueprint $table): void {
            $table->dropColumn('outlet_address');
        });
    }
};
