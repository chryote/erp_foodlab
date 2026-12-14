<?php

namespace App\Modules\CFO\Actions;

use App\Models\CapitalCompany;
use App\Models\Employee;
use App\Models\User;
use App\Support\InputNormalizer;
use App\Support\UserAuthzCache;
use App\Support\UsernameGenerator;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Spatie\Permission\Models\Role;

/**
 * Ensures each active stakeholder (Pemegang Saham) owns or shares a User
 * account with default password 123456789 inside an active DB transaction.
 */
class SyncStakeholderUserAction
{
    public const CACHE_KEY_USERS_LIST = 'erp_foodlab:cho:users:list';

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createForAttributes(array $attributes, ?int $ignoreCapitalCompanyId = null): ?int
    {
        if (array_key_exists('user_id', $attributes) && $attributes['user_id'] !== null) {
            return (int) $attributes['user_id'];
        }

        $name = InputNormalizer::text((string) ($attributes['stakeholder_name'] ?? '')) ?? '';
        if ($name === '') {
            return null;
        }

        $lowerName = mb_strtolower($name, 'UTF-8');

        $activeSibling = CapitalCompany::query()
            ->whereNull('deleted_at')
            ->whereNotNull('user_id')
            ->when($ignoreCapitalCompanyId !== null, static fn ($q) => $q->whereKeyNot($ignoreCapitalCompanyId))
            ->whereRaw('LOWER(stakeholder_name) = ?', [$lowerName])
            ->sharedLock()
            ->first();

        if ($activeSibling !== null && $activeSibling->user_id !== null) {
            $user = User::query()->lockForUpdate()->find($activeSibling->user_id);
            if ($user !== null) {
                $this->ensureDefaultStaffRole($user);
                $this->forgetUserCaches((int) $user->getKey());

                return (int) $user->getKey();
            }
        }

        $trashedSibling = CapitalCompany::onlyTrashed()
            ->whereNotNull('user_id')
            ->when($ignoreCapitalCompanyId !== null, static fn ($q) => $q->whereKeyNot($ignoreCapitalCompanyId))
            ->whereRaw('LOWER(stakeholder_name) = ?', [$lowerName])
            ->orderByDesc('id')
            ->first();

        if ($trashedSibling !== null && $trashedSibling->user_id !== null) {
            $reusable = User::query()->lockForUpdate()->find($trashedSibling->user_id);
            if (
                $reusable !== null
                && ! $reusable->hasRole(User::SUPERADMIN_ROLE)
                && ! Employee::query()->whereNull('deleted_at')->where('user_id', $reusable->getKey())->sharedLock()->exists()
                && ! CapitalCompany::query()
                    ->whereNull('deleted_at')
                    ->where('user_id', $reusable->getKey())
                    ->whereRaw('LOWER(stakeholder_name) <> ?', [$lowerName])
                    ->sharedLock()
                    ->exists()
            ) {
                if (trim((string) $reusable->name) === '') {
                    $reusable->name = $name;
                }
                if (trim((string) $reusable->username) === '') {
                    $reusable->username = UsernameGenerator::generateUnique($name, (int) $reusable->getKey(), sharedLock: true);
                }
                if ($reusable->isDirty()) {
                    $reusable->save();
                }

                $this->ensureDefaultStaffRole($reusable);
                $this->forgetUserCaches((int) $reusable->getKey());

                return (int) $reusable->getKey();
            }
        }

        $user = User::query()->create([
            'name' => $name,
            'username' => UsernameGenerator::generateUnique($name, sharedLock: true),
            'email' => null,
            'password' => Hash::make(User::DEFAULT_EMPLOYEE_PASSWORD),
            'email_verified_at' => now(),
        ]);

        $this->ensureDefaultStaffRole($user);
        $this->forgetUserCaches((int) $user->getKey());

        return (int) $user->getKey();
    }

    public function syncForUpdatedStakeholder(CapitalCompany $capitalCompany, string $previousName): void
    {
        $newName = InputNormalizer::text((string) $capitalCompany->stakeholder_name) ?? '';
        if ($newName === '') {
            return;
        }

        if ($capitalCompany->user_id === null) {
            $userId = $this->createForAttributes(['stakeholder_name' => $newName], (int) $capitalCompany->getKey());
            if ($userId !== null) {
                $capitalCompany->user_id = $userId;
                $capitalCompany->saveQuietly();
            }

            return;
        }

        if ($previousName === $newName) {
            return;
        }

        $currentUserId = (int) $capitalCompany->user_id;
        $currentUser = User::query()->lockForUpdate()->find($currentUserId);
        if ($currentUser === null) {
            $userId = $this->createForAttributes(['stakeholder_name' => $newName], (int) $capitalCompany->getKey());
            if ($userId !== null) {
                $capitalCompany->user_id = $userId;
                $capitalCompany->saveQuietly();
            }

            return;
        }

        $lowerNewName = mb_strtolower($newName, 'UTF-8');

        $hasOtherSharedCapital = CapitalCompany::query()
            ->whereNull('deleted_at')
            ->where('user_id', $currentUserId)
            ->whereKeyNot($capitalCompany->getKey())
            ->sharedLock()
            ->exists();

        $hasActiveEmployee = Employee::query()
            ->whereNull('deleted_at')
            ->where('user_id', $currentUserId)
            ->sharedLock()
            ->exists();

        $targetNameAlreadyHasUser = CapitalCompany::query()
            ->whereNull('deleted_at')
            ->whereNotNull('user_id')
            ->whereKeyNot($capitalCompany->getKey())
            ->whereRaw('LOWER(stakeholder_name) = ?', [$lowerNewName])
            ->sharedLock()
            ->exists();

        if ($hasOtherSharedCapital || $hasActiveEmployee || $targetNameAlreadyHasUser) {
            $newUserId = $this->createForAttributes(['stakeholder_name' => $newName], (int) $capitalCompany->getKey());
            if ($newUserId !== null && $newUserId !== $currentUserId) {
                $capitalCompany->user_id = $newUserId;
                $capitalCompany->saveQuietly();
                $this->revokeIfOrphaned($currentUserId);
            }

            return;
        }

        if ($currentUser->name !== $newName) {
            $currentUser->name = $newName;
            $currentUser->save();
        }

        $this->forgetUserCaches($currentUserId);
    }

    public function revokeIfOrphaned(int $userId): void
    {
        $user = User::query()->lockForUpdate()->find($userId);
        if ($user === null) {
            $this->forgetUserCaches($userId);

            return;
        }

        $hasActiveCapital = CapitalCompany::query()
            ->whereNull('deleted_at')
            ->where('user_id', $userId)
            ->sharedLock()
            ->exists();

        $hasActiveEmployee = Employee::query()
            ->whereNull('deleted_at')
            ->where('user_id', $userId)
            ->sharedLock()
            ->exists();

        if (! $hasActiveCapital && ! $hasActiveEmployee) {
            $user->tokens()->delete();
        }

        $this->forgetUserCaches($userId);
    }

    public function execute(CapitalCompany $capitalCompany): void
    {
        $this->syncForUpdatedStakeholder($capitalCompany, (string) $capitalCompany->stakeholder_name);
    }

    private function ensureDefaultStaffRole(User $user): void
    {
        if ($user->roles()->count() > 0) {
            return;
        }

        $staffRole = Role::query()
            ->where('name', 'staff')
            ->where('guard_name', 'web')
            ->first();

        if ($staffRole !== null) {
            $user->assignRole($staffRole);
        }
    }

    private function forgetUserCaches(int $userId): void
    {
        Cache::forget(self::CACHE_KEY_USERS_LIST);
        UserAuthzCache::forgetForUser($userId);
    }
}
