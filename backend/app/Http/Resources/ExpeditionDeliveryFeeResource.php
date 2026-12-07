<?php

namespace App\Http\Resources;

use App\Models\ExpeditionDeliveryFee;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin ExpeditionDeliveryFee */
class ExpeditionDeliveryFeeResource extends JsonResource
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
            'expedition_id' => (int) $this->expedition_id,
            'provinsi_id' => (int) $this->provinsi_id,
            'kabupaten_kota_id' => $this->kabupaten_kota_id !== null ? (int) $this->kabupaten_kota_id : null,
            'min_weight' => (float) $this->min_weight,
            'max_weight' => $this->max_weight !== null ? (float) $this->max_weight : null,
            'delivery_fee' => (float) $this->delivery_fee,
            'estimasi' => $this->estimasi,
            'expedition' => $this->whenLoaded('expedition', fn ($expedition) => $expedition !== null ? new ExpeditionResource($expedition) : null),
            'provinsi' => $this->whenLoaded('provinsi', fn ($provinsi) => $provinsi !== null ? new ProvinsiResource($provinsi) : null),
            'kabupaten_kota' => $this->whenLoaded('kabupatenKota', fn ($kabupatenKota) => $kabupatenKota !== null ? new KabupatenKotaResource($kabupatenKota) : null),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
