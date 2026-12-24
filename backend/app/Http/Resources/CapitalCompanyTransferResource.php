<?php

namespace App\Http\Resources;

use App\Enums\CapitalTransferMethod;
use App\Models\CapitalCompanyTransfer;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin CapitalCompanyTransfer */
class CapitalCompanyTransferResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $method = $this->payment_method instanceof CapitalTransferMethod
            ? $this->payment_method->value
            : (string) $this->payment_method;

        return [
            'id' => (int) $this->id,
            'capital_company_id' => (int) $this->capital_company_id,
            'company_bank_account_id' => $this->company_bank_account_id !== null
                ? (int) $this->company_bank_account_id
                : null,
            'payment_method' => $method,
            'amount' => (float) $this->amount,
            'notes' => $this->notes,
            'capital_company' => $this->whenLoaded('capitalCompany', fn ($capitalCompany) => new CapitalCompanyResource($capitalCompany)),
            'company_bank_account' => $this->whenLoaded(
                'companyBankAccount',
                fn ($account) => $account !== null ? new CompanyBankAccountResource($account) : null
            ),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
