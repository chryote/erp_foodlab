<?php

namespace App\Http\Resources;

use App\Models\PaymentPacketContract;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin PaymentPacketContract */
class PaymentPacketContractResource extends JsonResource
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
            'payment_packet_id' => (int) $this->payment_packet_id,
            'contract_code' => $this->contract_code,
            'payment_packet_contract_document_id' => $this->payment_packet_contract_document_id !== null
                ? (int) $this->payment_packet_contract_document_id
                : null,
            'is_signed' => (bool) $this->is_signed,
            'signed_at' => $this->signed_at?->toISOString(),
            'signing_path' => $this->signingPath(),
            'payment_packet' => $this->whenLoaded('paymentPacket', fn ($packet) => $packet !== null ? new PaymentPacketResource($packet) : null),
            'primary_document' => $this->whenLoaded('primaryDocument', fn ($doc) => $doc !== null ? new PaymentPacketContractDocumentResource($doc) : null),
            'documents' => $this->whenLoaded('documents', fn () => PaymentPacketContractDocumentResource::collection($this->documents)),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
