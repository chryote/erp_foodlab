<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('capital_company_transfers', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('capital_company_id')
                ->constrained('capital_companies')
                ->restrictOnDelete();
            $table->foreignId('company_bank_account_id')
                ->nullable()
                ->constrained('company_bank_accounts')
                ->restrictOnDelete();
            $table->string('payment_method', 30);
            $table->decimal('amount', 18, 2);
            $table->string('notes', 500)->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['capital_company_id', 'deleted_at', 'id'], 'cct_capital_del_id_idx');
            $table->index(['company_bank_account_id', 'deleted_at', 'id'], 'cct_bank_del_id_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('capital_company_transfers');
    }
};
