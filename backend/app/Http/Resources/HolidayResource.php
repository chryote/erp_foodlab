<?php

namespace App\Http\Resources;

use App\Enums\HolidaySource;
use App\Models\Holiday;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Holiday */
class HolidayResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $source = $this->source instanceof HolidaySource
            ? $this->source
            : HolidaySource::tryFrom((string) $this->source);

        return [
            'id' => (int) $this->id,
            'holiday_date' => $this->holiday_date?->format('Y-m-d'),
            'name' => $this->name,
            'year' => (int) $this->year,
            'month' => (int) $this->month,
            'source' => $source?->value ?? (string) $this->source,
            'source_label' => $source?->nama() ?? (string) $this->source,
            'external_uid' => $this->external_uid,
            'notes' => $this->notes,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
