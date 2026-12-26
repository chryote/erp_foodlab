<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\MetricsCollectorService;
use App\Support\UserAuthzCache;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Symfony\Component\HttpFoundation\IpUtils;

class MetricsController extends Controller
{
    public function __invoke(Request $request, MetricsCollectorService $metricsCollector): Response|JsonResponse
    {
        if (! $this->isAuthorized($request)) {
            return response()->json([
                'message' => 'Forbidden.',
            ], 403);
        }

        return response(
            $metricsCollector->renderPrometheusText(),
            200,
            ['Content-Type' => 'text/plain; version=0.0.4; charset=UTF-8']
        );
    }

    private function isAuthorized(Request $request): bool
    {
        if (app()->environment(['local', 'testing'])) {
            return true;
        }

        $configuredToken = trim((string) config('prometheus.metrics_token', ''));
        $bearer = $request->bearerToken();
        if ($configuredToken !== '' && is_string($bearer) && hash_equals($configuredToken, $bearer)) {
            return true;
        }

        $user = $request->user('sanctum');
        if ($user instanceof User && UserAuthzCache::resolve($user)['is_superadmin']) {
            return true;
        }

        // Allow internal Docker/private Prometheus scraping directly (without X-Forwarded-For from public ingress).
        $remoteAddr = (string) $request->server('REMOTE_ADDR', '');
        $hasForwardedFor = $request->headers->has('X-Forwarded-For') || $request->headers->has('Forwarded');
        if (
            ! $hasForwardedFor
            && $remoteAddr !== ''
            && IpUtils::checkIp($remoteAddr, ['127.0.0.1', '::1', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'])
        ) {
            return true;
        }

        return false;
    }
}
