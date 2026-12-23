<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\CapitalCompany */
class CapitalCompanyResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'company_id' => (int) $this->company_id,
            'user_id' => $this->user_id !== null ? (int) $this->user_id : null,
            'stakeholder_name' => $this->stakeholder_name,
            'bank_name' => $this->bank_name,
            'bank_account_number' => $this->bank_account_number,
            'capital' => (float) $this->capital,
            'company' => $this->whenLoaded('company', fn ($company) => new CompanyResource($company)),
            'user' => $this->whenLoaded('user', fn ($user) => $user !== null ? new UserResource($user) : null),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
