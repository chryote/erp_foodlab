<?php

namespace App\Providers;

use App\Enums\MenuPermission;
use App\Models\User;
use App\Support\ActiveCompany;
use App\Support\UserAuthzCache;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        require_once app_path('Support/helpers.php');

        $this->app->bind('active_company', static fn () => ActiveCompany::get());
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Gate::define('viewApiDocs', fn (?User $user = null) => app()->environment(['local', 'testing']));

        Gate::before(static function (mixed $user, string $ability): ?bool {
            if (! $user instanceof User) {
                return null;
            }

            $authz = UserAuthzCache::resolve($user);

            if ($authz['is_superadmin']) {
                return true;
            }

            if (MenuPermission::tryFrom($ability) !== null) {
                return in_array($ability, $authz['permissions'], true);
            }

            return null;
        });
    }
}
