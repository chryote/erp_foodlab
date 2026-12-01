<?php

namespace App\Http\Resources;

use App\Models\PaymentPacketItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin PaymentPacketItem */
class PaymentPacketItemResource extends JsonResource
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
            'item_id' => (int) $this->item_id,
            'is_addition' => (bool) $this->is_addition,
            'quantity' => (int) $this->quantity,
            'price' => (float) $this->price,
            'total' => (float) $this->total,
            'payment_packet' => $this->whenLoaded('paymentPacket', fn ($packet) => $packet !== null ? new PaymentPacketResource($packet) : null),
            'item' => $this->whenLoaded('item', fn ($item) => $item !== null ? new ItemResource($item) : null),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
