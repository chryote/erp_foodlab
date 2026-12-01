<?php

namespace App\Http\Resources;

use App\Models\PaymentPacketContractDocument;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin PaymentPacketContractDocument */
class PaymentPacketContractDocumentResource extends JsonResource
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
            'payment_packet_contract_id' => (int) $this->payment_packet_contract_id,
            'document_type' => $this->document_type instanceof \BackedEnum ? $this->document_type->value : $this->document_type,
            'file_url' => $this->file_url,
            'contract' => $this->whenLoaded('contract', fn ($contract) => $contract !== null ? new PaymentPacketContractResource($contract) : null),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
