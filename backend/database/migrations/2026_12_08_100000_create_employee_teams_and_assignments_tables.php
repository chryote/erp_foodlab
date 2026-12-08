<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const ACTIVE_FLAG_EXPRESSION = 'CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END';

    public function up(): void
    {
        Schema::create('employee_teams', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->string('name', 150);
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs(self::ACTIVE_FLAG_EXPRESSION);

            $table->unique(['company_id', 'name', 'active_flag'], 'employee_teams_company_name_active_unique');
            $table->index(['company_id', 'deleted_at', 'name', 'id'], 'employee_teams_company_del_name_id_idx');
            $table->index(['deleted_at', 'name', 'id'], 'employee_teams_del_name_id_idx');
        });

        Schema::create('employee_team_assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('employee_team_id')->constrained('employee_teams')->restrictOnDelete();
            $table->foreignId('employee_id')->constrained('employees')->restrictOnDelete();
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs(self::ACTIVE_FLAG_EXPRESSION);

            $table->unique(['company_id', 'employee_id', 'active_flag'], 'eta_company_emp_active_unique');
            $table->index(['company_id', 'deleted_at', 'employee_team_id', 'id'], 'eta_company_del_team_id_idx');
            $table->index(['employee_team_id', 'deleted_at', 'id'], 'eta_team_del_id_idx');
            $table->index(['deleted_at', 'id'], 'eta_del_id_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('employee_team_assignments');
        Schema::dropIfExists('employee_teams');
    }
};
