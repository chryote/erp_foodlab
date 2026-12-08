<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class EmployeeTeamAssignment extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'employee_team_assignments';

    protected $fillable = [
        'company_id',
        'employee_team_id',
        'employee_id',
    ];

    protected $hidden = [
        'active_flag',
    ];

    protected function casts(): array
    {
        return [
            'company_id' => 'integer',
            'employee_team_id' => 'integer',
            'employee_id' => 'integer',
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function employeeTeam(): BelongsTo
    {
        return $this->belongsTo(EmployeeTeam::class);
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }
}
