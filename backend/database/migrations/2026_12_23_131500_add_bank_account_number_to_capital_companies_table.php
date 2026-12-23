<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('capital_companies', function (Blueprint $table): void {
            $table->string('bank_account_number', 50)->nullable()->after('stakeholder_name');
        });
    }

    public function down(): void
    {
        Schema::table('capital_companies', function (Blueprint $table): void {
            $table->dropColumn('bank_account_number');
        });
    }
};
