<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;

/**
 * Enforces company-level multi-tenant authorization based on UserAuthzCache::resolve()['allowed_company_ids'].
 */
final class CompanyAccessGuard
{
    /**
     * @return list<int>|null null means unrestricted (superadmin or non-user context such as CLI/webhooks)
     */
    public static function allowedCompanyIds(?User $actor = null): ?array
    {
        $user = $actor ?? auth()->user();
        if (! $user instanceof User) {
            return null;
        }

        $authz = UserAuthzCache::resolve($user);
        if ($authz['is_superadmin'] || $authz['allowed_company_ids'] === null) {
            return null;
        }

        return $authz['allowed_company_ids'];
    }

    public static function assertCanAccess(?int $companyId, ?User $actor = null, bool $allowNull = false): void
    {
        $allowed = self::allowedCompanyIds($actor);
        if ($allowed === null) {
            return;
        }

        if ($companyId === null) {
            if ($allowNull) {
                return;
            }

            throw new AuthorizationException('Anda tidak memiliki akses ke perusahaan ini.');
        }

        if (! in_array($companyId, $allowed, true)) {
            throw new AuthorizationException('Anda tidak memiliki akses ke perusahaan ini.');
        }
    }

    public static function scopeQuery(
        Builder $query,
        string $column = 'company_id',
        ?User $actor = null,
        bool $allowNull = false
    ): void {
        $allowed = self::allowedCompanyIds($actor);
        if ($allowed === null) {
            return;
        }

        if (str_contains($column, '.')) {
            [$relation, $relationColumn] = explode('.', $column, 2);

            if ($allowed === []) {
                $allowNull
                    ? $query->whereDoesntHave($relation)
                    : $query->whereRaw('1 = 0');

                return;
            }

            $query->where(static function (Builder $outer) use ($relation, $relationColumn, $allowed, $allowNull): void {
                $outer->whereHas(
                    $relation,
                    static fn (Builder $relQuery): Builder => $relQuery->whereIn($relationColumn, $allowed)
                );
                if ($allowNull) {
                    $outer->orWhereDoesntHave($relation);
                }
            });

            return;
        }

        if ($allowed === []) {
            $allowNull ? $query->whereNull($column) : $query->whereRaw('1 = 0');

            return;
        }

        if ($allowNull) {
            $query->where(static function (Builder $q) use ($column, $allowed): void {
                $q->whereIn($column, $allowed)->orWhereNull($column);
            });

            return;
        }

        $query->whereIn($column, $allowed);
    }

    /**
     * Filter an unpaginated cached Collection in PHP so warm cache hits stay
     * at zero SQL queries while isolating non-superadmin users to their companies.
     *
     * @template TModel of Model
     *
     * @param  Collection<int, TModel>  $items
     * @param  callable(TModel): ?int  $companyIdResolver
     * @return Collection<int, TModel>
     */
    public static function filterCollection(
        Collection $items,
        callable $companyIdResolver,
        ?User $actor = null,
        bool $allowNull = false
    ): Collection {
        $allowed = self::allowedCompanyIds($actor);
        if ($allowed === null) {
            return $items;
        }

        return $items
            ->filter(static function (Model $item) use ($companyIdResolver, $allowed, $allowNull): bool {
                $companyId = $companyIdResolver($item);
                if ($companyId === null) {
                    return $allowNull;
                }

                return in_array($companyId, $allowed, true);
            })
            ->values();
    }
}
