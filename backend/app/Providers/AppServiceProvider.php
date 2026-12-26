<?php

namespace App\Providers;

use App\Enums\MenuPermission;
use App\Models\User;
use App\Services\DiscordErrorReporterService;
use App\Support\ActiveCompany;
use App\Support\UserAuthzCache;
use Illuminate\Queue\Events\JobFailed;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Queue;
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

        Queue::failing(static function (JobFailed $event): void {
            app(DiscordErrorReporterService::class)->reportThrowable(
                $event->exception,
                null,
                [
                    'kind' => 'queue_job_failed',
                    'queue' => $event->job->getQueue(),
                    'connection' => $event->connectionName,
                    'job_name' => $event->job->resolveName(),
                    'job_id' => $event->job->getJobId(),
                ]
            );
        });
    }
}
