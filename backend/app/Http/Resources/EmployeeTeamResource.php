<?php

namespace App\Http\Resources;

use App\Models\EmployeeTeam;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin EmployeeTeam */
class EmployeeTeamResource extends JsonResource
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
            'company_id' => (int) $this->company_id,
            'name' => $this->name,
            'assignments_count' => $this->whenCounted('assignments'),
            'company' => $this->whenLoaded('company', fn ($company) => new CompanyResource($company)),
            'assignments' => EmployeeTeamAssignmentResource::collection($this->whenLoaded('assignments')),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
