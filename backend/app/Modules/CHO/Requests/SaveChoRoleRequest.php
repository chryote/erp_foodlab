<?php

namespace App\Modules\CHO\Requests;

use App\Enums\MenuPermission;
use App\Support\InputNormalizer;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Spatie\Permission\Models\Role;

class SaveChoRoleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $normalized = [];

        if (is_string($this->input('name'))) {
            $normalized['name'] = strtolower(InputNormalizer::text($this->input('name')) ?? '');
        }

        if (is_array($this->input('permissions'))) {
            $normalized['permissions'] = array_values(array_unique(array_filter(array_map(
                static fn (mixed $perm): string => is_string($perm) ? trim($perm) : '',
                $this->input('permissions')
            ), static fn (string $perm): bool => $perm !== '')));
        }

        if (is_array($this->input('company_ids'))) {
            $normalized['company_ids'] = array_values(array_unique(array_map(
                static fn (mixed $id): int => (int) $id,
                array_filter(
                    $this->input('company_ids'),
                    static fn (mixed $id): bool => filter_var($id, FILTER_VALIDATE_INT) !== false
                )
            )));
        }

        if ($normalized !== []) {
            $this->merge($normalized);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $presence = $this->isMethod('PATCH') ? ['sometimes', 'required'] : ['required'];
        $role = $this->route('role');
        $roleId = $role instanceof Role ? $role->getKey() : null;

        return [
            'name' => [
                ...$presence,
                'string',
                'max:100',
                'regex:/^[a-z0-9._-]+$/',
                Rule::unique('roles', 'name')
                    ->where('guard_name', 'web')
                    ->ignore($roleId),
            ],
            'permissions' => [$this->isMethod('PATCH') ? 'sometimes' : 'present', 'array'],
            'permissions.*' => ['required', 'string', Rule::enum(MenuPermission::class)],
            'company_ids' => ['sometimes', 'array'],
            'company_ids.*' => [
                'required',
                'integer',
                Rule::exists('companies', 'id')->whereNull('deleted_at'),
            ],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.regex' => 'Nama role hanya boleh berisi huruf kecil, angka, titik, garis bawah, atau tanda hubung.',
            'name.unique' => 'Nama role sudah terdaftar.',
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function payload(): array
    {
        return $this->validated();
    }
}
