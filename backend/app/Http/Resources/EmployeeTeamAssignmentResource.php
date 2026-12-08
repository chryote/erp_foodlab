<?php

namespace App\Http\Resources;

use App\Models\EmployeeTeamAssignment;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin EmployeeTeamAssignment */
class EmployeeTeamAssignmentResource extends JsonResource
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
            'employee_team_id' => (int) $this->employee_team_id,
            'employee_id' => (int) $this->employee_id,
            'company' => $this->whenLoaded('company', fn ($company) => new CompanyResource($company)),
            'employee_team' => $this->whenLoaded(
                'employeeTeam',
                fn ($team) => new EmployeeTeamResource($team)
            ),
            'employee' => $this->whenLoaded('employee', fn ($employee) => new EmployeeResource($employee)),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
