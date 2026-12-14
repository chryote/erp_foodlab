<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('role_has_companies', function (Blueprint $table): void {
            $table->foreignId('role_id')
                ->constrained('roles')
                ->cascadeOnDelete();
            $table->foreignId('company_id')
                ->constrained('companies')
                ->restrictOnDelete();

            $table->primary(['role_id', 'company_id']);
            $table->index('company_id', 'role_has_companies_company_id_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('role_has_companies');
    }
};
