<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('pos_attendance_logs')) {
            return;
        }

        Schema::create('pos_attendance_logs', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('company_id')
                ->constrained('companies')
                ->restrictOnDelete();
            $table->foreignId('employee_id')
                ->constrained('employees')
                ->restrictOnDelete();
            $table->unsignedBigInteger('pos_attendance_log_id');
            $table->unsignedBigInteger('pos_outlet_erp_id')->nullable();
            $table->date('attendance_date');
            $table->timestamp('checked_in_at');
            $table->timestamp('checked_out_at')->nullable();
            $table->string('verification_status', 30)->default('menunggu');
            $table->timestamps();

            $table->unique('pos_attendance_log_id', 'pos_attendance_logs_pos_id_unique');
            $table->index(['company_id', 'employee_id', 'attendance_date'], 'pos_attendance_logs_comp_emp_date_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pos_attendance_logs');
    }
};
