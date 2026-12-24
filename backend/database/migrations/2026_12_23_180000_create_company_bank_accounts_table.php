<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('company_bank_accounts', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('company_id')
                ->constrained('companies')
                ->restrictOnDelete();
            $table->string('bank_provider', 100);
            $table->string('account_number', 50);
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs('CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END');

            $table->unique(
                ['company_id', 'bank_provider', 'account_number', 'active_flag'],
                'company_bank_accounts_company_provider_num_active_unique'
            );
            $table->index(['company_id', 'deleted_at', 'id'], 'cba_comp_del_id_idx');
            $table->index(['deleted_at', 'bank_provider', 'id'], 'cba_del_provider_id_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('company_bank_accounts');
    }
};
