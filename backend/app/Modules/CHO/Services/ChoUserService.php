<?php

namespace App\Modules\CHO\Services;

use App\Models\CapitalCompany;
use App\Models\User;
use App\Support\IndexQuery;
use App\Support\InputNormalizer;
use App\Support\UserAuthzCache;
use App\Support\UsernameGenerator;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Models\Role;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class ChoUserService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cho:users:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = [
        'roles.permissions',
        'permissions',
        'employee.company',
        'employee.employeePosition',
        'capitalCompanies.company',
    ];

    /**
     * @return LengthAwarePaginator|Collection<int, User>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations($this->query($request), $request, self::RELATIONS);

        if (IndexQuery::isPaginated($request)) {
            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            return Cache::remember(self::CACHE_KEY_LIST, 60, fn () => $query->get());
        }

        return $query->get();
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createUser(array $attributes, User $actor): User
    {
        $actorIsSuperAdmin = $this->actorIsSuperAdmin($actor);
        $rawPassword = $attributes['password'] ?? null;

        if ($rawPassword !== null && $rawPassword !== '' && ! $actorIsSuperAdmin) {
            throw new AuthorizationException('Hanya role superadmin yang dapat menetapkan atau mengubah kata sandi pengguna.');
        }

        $roles = array_values(array_unique(array_map('strval', $attributes['roles'] ?? [])));
        if (in_array(User::SUPERADMIN_ROLE, $roles, true) && ! $actorIsSuperAdmin) {
            throw new AuthorizationException('Hanya role superadmin yang dapat menetapkan role superadmin.');
        }

        $name = InputNormalizer::text((string) $attributes['name']) ?? '';
        $rawEmail = $attributes['email'] ?? null;
        $email = is_string($rawEmail) && trim($rawEmail) !== '' ? strtolower(trim($rawEmail)) : null;
        $rawUsername = $attributes['username'] ?? null;
        $providedUsername = is_string($rawUsername) && trim($rawUsername) !== ''
            ? UsernameGenerator::normalize($rawUsername)
            : null;
        $password = ($rawPassword !== null && $rawPassword !== '')
            ? (string) $rawPassword
            : User::DEFAULT_EMPLOYEE_PASSWORD;

        $user = DB::transaction(function () use ($name, $providedUsername, $email, $password, $roles): User {
            if ($email !== null) {
                $duplicateEmail = User::query()
                    ->whereRaw('LOWER(email) = ?', [$email])
                    ->sharedLock()
                    ->exists();

                if ($duplicateEmail) {
                    throw ValidationException::withMessages([
                        'email' => ['Email pengguna sudah terdaftar.'],
                    ]);
                }
            }

            if ($providedUsername !== null) {
                if (UsernameGenerator::existsCaseInsensitive($providedUsername, sharedLock: true)) {
                    throw ValidationException::withMessages([
                        'username' => ['Username pengguna sudah terdaftar.'],
                    ]);
                }
                $username = $providedUsername;
            } else {
                $username = UsernameGenerator::generateUnique($name, sharedLock: true);
            }

            $created = User::query()->create([
                'name' => $name,
                'username' => $username,
                'email' => $email,
                'password' => Hash::make($password),
                'email_verified_at' => now(),
            ]);

            if ($roles !== []) {
                $roleModels = $this->resolveRoles($roles);
                $created->syncRoles($roleModels);
            }

            return $created;
        });

        $this->forgetCaches((int) $user->getKey());

        return $user->load(self::RELATIONS);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateUser(User $user, array $attributes, User $actor): User
    {
        $actorIsSuperAdmin = $this->actorIsSuperAdmin($actor);
        $hasPassword = array_key_exists('password', $attributes) && $attributes['password'] !== null && $attributes['password'] !== '';

        if ($hasPassword && ! $actorIsSuperAdmin) {
            throw new AuthorizationException('Hanya role superadmin yang dapat mengubah kata sandi pengguna.');
        }

        if (! $actorIsSuperAdmin && array_key_exists('roles', $attributes) && (int) $user->getKey() === (int) $actor->getKey()) {
            throw new AuthorizationException('Anda tidak dapat mengubah role akun Anda sendiri.');
        }

        $syncedCapitalCompanies = false;

        $updated = DB::transaction(function () use ($user, $attributes, $hasPassword, $actorIsSuperAdmin, &$syncedCapitalCompanies): User {
            $locked = User::query()
                ->with(['roles', 'employee', 'capitalCompanies'])
                ->lockForUpdate()
                ->findOrFail($user->getKey());

            $targetIsSuperAdmin = $locked->hasRole(User::SUPERADMIN_ROLE);

            if ($targetIsSuperAdmin && ! $actorIsSuperAdmin) {
                throw new AuthorizationException('Hanya role superadmin yang dapat mengubah akun superadmin.');
            }

            if (array_key_exists('roles', $attributes)) {
                $requestedRoles = array_values(array_unique(array_map('strval', $attributes['roles'] ?? [])));
                $requestsSuperAdmin = in_array(User::SUPERADMIN_ROLE, $requestedRoles, true);

                if (($requestsSuperAdmin || $targetIsSuperAdmin) && ! $actorIsSuperAdmin) {
                    throw new AuthorizationException('Hanya role superadmin yang dapat mengelola role superadmin.');
                }

                if ($targetIsSuperAdmin && ! $requestsSuperAdmin) {
                    $otherSuperAdmins = User::query()
                        ->role(User::SUPERADMIN_ROLE)
                        ->whereKeyNot($locked->getKey())
                        ->sharedLock()
                        ->exists();

                    if (! $otherSuperAdmins) {
                        throw ValidationException::withMessages([
                            'roles' => ['Sistem harus memiliki minimal satu pengguna dengan role superadmin.'],
                        ]);
                    }
                }
            }

            if (array_key_exists('name', $attributes)) {
                $locked->name = InputNormalizer::text((string) $attributes['name']) ?? $locked->name;
            }

            if (array_key_exists('username', $attributes) && is_string($attributes['username']) && trim($attributes['username']) !== '') {
                $username = UsernameGenerator::normalize($attributes['username']);
                if ($username !== null && $username !== UsernameGenerator::normalize((string) $locked->username)) {
                    if (UsernameGenerator::existsCaseInsensitive($username, (int) $locked->getKey(), sharedLock: true)) {
                        throw ValidationException::withMessages([
                            'username' => ['Username pengguna sudah terdaftar.'],
                        ]);
                    }
                    $locked->username = $username;
                }
            }

            if (array_key_exists('email', $attributes)) {
                $rawEmail = $attributes['email'];
                $email = is_string($rawEmail) && trim($rawEmail) !== '' ? strtolower(trim($rawEmail)) : null;
                $currentEmail = $locked->email !== null ? strtolower((string) $locked->email) : null;

                if ($email !== $currentEmail) {
                    if ($email !== null) {
                        $duplicateEmail = User::query()
                            ->whereRaw('LOWER(email) = ?', [$email])
                            ->whereKeyNot($locked->getKey())
                            ->sharedLock()
                            ->exists();

                        if ($duplicateEmail) {
                            throw ValidationException::withMessages([
                                'email' => ['Email pengguna sudah terdaftar.'],
                            ]);
                        }
                    }
                    $locked->email = $email;
                }
            }

            if ($hasPassword) {
                $locked->password = Hash::make((string) $attributes['password']);
            }

            if ($locked->isDirty()) {
                $locked->save();
            }

            if ($locked->employee !== null && ($locked->wasChanged(['name', 'email']))) {
                $locked->employee->update([
                    'name' => $locked->name,
                    'email' => $locked->email,
                ]);
            }

            if ($locked->capitalCompanies->isNotEmpty() && $locked->wasChanged('name')) {
                $newStakeholderLower = mb_strtolower($locked->name, 'UTF-8');
                foreach ($locked->capitalCompanies as $capitalCompany) {
                    $duplicateStakeholder = CapitalCompany::query()
                        ->whereNull('deleted_at')
                        ->where('company_id', $capitalCompany->company_id)
                        ->whereRaw('LOWER(stakeholder_name) = ?', [$newStakeholderLower])
                        ->whereKeyNot($capitalCompany->getKey())
                        ->sharedLock()
                        ->exists();

                    if ($duplicateStakeholder) {
                        throw ValidationException::withMessages([
                            'name' => ['Pemegang saham dengan nama yang sama sudah terdaftar pada perusahaan ini.'],
                        ]);
                    }

                    $capitalCompany->update([
                        'stakeholder_name' => $locked->name,
                    ]);
                    $syncedCapitalCompanies = true;
                }
            }

            if (array_key_exists('roles', $attributes)) {
                $roleModels = $this->resolveRoles($attributes['roles'] ?? []);
                $locked->syncRoles($roleModels);
            }

            return $locked;
        });

        $this->forgetCaches((int) $updated->getKey(), $syncedCapitalCompanies);

        return $updated->refresh()->load(self::RELATIONS);
    }

    public function updatePassword(User $user, string $password, User $actor): User
    {
        if (! $this->actorIsSuperAdmin($actor)) {
            throw new AuthorizationException('Hanya role superadmin yang dapat mengubah kata sandi pengguna.');
        }

        $updated = DB::transaction(function () use ($user, $password): User {
            $locked = User::query()->lockForUpdate()->findOrFail($user->getKey());
            $locked->password = Hash::make($password);
            $locked->save();

            return $locked;
        });

        $this->forgetCaches((int) $updated->getKey());

        return $updated->refresh()->load(self::RELATIONS);
    }

    public function deleteUser(User $user, User $actor): void
    {
        $actorIsSuperAdmin = $this->actorIsSuperAdmin($actor);

        DB::transaction(function () use ($user, $actor, $actorIsSuperAdmin): void {
            $locked = User::query()
                ->with(['roles', 'employee', 'capitalCompanies'])
                ->lockForUpdate()
                ->findOrFail($user->getKey());

            if ((int) $locked->getKey() === (int) $actor->getKey()) {
                throw ValidationException::withMessages([
                    'user' => ['Tidak dapat menghapus akun Anda sendiri.'],
                ]);
            }

            if ($locked->hasRole(User::SUPERADMIN_ROLE)) {
                if (! $actorIsSuperAdmin) {
                    throw new AuthorizationException('Hanya role superadmin yang dapat menghapus akun superadmin.');
                }

                $otherSuperAdmins = User::query()
                    ->role(User::SUPERADMIN_ROLE)
                    ->whereKeyNot($locked->getKey())
                    ->sharedLock()
                    ->exists();

                if (! $otherSuperAdmins) {
                    throw ValidationException::withMessages([
                        'user' => ['Tidak dapat menghapus satu-satunya akun superadmin.'],
                    ]);
                }
            }

            if ($locked->employee !== null) {
                throw ValidationException::withMessages([
                    'user' => ['Pengguna masih terhubung ke data karyawan aktif. Hapus atau perbarui data karyawan terlebih dahulu.'],
                ]);
            }

            if ($locked->capitalCompanies->isNotEmpty()) {
                throw ValidationException::withMessages([
                    'user' => ['Pengguna masih terhubung ke data pemegang saham aktif. Hapus data pemegang saham terlebih dahulu.'],
                ]);
            }

            $locked->tokens()->delete();
            $locked->syncRoles([]);
            $locked->syncPermissions([]);
            $locked->delete();
        });

        $this->forgetCaches((int) $user->getKey());
    }

    private function actorIsSuperAdmin(User $actor): bool
    {
        return UserAuthzCache::resolve($actor)['is_superadmin'];
    }

    /**
     * @param  array<int, mixed>  $roleNames
     * @return Collection<int, Role>
     */
    private function resolveRoles(array $roleNames): Collection
    {
        $names = array_values(array_unique(array_filter(array_map('strval', $roleNames))));
        if ($names === []) {
            return new Collection;
        }

        $roles = Role::query()
            ->where('guard_name', 'web')
            ->whereIn('name', $names)
            ->sharedLock()
            ->get();

        if ($roles->count() !== count($names)) {
            throw ValidationException::withMessages([
                'roles' => ['Salah satu role yang dipilih tidak ditemukan.'],
            ]);
        }

        return $roles;
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(User::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('id'),
                AllowedFilter::callback('role', function (Builder $query, mixed $value): void {
                    $roleName = is_string($value) ? trim($value) : '';
                    if ($roleName !== '') {
                        $query->whereHas('roles', static function (Builder $roleQuery) use ($roleName): void {
                            $roleQuery->where('name', $roleName);
                        });
                    }
                }),
                AllowedFilter::callback('company_id', function (Builder $query, mixed $value): void {
                    $companyId = filter_var($value, FILTER_VALIDATE_INT);
                    if ($companyId !== false && $companyId > 0) {
                        $query->whereHas('employee', static function (Builder $employeeQuery) use ($companyId): void {
                            $employeeQuery->where('company_id', (int) $companyId);
                        });
                    }
                }),
                AllowedFilter::callback('search', function (Builder $query, mixed $value) use ($request): void {
                    IndexQuery::applySearch($query, $value, function (Builder $searchQuery, string $escaped): void {
                        $searchQuery->where(function (Builder $likeQuery) use ($escaped): void {
                            IndexQuery::whereLike($likeQuery, 'name', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'username', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'email', $escaped);
                        });
                    }, request: $request);
                }),
            ])
            ->allowedSorts(['id', 'name', 'username', 'email', 'created_at'])
            ->allowedIncludes(self::RELATIONS)
            ->defaultSort('name', '-id');
    }

    private function forgetCaches(int $userId, bool $forgetCapitalCompanies = false): void
    {
        Cache::forget(self::CACHE_KEY_LIST);
        Cache::forget(ChoRoleService::CACHE_KEY_LIST);
        Cache::forget(EmployeeService::CACHE_KEY_LIST);
        if ($forgetCapitalCompanies) {
            Cache::forget('erp_foodlab:cfo:capital_companies:list');
        }
        UserAuthzCache::forgetForUser($userId);
    }
}
