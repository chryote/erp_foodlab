<?php

namespace App\Modules\CHO\Requests;

use App\Models\Employee;
use App\Models\EmployeeTeam;
use App\Models\EmployeeTeamAssignment;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveEmployeeTeamAssignmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $presence = $this->isMethod('PATCH') ? ['sometimes', 'required'] : ['required'];
        $assignment = $this->route('employeeTeamAssignment');
        $companyId = $this->filled('company_id')
            ? (int) $this->input('company_id')
            : ($assignment instanceof EmployeeTeamAssignment ? (int) $assignment->company_id : 0);

        return [
            'company_id' => [
                ...$presence,
                'integer',
                Rule::exists('companies', 'id')->whereNull('deleted_at'),
            ],
            'employee_team_id' => [
                ...$presence,
                'integer',
                Rule::exists('employee_teams', 'id')
                    ->whereNull('deleted_at')
                    ->where('company_id', $companyId),
            ],
            'employee_id' => [
                ...$presence,
                'integer',
                Rule::exists('employees', 'id')
                    ->whereNull('deleted_at')
                    ->where('company_id', $companyId),
            ],
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->hasAny(['company_id', 'employee_team_id', 'employee_id'])) {
                    return;
                }

                /** @var EmployeeTeamAssignment|null $assignment */
                $assignment = $this->route('employeeTeamAssignment');

                $effectiveCompanyId = $this->filled('company_id')
                    ? (int) $this->input('company_id')
                    : ($assignment instanceof EmployeeTeamAssignment ? (int) $assignment->company_id : 0);

                $effectiveTeamId = $this->filled('employee_team_id')
                    ? (int) $this->input('employee_team_id')
                    : ($assignment instanceof EmployeeTeamAssignment ? (int) $assignment->employee_team_id : 0);

                $effectiveEmployeeId = $this->filled('employee_id')
                    ? (int) $this->input('employee_id')
                    : ($assignment instanceof EmployeeTeamAssignment ? (int) $assignment->employee_id : 0);

                if ($assignment instanceof EmployeeTeamAssignment && $this->filled('company_id')) {
                    if (! $this->has('employee_team_id') && $effectiveTeamId > 0) {
                        $teamMatches = EmployeeTeam::query()
                            ->whereNull('deleted_at')
                            ->whereKey($effectiveTeamId)
                            ->where('company_id', $effectiveCompanyId)
                            ->exists();

                        if (! $teamMatches) {
                            $validator->errors()->add(
                                'employee_team_id',
                                'The selected employee team does not belong to the specified company.'
                            );

                            return;
                        }
                    }

                    if (! $this->has('employee_id') && $effectiveEmployeeId > 0) {
                        $employeeMatches = Employee::query()
                            ->whereNull('deleted_at')
                            ->whereKey($effectiveEmployeeId)
                            ->where('company_id', $effectiveCompanyId)
                            ->exists();

                        if (! $employeeMatches) {
                            $validator->errors()->add(
                                'employee_id',
                                'The selected employee does not belong to the specified company.'
                            );

                            return;
                        }
                    }
                }

                if ($effectiveCompanyId > 0 && $effectiveEmployeeId > 0) {
                    $duplicate = EmployeeTeamAssignment::query()
                        ->whereNull('deleted_at')
                        ->where('company_id', $effectiveCompanyId)
                        ->where('employee_id', $effectiveEmployeeId)
                        ->when($assignment !== null, fn ($q) => $q->whereKeyNot($assignment->getKey()))
                        ->exists();

                    if ($duplicate) {
                        $validator->errors()->add(
                            'employee_id',
                            'Karyawan ini sudah tergabung ke dalam sebuah tim pada perusahaan ini.'
                        );
                    }
                }
            },
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function payload(): array
    {
        $validated = $this->validated();

        foreach (['company_id', 'employee_team_id', 'employee_id'] as $intFk) {
            if (array_key_exists($intFk, $validated)) {
                $validated[$intFk] = (int) $validated[$intFk];
            }
        }

        return $validated;
    }
}
