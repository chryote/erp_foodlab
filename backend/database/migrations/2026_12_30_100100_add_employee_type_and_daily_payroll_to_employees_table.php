<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('employees')) {
            return;
        }

        Schema::table('employees', function (Blueprint $table): void {
            if (! Schema::hasColumn('employees', 'employee_type')) {
                $table->string('employee_type', 20)->default('office')->after('company_id');
                $table->index(['company_id', 'deleted_at', 'employee_type', 'name', 'id'], 'employees_comp_del_type_name_id_idx');
            }
            if (! Schema::hasColumn('employees', 'daily_payroll_amount')) {
                $table->decimal('daily_payroll_amount', 18, 2)->nullable()->after('is_full_attendance');
            }
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('employees')) {
            return;
        }

        Schema::table('employees', function (Blueprint $table): void {
            if (Schema::hasColumn('employees', 'daily_payroll_amount')) {
                $table->dropColumn('daily_payroll_amount');
            }
            if (Schema::hasColumn('employees', 'employee_type')) {
                $table->dropIndex('employees_comp_del_type_name_id_idx');
                $table->dropColumn('employee_type');
            }
        });
    }
};
