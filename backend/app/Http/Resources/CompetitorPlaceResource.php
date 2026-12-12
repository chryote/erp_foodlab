<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\CompetitorPlace */
class CompetitorPlaceResource extends JsonResource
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
            'competitor_id' => (int) $this->competitor_id,
            'google_place_id' => $this->google_place_id,
            'name' => $this->name,
            'address' => $this->address,
            'latitude' => $this->latitude !== null ? (float) $this->latitude : null,
            'longitude' => $this->longitude !== null ? (float) $this->longitude : null,
            'rating' => $this->rating !== null ? (float) $this->rating : null,
            'user_ratings_total' => $this->user_ratings_total !== null ? (int) $this->user_ratings_total : null,
            'business_status' => $this->business_status,
            'price_level' => $this->price_level,
            'open_now' => $this->open_now !== null ? (bool) $this->open_now : null,
            'weekday_hours' => $this->weekday_hours ?? [],
            'plus_code' => $this->plus_code,
            'types' => $this->types ?? [],
            'maps_url' => $this->maps_url,
            'provinsi_name' => $this->provinsi_name,
            'kabupaten_name' => $this->kabupaten_name,
            'kecamatan_name' => $this->kecamatan_name,
            'kelurahan_name' => $this->kelurahan_name,
            'competitor' => $this->whenLoaded(
                'competitor',
                fn ($competitor) => new CompetitorResource($competitor)
            ),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
