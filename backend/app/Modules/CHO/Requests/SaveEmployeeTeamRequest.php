<?php

namespace App\Modules\CHO\Requests;

use App\Models\EmployeeTeam;
use App\Support\InputNormalizer;
use App\Support\WriteGuard;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveEmployeeTeamRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('name') && is_string($this->input('name'))) {
            $this->merge([
                'name' => InputNormalizer::text($this->input('name')),
            ]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $presence = $this->isMethod('PATCH') ? ['sometimes', 'required'] : ['required'];

        return [
            'company_id' => [
                ...$presence,
                'integer',
                Rule::exists('companies', 'id')->whereNull('deleted_at'),
            ],
            'name' => [...$presence, 'string', 'max:150'],
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->hasAny(['company_id', 'name'])) {
                    return;
                }

                /** @var EmployeeTeam|null $team */
                $team = $this->route('employeeTeam');

                $effectiveCompanyId = $this->filled('company_id')
                    ? (int) $this->input('company_id')
                    : ($team instanceof EmployeeTeam ? (int) $team->company_id : 0);

                $effectiveName = $this->has('name')
                    ? InputNormalizer::text((string) $this->input('name'))
                    : $team?->name;

                if (
                    $team instanceof EmployeeTeam
                    && $effectiveCompanyId !== (int) $team->company_id
                    && $team->assignments()->exists()
                ) {
                    $validator->errors()->add(
                        'company_id',
                        'Cannot change company for a team that still has active employee assignments.'
                    );

                    return;
                }

                if ($effectiveCompanyId > 0 && $effectiveName !== null && $effectiveName !== '') {
                    $duplicate = WriteGuard::existsCaseInsensitive(
                        EmployeeTeam::query(),
                        'name',
                        $effectiveName,
                        ['company_id' => $effectiveCompanyId],
                        $team?->getKey()
                    );

                    if ($duplicate) {
                        $validator->errors()->add(
                            'name',
                            'Tim dengan nama yang sama sudah terdaftar pada perusahaan ini.'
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

        if (array_key_exists('company_id', $validated)) {
            $validated['company_id'] = (int) $validated['company_id'];
        }

        if (array_key_exists('name', $validated)) {
            $validated['name'] = InputNormalizer::text((string) $validated['name']);
        }

        return $validated;
    }
}
