<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class CapitalCompany extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'capital_companies';

    protected $fillable = [
        'company_id',
        'user_id',
        'stakeholder_name',
        'bank_name',
        'bank_account_number',
        'capital',
    ];

    protected $hidden = [
        'active_flag',
    ];

    protected $casts = [
        'company_id' => 'integer',
        'user_id' => 'integer',
        'capital' => 'float',
    ];

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function transfers(): HasMany
    {
        return $this->hasMany(CapitalCompanyTransfer::class);
    }
}
