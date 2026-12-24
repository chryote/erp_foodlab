<?php

namespace App\Models;

use App\Enums\CapitalTransferMethod;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class CapitalCompanyTransfer extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'capital_company_transfers';

    protected $fillable = [
        'capital_company_id',
        'company_bank_account_id',
        'payment_method',
        'amount',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'capital_company_id' => 'integer',
            'company_bank_account_id' => 'integer',
            'payment_method' => CapitalTransferMethod::class,
            'amount' => 'float',
        ];
    }

    public function capitalCompany(): BelongsTo
    {
        return $this->belongsTo(CapitalCompany::class);
    }

    public function companyBankAccount(): BelongsTo
    {
        return $this->belongsTo(CompanyBankAccount::class);
    }
}
