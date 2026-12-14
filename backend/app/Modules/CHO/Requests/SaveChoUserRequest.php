<?php

namespace App\Modules\CHO\Requests;

use App\Models\User;
use App\Support\InputNormalizer;
use App\Support\UsernameGenerator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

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

        if ($this->exists('username')) {
            $rawUsername = $this->input('username');
            if ($rawUsername === null) {
                $normalized['username'] = null;
            } elseif (is_string($rawUsername)) {
                $trimmed = trim($rawUsername);
                $normalized['username'] = $trimmed === ''
                    ? ($this->isMethod('PATCH') ? '' : null)
                    : UsernameGenerator::normalize($trimmed);
            }
        }

        if ($this->exists('email')) {
            $rawEmail = $this->input('email');
            if ($rawEmail === null) {
                $normalized['email'] = null;
            } elseif (is_string($rawEmail)) {
                $trimmedEmail = strtolower(trim($rawEmail));
                $normalized['email'] = $trimmedEmail === '' ? null : $trimmedEmail;
            }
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
        $usernamePresence = $this->isMethod('PATCH') ? ['sometimes', 'required'] : ['sometimes', 'nullable'];
        $emailPresence = $this->isMethod('PATCH') ? ['sometimes', 'nullable'] : ['nullable'];
        $user = $this->route('user');
        $userId = $user instanceof User ? $user->getKey() : null;

        return [
            'name' => [...$presence, 'string', 'max:255'],
            'username' => [
                ...$usernamePresence,
                'string',
                'max:'.UsernameGenerator::MAX_LENGTH,
                'regex:/^\S+$/u',
                Rule::unique('users', 'username')->ignore($userId),
            ],
            'email' => [
                ...$emailPresence,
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
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $user = $this->route('user');
                $userId = $user instanceof User ? (int) $user->getKey() : null;

                if (! $validator->errors()->has('username') && $this->filled('username')) {
                    $username = UsernameGenerator::normalize((string) $this->input('username'));
                    if ($username !== null && $username !== '' && UsernameGenerator::existsCaseInsensitive($username, $userId)) {
                        $validator->errors()->add('username', 'Username pengguna sudah terdaftar.');
                    }
                }

                if (! $validator->errors()->has('email') && $this->filled('email')) {
                    $email = strtolower(trim((string) $this->input('email')));
                    $emailTaken = User::query()
                        ->whereRaw('LOWER(email) = ?', [$email])
                        ->when($userId !== null, static fn ($q) => $q->whereKeyNot($userId))
                        ->exists();

                    if ($emailTaken) {
                        $validator->errors()->add('email', 'Email pengguna sudah terdaftar.');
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

        if (array_key_exists('username', $validated)) {
            $validated['username'] = is_string($validated['username']) && trim($validated['username']) !== ''
                ? UsernameGenerator::normalize($validated['username'])
                : null;
        }

        if (array_key_exists('email', $validated)) {
            $validated['email'] = is_string($validated['email']) && trim($validated['email']) !== ''
                ? strtolower(trim($validated['email']))
                : null;
        }

        return $validated;
    }
}
