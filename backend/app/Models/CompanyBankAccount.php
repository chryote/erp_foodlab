<?php

namespace App\Models;

use App\Enums\BankProvider;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class CompanyBankAccount extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'company_bank_accounts';

    protected $fillable = [
        'company_id',
        'bank_provider',
        'account_number',
    ];

    protected $hidden = [
        'active_flag',
    ];

    protected function casts(): array
    {
        return [
            'company_id' => 'integer',
            'bank_provider' => BankProvider::class,
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function capitalTransfers(): HasMany
    {
        return $this->hasMany(CapitalCompanyTransfer::class);
    }
}
