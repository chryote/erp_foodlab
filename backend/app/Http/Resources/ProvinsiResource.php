<?php

namespace App\Http\Resources;

use App\Models\Provinsi;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Provinsi */
class ProvinsiResource extends JsonResource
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
            'code' => $this->code,
            'name' => $this->name,
            'shorthand' => $this->shorthand,
            'sum_population' => $this->sum_population !== null ? (int) $this->sum_population : null,
            'kabupaten_kotas' => KabupatenKotaResource::collection($this->whenLoaded('kabupatenKotas')),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
