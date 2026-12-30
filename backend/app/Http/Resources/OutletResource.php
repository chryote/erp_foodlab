<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Outlet */
class OutletResource extends JsonResource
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
            'code' => $this->code,
            'name' => $this->name,
            'address' => $this->address,
            'area' => $this->area,
            'city_id' => $this->city_id !== null ? (int) $this->city_id : null,
            'is_active' => (bool) $this->is_active,
            'company' => $this->whenLoaded('company', fn ($company) => $company !== null ? new CompanyResource($company) : null),
            'city' => $this->whenLoaded('city', fn ($city) => $city !== null ? new KabupatenKotaResource($city) : null),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
