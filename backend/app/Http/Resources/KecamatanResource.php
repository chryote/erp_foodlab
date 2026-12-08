<?php

namespace App\Http\Resources;

use App\Models\Kecamatan;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Kecamatan */
class KecamatanResource extends JsonResource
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
            'kabupaten_kota_id' => (int) $this->kabupaten_kota_id,
            'code' => $this->code,
            'name' => $this->name,
            'shorthand' => $this->shorthand,
            'sum_population' => $this->sum_population !== null ? (int) $this->sum_population : null,
            'kabupaten_kota' => $this->whenLoaded('kabupatenKota', fn ($kabupaten) => $kabupaten !== null ? new KabupatenKotaResource($kabupaten) : null),
            'kelurahans' => KelurahanResource::collection($this->whenLoaded('kelurahans')),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
