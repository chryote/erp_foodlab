<?php

namespace App\Http\Resources;

use App\Enums\IslandGroup;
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
        $islandGroup = $this->island_group instanceof IslandGroup
            ? $this->island_group
            : ($this->island_group !== null ? IslandGroup::tryFrom((string) $this->island_group) : null);

        return [
            'id' => (int) $this->id,
            'code' => $this->code,
            'name' => $this->name,
            'shorthand' => $this->shorthand,
            'island_group' => $islandGroup?->value,
            'island_group_label' => $islandGroup?->nama(),
            'sum_population' => $this->sum_population !== null ? (int) $this->sum_population : null,
            'kabupaten_kotas' => KabupatenKotaResource::collection($this->whenLoaded('kabupatenKotas')),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
