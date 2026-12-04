<?php

namespace App\Modules\CHO\Requests;

use App\Models\User;
use App\Support\InputNormalizer;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveChoUserRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $normalized = [];

        if (is_string($this->input('name'))) {
            $normalized['name'] = InputNormalizer::text($this->input('name'));
        }

        if (is_string($this->input('email'))) {
            $normalized['email'] = strtolower(trim($this->input('email')));
        }

        if (is_array($this->input('roles'))) {
            $normalized['roles'] = array_values(array_filter(array_map(
                static fn (mixed $role): string => is_string($role) ? trim($role) : '',
                $this->input('roles')
            ), static fn (string $role): bool => $role !== ''));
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
        $user = $this->route('user');
        $userId = $user instanceof User ? $user->getKey() : null;

        return [
            'name' => [...$presence, 'string', 'max:255'],
            'email' => [
                ...$presence,
                'email',
                'max:255',
                Rule::unique('users', 'email')->ignore($userId),
            ],
            'roles' => ['sometimes', 'array'],
            'roles.*' => [
                'required',
                'string',
                Rule::exists('roles', 'name')->where('guard_name', 'web'),
            ],
            'password' => ['sometimes', 'nullable', 'string', 'min:6', 'max:255'],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function payload(): array
    {
        $validated = $this->validated();

        if (array_key_exists('email', $validated) && is_string($validated['email'])) {
            $validated['email'] = strtolower(trim($validated['email']));
        }

        return $validated;
    }
}
