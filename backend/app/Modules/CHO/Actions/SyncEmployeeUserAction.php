<?php

namespace App\Modules\CHO\Actions;

use App\Models\CapitalCompany;
use App\Models\Employee;
use App\Models\User;
use App\Support\UserAuthzCache;
use App\Support\UsernameGenerator;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Models\Role;

/**
 * Ensures each active employee owns a synchronized User account with default
 * password 123456789 inside an active database transaction.
 */
class SyncEmployeeUserAction
{
    public const CACHE_KEY_USERS_LIST = 'erp_foodlab:cho:users:list';

    public function createForAttributes(array $attributes): ?int
    {
        if (array_key_exists('user_id', $attributes) && $attributes['user_id'] !== null) {
            return (int) $attributes['user_id'];
        }

        $rawEmail = isset($attributes['email']) ? trim((string) $attributes['email']) : '';
        if ($rawEmail === '') {
            return null;
        }

        $email = strtolower($rawEmail);
        $name = trim((string) ($attributes['name'] ?? $email));

        $existingUser = User::query()
            ->whereRaw('LOWER(email) = ?', [$email])
            ->lockForUpdate()
            ->first();

        if ($existingUser !== null) {
            $activeEmployeeExists = Employee::query()
                ->whereNull('deleted_at')
                ->where('user_id', $existingUser->getKey())
                ->sharedLock()
                ->exists();

            $activeStakeholderExists = CapitalCompany::query()
                ->whereNull('deleted_at')
                ->where('user_id', $existingUser->getKey())
                ->sharedLock()
                ->exists();

            if ($activeEmployeeExists || $activeStakeholderExists || $existingUser->hasRole(User::SUPERADMIN_ROLE)) {
                throw ValidationException::withMessages([
                    'email' => ['Email sudah digunakan oleh akun pengguna aktif lain.'],
                ]);
            }

            $existingUser->name = $name;
            if (trim((string) $existingUser->username) === '') {
                $existingUser->username = UsernameGenerator::generateUnique($name, (int) $existingUser->getKey(), sharedLock: true);
            }
            $existingUser->email = $email;
            $existingUser->password = Hash::make(User::DEFAULT_EMPLOYEE_PASSWORD);
            $existingUser->email_verified_at ??= now();
            $existingUser->save();

            $user = $existingUser;
        } else {
            $user = User::query()->create([
                'name' => $name,
                'username' => UsernameGenerator::generateUnique($name, sharedLock: true),
                'email' => $email,
                'password' => Hash::make(User::DEFAULT_EMPLOYEE_PASSWORD),
                'email_verified_at' => now(),
            ]);

            $staffRole = Role::query()
                ->where('name', 'staff')
                ->where('guard_name', 'web')
                ->first();

            if ($staffRole !== null) {
                $user->assignRole($staffRole);
            }
        }

        Cache::forget(self::CACHE_KEY_USERS_LIST);
        UserAuthzCache::forgetForUser((int) $user->getKey());

        return (int) $user->getKey();
    }

    public function syncForUpdatedEmployee(Employee $employee): void
    {
        if ($employee->user_id === null) {
            $userId = $this->createForAttributes([
                'name' => $employee->name,
                'email' => $employee->email,
            ]);

            if ($userId !== null) {
                $employee->user_id = $userId;
                $employee->saveQuietly();
            }

            return;
        }

        $user = User::query()->lockForUpdate()->find($employee->user_id);
        if ($user === null) {
            return;
        }

        $email = strtolower(trim((string) $employee->email));
        $name = trim((string) $employee->name);

        if ($email !== '' && strtolower((string) $user->email) !== $email) {
            $emailTaken = User::query()
                ->whereRaw('LOWER(email) = ?', [$email])
                ->whereKeyNot($user->getKey())
                ->sharedLock()
                ->exists();

            if ($emailTaken) {
                throw ValidationException::withMessages([
                    'email' => ['Email sudah digunakan oleh akun pengguna lain.'],
                ]);
            }

            $user->email = $email;
        }

        if ($name !== '' && $user->name !== $name) {
            $user->name = $name;
        }

        if (trim((string) $user->username) === '' && $name !== '') {
            $user->username = UsernameGenerator::generateUnique($name, (int) $user->getKey(), sharedLock: true);
        }

        if ($user->isDirty()) {
            $user->save();
            Cache::forget(self::CACHE_KEY_USERS_LIST);
            UserAuthzCache::forgetForUser((int) $user->getKey());
        }
    }

    public function execute(Employee $employee): void
    {
        $this->syncForUpdatedEmployee($employee);
    }
}
