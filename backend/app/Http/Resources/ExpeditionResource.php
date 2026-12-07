<?php

namespace App\Http\Resources;

use App\Models\Expedition;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Expedition */
class ExpeditionResource extends JsonResource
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
            'company_owner_id' => $this->company_owner_id !== null ? (int) $this->company_owner_id : null,
            'name' => $this->name,
            /** @deprecated Use delivery_fees / expedition_delivery_fees instead. */
            'delivery_fee' => (float) $this->delivery_fee,
            'company_owner' => $this->whenLoaded('companyOwner', fn ($company) => $company !== null ? new CompanyResource($company) : null),
            'delivery_fees' => $this->whenLoaded('deliveryFees', fn () => ExpeditionDeliveryFeeResource::collection($this->deliveryFees)),
            'payment_packets' => $this->whenLoaded('paymentPackets', function () {
                $resourceClass = 'App\\Http\\Resources\\PaymentPacketResource';

                return class_exists($resourceClass)
                    ? $resourceClass::collection($this->paymentPackets)
                    : $this->paymentPackets;
            }),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
