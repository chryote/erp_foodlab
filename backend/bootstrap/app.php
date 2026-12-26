<?php

use App\Http\Middleware\EnforceIdempotencyKey;
use App\Http\Middleware\ForceJsonResponse;
use App\Http\Middleware\RecordPrometheusMetrics;
use App\Services\DiscordErrorReporterService;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Spatie\Permission\Middleware\PermissionMiddleware;
use Spatie\Permission\Middleware\RoleMiddleware;
use Spatie\Permission\Middleware\RoleOrPermissionMiddleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        $middleware->trustProxies(at: [
            '127.0.0.1',
            '::1',
            '10.0.0.0/8',
            '172.16.0.0/12',
            '192.168.0.0/16',
        ]);

        $middleware->prepend(ForceJsonResponse::class);

        $middleware->redirectGuestsTo(
            fn (Request $request) => $request->is('api', 'api/*') ? null : '/'
        );

        $middleware->alias([
            'role' => RoleMiddleware::class,
            'permission' => PermissionMiddleware::class,
            'role_or_permission' => RoleOrPermissionMiddleware::class,
        ]);

        $middleware->api(append: [
            RecordPrometheusMetrics::class,
            EnforceIdempotencyKey::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request, Throwable $e): bool => $request->is('api', 'api/*') || $request->expectsJson()
        );

        $exceptions->report(function (Throwable $e) {
            app(DiscordErrorReporterService::class)->reportThrowable(
                $e,
                app()->bound('request') ? request() : null
            );
        });

        $exceptions->render(function (AuthenticationException $exception, Request $request) {
            if ($request->is('api', 'api/*')) {
                return response()->json([
                    'message' => 'Unauthenticated.',
                ], 401);
            }
        });

        $exceptions->render(function (UniqueConstraintViolationException $exception, Request $request) {
            if ($request->is('api', 'api/*')) {
                return response()->json([
                    'message' => 'A duplicate active record already exists.',
                    'errors' => [
                        'duplicate' => ['A duplicate active record already exists.'],
                    ],
                ], 422);
            }
        });
    })->create();
