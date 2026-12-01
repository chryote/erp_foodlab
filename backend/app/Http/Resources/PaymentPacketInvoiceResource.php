<?php

namespace App\Http\Resources;

use App\Models\PaymentPacketInvoice;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin PaymentPacketInvoice */
class PaymentPacketInvoiceResource extends JsonResource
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
            'order_id' => $this->order_id,
            'company_owner_id' => (int) $this->company_owner_id,
            'payment_packet_id' => (int) $this->payment_packet_id,
            'default_package_id' => (int) $this->default_package_id,
            'default_package_name' => $this->default_package_name,
            'default_package_price' => (float) $this->default_package_price,
            'additional_items_total' => (float) $this->additional_items_total,
            'expedition_delivery_fee' => (float) $this->expedition_delivery_fee,
            'payment_status' => $this->payment_status instanceof \BackedEnum ? $this->payment_status->value : $this->payment_status,
            'gross_amount' => (float) $this->gross_amount,
            'bank' => $this->bank,
            'va_number' => $this->va_number,
            'expires_at' => $this->expires_at?->toISOString(),
            'paid_at' => $this->paid_at?->toISOString(),
            'company_owner' => $this->whenLoaded('companyOwner', fn ($company) => $company !== null ? new CompanyResource($company) : null),
            'payment_packet' => $this->whenLoaded('paymentPacket', fn ($packet) => $packet !== null ? new PaymentPacketResource($packet) : null),
            'default_package' => $this->whenLoaded('defaultPackage', fn ($defaultPackage) => $defaultPackage !== null ? new DefaultPackageResource($defaultPackage) : null),
            'contract' => $this->when(
                $this->relationLoaded('paymentPacket') && $this->paymentPacket?->relationLoaded('contract'),
                fn () => $this->paymentPacket?->contract !== null
                    ? new PaymentPacketContractResource($this->paymentPacket->contract)
                    : null
            ),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
