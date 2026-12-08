<?php

namespace App\Http\Resources;

use App\Models\KabupatenKota;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin KabupatenKota */
class KabupatenKotaResource extends JsonResource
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
            'provinsi_id' => (int) $this->provinsi_id,
            'code' => $this->code,
            'name' => $this->name,
            'shorthand' => $this->shorthand,
            'type' => $this->type instanceof \BackedEnum ? $this->type->value : $this->type,
            'sum_population' => $this->sum_population !== null ? (int) $this->sum_population : null,
            'provinsi' => $this->whenLoaded('provinsi', fn ($provinsi) => $provinsi !== null ? new ProvinsiResource($provinsi) : null),
            'kecamatans' => KecamatanResource::collection($this->whenLoaded('kecamatans')),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
