<?php

namespace App\Http\Resources;

use App\Enums\BankProvider;
use App\Models\CompanyBankAccount;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin CompanyBankAccount */
class CompanyBankAccountResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $provider = $this->bank_provider instanceof BankProvider
            ? $this->bank_provider->value
            : (string) $this->bank_provider;

        return [
            'id' => (int) $this->id,
            'company_id' => (int) $this->company_id,
            'bank_provider' => $provider,
            'account_number' => $this->account_number,
            'company' => $this->whenLoaded('company', fn ($company) => new CompanyResource($company)),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
