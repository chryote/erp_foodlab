<?php

namespace App\Http\Requests;

use App\Models\CapitalCompany;
use App\Models\Employee;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class LoginRequest extends FormRequest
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
        return [
            'email' => ['required_without:username', 'nullable', 'string', 'max:255'],
            'username' => ['required_without:email', 'nullable', 'string', 'max:255'],
            'password' => ['required', 'string'],
            'device_name' => ['sometimes', 'nullable', 'string', 'max:100'],
        ];
    }

    /**
     * Verify the credentials without starting a stateful session.
     *
     * @throws ValidationException
     */
    public function authenticate(): User
    {
        $rawEmail = $this->input('email');
        $rawUsername = $this->input('username');
        $hasEmailField = is_string($rawEmail) && trim($rawEmail) !== '';
        $identifier = mb_strtolower(trim((string) ($hasEmailField ? $rawEmail : $rawUsername)), 'UTF-8');
        $errorField = $hasEmailField ? 'email' : 'username';

        $user = $identifier !== ''
            ? User::query()
                ->whereRaw('LOWER(email) = ?', [$identifier])
                ->orWhereRaw('LOWER(username) = ?', [$identifier])
                ->first()
            : null;

        if (! $user || ! Hash::check((string) $this->input('password'), $user->password)) {
            throw ValidationException::withMessages([
                $errorField => ['These credentials do not match our records.'],
            ]);
        }

        $hasActiveEmployee = Employee::query()
            ->whereNull('deleted_at')
            ->where('user_id', $user->id)
            ->exists();

        $hasTrashedEmployee = Employee::onlyTrashed()
            ->where('user_id', $user->id)
            ->exists();

        $hasActiveStakeholder = CapitalCompany::query()
            ->whereNull('deleted_at')
            ->where('user_id', $user->id)
            ->exists();

        $hasTrashedStakeholder = CapitalCompany::onlyTrashed()
            ->where('user_id', $user->id)
            ->exists();

        if ($hasTrashedEmployee && ! $hasActiveEmployee && ! $hasActiveStakeholder) {
            throw ValidationException::withMessages([
                $errorField => ['Akun karyawan telah dinonaktifkan.'],
            ]);
        }

        if ($hasTrashedStakeholder && ! $hasActiveStakeholder && ! $hasActiveEmployee) {
            throw ValidationException::withMessages([
                $errorField => ['Akun pemegang saham telah dinonaktifkan.'],
            ]);
        }

        return $user;
    }
}
