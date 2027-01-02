<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PosAttendanceLog extends Model
{
    protected $table = 'pos_attendance_logs';

    protected $fillable = [
        'company_id',
        'employee_id',
        'pos_attendance_log_id',
        'pos_outlet_erp_id',
        'attendance_date',
        'checked_in_at',
        'checked_out_at',
        'verification_status',
    ];

    protected function casts(): array
    {
        return [
            'company_id' => 'integer',
            'employee_id' => 'integer',
            'pos_attendance_log_id' => 'integer',
            'pos_outlet_erp_id' => 'integer',
            'attendance_date' => 'date:Y-m-d',
            'checked_in_at' => 'datetime',
            'checked_out_at' => 'datetime',
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }
}
