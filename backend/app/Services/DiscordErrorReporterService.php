<?php

namespace App\Services;

use App\Jobs\SendDiscordErrorReportJob;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

class DiscordErrorReporterService
{
    private const MAX_EMBED_TITLE = 256;

    private const MAX_EMBED_DESCRIPTION = 3800;

    private const MAX_FIELD_VALUE = 1024;

    private const SENSITIVE_KEY_PATTERN = '/(pass(word)?|secret|token|key|auth(orization)?|cookie|session|signature|otp|pin|nik(_ktp)?|ktp|npwp|cvv|card)/i';

    /** @var array<string, int> */
    private static array $inProcessSeen = [];

    private static bool $reporting = false;

    public function isEnabled(): bool
    {
        if (! (bool) config('error_reporting.enabled', true)) {
            return false;
        }

        $webhookUrl = $this->webhookUrl();
        if ($webhookUrl === null) {
            return false;
        }

        $allowedEnvs = (array) config('error_reporting.environments', []);
        if ($allowedEnvs !== [] && ! app()->environment($allowedEnvs)) {
            return false;
        }

        return true;
    }

    /**
     * @param  array<string, mixed>  $extra
     */
    public function reportThrowable(Throwable $e, ?Request $request = null, array $extra = []): void
    {
        if (self::$reporting || ! $this->isEnabled()) {
            return;
        }

        self::$reporting = true;

        try {
            $kind = is_string($extra['kind'] ?? null) ? $extra['kind'] : ($request !== null ? 'http_exception' : 'unhandled_exception');
            $repoFile = $this->normalizeBackendPath($e->getFile());
            $line = $e->getLine();
            $message = $this->redactString($e->getMessage());
            $class = $e::class;
            $shortClass = class_basename($class);

            $routeOrJob = $this->resolveBackendContextKey($request, $extra);
            $fingerprint = $this->fingerprint(['backend', $kind, $class, $repoFile, (string) $line, $routeOrJob]);

            $suppressedCount = $this->claimReportSlot($fingerprint);
            if ($suppressedCount === null) {
                return;
            }

            $frames = $this->extractBackendFrames($e);
            $httpContext = $this->extractRequestContext($request);
            $jobContext = $this->extractJobContext($extra);
            $previous = $e->getPrevious() !== null ? [
                'class' => $e->getPrevious()::class,
                'message' => Str::limit($this->redactString($e->getPrevious()->getMessage()), 240, '...'),
                'file' => $this->normalizeBackendPath($e->getPrevious()->getFile()),
                'line' => $e->getPrevious()->getLine(),
            ] : null;

            $env = (string) config('app.env', 'unknown');
            $release = $this->resolveRelease();
            $timestamp = now('UTC')->toIso8601String();

            $agentPayload = array_filter([
                'schema' => 'erp_error_v1',
                'fingerprint' => $fingerprint,
                'source' => 'backend',
                'kind' => $kind,
                'env' => $env,
                'release' => $release,
                'timestamp' => $timestamp,
                'suppressed_since_last' => $suppressedCount > 0 ? $suppressedCount : null,
                'error' => [
                    'class' => $class,
                    'message' => Str::limit($message, 500, '...'),
                    'file' => $repoFile,
                    'line' => $line,
                ],
                'http' => $httpContext,
                'job' => $jobContext,
                'app_frames' => $frames['app'],
                'vendor_top_frame' => $frames['vendor_top'],
                'previous_error' => $previous,
                'next_step' => "Inspect {$repoFile}:{$line}",
            ], static fn (mixed $v): bool => $v !== null && $v !== []);

            $locationSummary = $this->formatLocationSummary($repoFile, $line, $httpContext, $jobContext);
            $actorSummary = $this->formatActorSummary(
                $httpContext['user_id'] ?? null,
                $httpContext['company_id'] ?? null,
                $jobContext !== null ? 'queue-worker' : 'guest'
            );

            $payload = $this->buildDiscordPayload(
                env: $env,
                source: 'BACKEND',
                titleBody: "{$shortClass}: ".($message !== '' ? $message : '(no message)'),
                color: 0xEF4444,
                locationSummary: $locationSummary,
                actorSummary: $actorSummary,
                fingerprint: $fingerprint,
                suppressedCount: $suppressedCount,
                appFrames: $frames['app'] !== [] ? $frames['app'] : array_filter([$frames['vendor_top']]),
                release: $release,
                timestamp: $timestamp,
                agentPayload: $agentPayload,
            );

            $this->dispatchPayload($payload);
        } catch (Throwable) {
            // Never let error reporting interrupt or recurse into app execution.
        } finally {
            self::$reporting = false;
        }
    }

    /**
     * @param  array<string, mixed>  $report
     */
    public function reportFrontendError(array $report, ?Request $request = null): bool
    {
        if (self::$reporting || ! $this->isEnabled()) {
            return false;
        }

        self::$reporting = true;

        try {
            $kind = (string) ($report['kind'] ?? 'frontend_error');
            $errorName = (string) ($report['name'] ?? 'Error');
            $message = $this->redactString((string) ($report['message'] ?? 'Unknown frontend error'));
            $route = (string) ($report['route'] ?? '/');
            $rawFrames = array_values(array_filter(
                array_map(fn (mixed $frame): string => $this->normalizeFrontendFrame((string) $frame), (array) ($report['stack_frames'] ?? [])),
                static fn (string $frame): bool => $frame !== ''
            ));
            $appFrames = array_slice($rawFrames, 0, 6);

            $file = isset($report['file']) && is_string($report['file']) && $report['file'] !== ''
                ? $this->normalizeFrontendPath($report['file'])
                : $this->extractFileFromFrame($appFrames[0] ?? '');
            $line = isset($report['line']) && is_numeric($report['line']) ? (int) $report['line'] : null;
            $column = isset($report['column']) && is_numeric($report['column']) ? (int) $report['column'] : null;

            $componentStack = array_slice(
                array_values(array_filter(
                    array_map(fn (mixed $c): string => Str::limit(trim((string) $c), 140, '...'), (array) ($report['component_stack'] ?? [])),
                    static fn (string $c): bool => $c !== ''
                )),
                0,
                6
            );

            $fingerprint = $this->fingerprint([
                'frontend',
                $kind,
                $errorName,
                $file !== '' ? $file : Str::limit($message, 100, ''),
                (string) ($line ?? 0),
                $route,
            ]);

            $suppressedCount = $this->claimReportSlot($fingerprint);
            if ($suppressedCount === null) {
                return true;
            }

            $authUser = $request?->user('sanctum') ?? $request?->user();
            $userId = $authUser?->getAuthIdentifier();
            $companyId = $authUser !== null ? $this->resolveCompanyId($request, $report['company_id'] ?? null) : null;
            $env = (string) config('app.env', 'unknown');
            $release = $this->resolveRelease();
            $timestamp = now('UTC')->toIso8601String();

            $fileDisplay = $file !== ''
                ? $file.($line !== null ? ':'.$line.($column !== null ? ':'.$column : '') : '')
                : $route;

            $agentPayload = array_filter([
                'schema' => 'erp_error_v1',
                'fingerprint' => $fingerprint,
                'source' => 'frontend',
                'kind' => $kind,
                'env' => $env,
                'release' => $release,
                'timestamp' => $timestamp,
                'suppressed_since_last' => $suppressedCount > 0 ? $suppressedCount : null,
                'error' => array_filter([
                    'class' => $errorName,
                    'message' => Str::limit($message, 500, '...'),
                    'file' => $file !== '' ? $file : null,
                    'line' => $line,
                    'column' => $column,
                ], static fn (mixed $v): bool => $v !== null),
                'client' => array_filter([
                    'route' => $route,
                    'user_id' => $userId,
                    'company_id' => $companyId,
                    'viewport' => isset($report['viewport']) && is_string($report['viewport']) ? $report['viewport'] : null,
                    'user_agent' => $request?->userAgent() ? Str::limit((string) $request->userAgent(), 140, '...') : null,
                    'http_status' => isset($report['http_status']) && is_numeric($report['http_status']) ? (int) $report['http_status'] : null,
                    'endpoint' => isset($report['endpoint']) && is_string($report['endpoint']) ? $this->redactString($report['endpoint']) : null,
                ], static fn (mixed $v): bool => $v !== null && $v !== ''),
                'app_frames' => $appFrames,
                'component_stack' => $componentStack,
                'next_step' => $file !== ''
                    ? "Inspect {$fileDisplay} (route {$route})"
                    : "Inspect frontend route {$route}",
            ], static fn (mixed $v): bool => $v !== null && $v !== []);

            $locationLines = [
                '**Where:** `'.$fileDisplay.'`',
                '**Page:** `'.$route.'` (`'.$kind.'`)',
            ];
            if (! empty($report['endpoint'])) {
                $locationLines[] = '**Endpoint:** `'.Str::limit($this->redactString((string) $report['endpoint']), 120, '...').'`';
            }

            $traceLines = $appFrames !== [] ? $appFrames : $componentStack;

            $payload = $this->buildDiscordPayload(
                env: $env,
                source: 'FRONTEND',
                titleBody: "{$errorName}: ".($message !== '' ? $message : '(no message)'),
                color: 0xF97316,
                locationSummary: implode("\n", $locationLines),
                actorSummary: $this->formatActorSummary($userId, $companyId, 'browser-anon'),
                fingerprint: $fingerprint,
                suppressedCount: $suppressedCount,
                appFrames: $traceLines,
                release: $release,
                timestamp: $timestamp,
                agentPayload: $agentPayload,
            );

            $this->dispatchPayload($payload);

            return true;
        } catch (Throwable) {
            return false;
        } finally {
            self::$reporting = false;
        }
    }

    public function sendTestAlert(?string $message = null): bool
    {
        $webhookUrl = $this->webhookUrl();
        if ($webhookUrl === null) {
            return false;
        }

        $env = (string) config('app.env', 'unknown');
        $release = $this->resolveRelease();
        $timestamp = now('UTC')->toIso8601String();
        $text = $message ?: 'Test diagnostic alert from ERP FoodLab.';

        $payload = $this->buildDiscordPayload(
            env: $env,
            source: 'TEST',
            titleBody: $text,
            color: 0x3B82F6,
            locationSummary: "**Where:** `backend/app/Console/Commands/TestErrorReportingCommand.php`\n**Status:** Webhook connectivity verified",
            actorSummary: 'artisan-cli',
            fingerprint: 'test-alert-000',
            suppressedCount: 0,
            appFrames: ['backend/app/Services/DiscordErrorReporterService.php:1'],
            release: $release,
            timestamp: $timestamp,
            agentPayload: [
                'schema' => 'erp_error_v1',
                'fingerprint' => 'test-alert-000',
                'source' => 'backend',
                'kind' => 'test_alert',
                'env' => $env,
                'release' => $release,
                'timestamp' => $timestamp,
                'error' => [
                    'class' => 'TestAlert',
                    'message' => $text,
                    'file' => 'backend/app/Services/DiscordErrorReporterService.php',
                    'line' => 1,
                ],
                'next_step' => 'No action needed; webhook test succeeded.',
            ],
        );

        $response = Http::timeout((int) config('error_reporting.timeout_seconds', 3))
            ->acceptJson()
            ->asJson()
            ->post($webhookUrl, $payload);

        return $response->successful();
    }

    public static function resetInProcessState(): void
    {
        self::$inProcessSeen = [];
        self::$reporting = false;
    }

    private function webhookUrl(): ?string
    {
        $raw = config('error_reporting.webhook_url');
        if (! is_string($raw)) {
            return null;
        }

        $trimmed = trim($raw);

        return $trimmed !== '' ? $trimmed : null;
    }

    /**
     * Returns suppressed count since last report, or null if currently within cooldown.
     */
    private function claimReportSlot(string $fingerprint): ?int
    {
        $cooldown = max(0, (int) config('error_reporting.cooldown_seconds', 60));
        if ($cooldown === 0) {
            return 0;
        }

        $now = time();
        $lastSeen = self::$inProcessSeen[$fingerprint] ?? null;
        if ($lastSeen !== null && ($now - $lastSeen) < $cooldown) {
            return null;
        }
        self::$inProcessSeen[$fingerprint] = $now;

        $dedupKey = "erp_foodlab:error_report:dedup:{$fingerprint}";
        $suppressedKey = "erp_foodlab:error_report:suppressed:{$fingerprint}";

        try {
            $acquired = Cache::add($dedupKey, 1, $cooldown);
            if (! $acquired) {
                if (Cache::has($suppressedKey)) {
                    Cache::increment($suppressedKey);
                } else {
                    Cache::put($suppressedKey, 1, max($cooldown * 2, 300));
                }

                return null;
            }

            $suppressed = (int) Cache::pull($suppressedKey, 0);

            return max(0, $suppressed);
        } catch (Throwable) {
            // If cache/Redis itself is down, still emit the error using the in-process guard.
            return 0;
        }
    }

    /**
     * @param  array<int, string>  $parts
     */
    private function fingerprint(array $parts): string
    {
        return substr(hash('sha256', implode('|', $parts)), 0, 12);
    }

    /**
     * @param  array<string, mixed>  $extra
     */
    private function resolveBackendContextKey(?Request $request, array $extra): string
    {
        if (isset($extra['job_name']) && is_string($extra['job_name'])) {
            return 'job:'.$extra['job_name'];
        }

        if ($request === null) {
            return 'cli';
        }

        return $request->method().' '.($request->route()?->uri() ?? $request->path());
    }

    /**
     * @return array<string, mixed>|null
     */
    private function extractRequestContext(?Request $request): ?array
    {
        if ($request === null) {
            return null;
        }

        $route = $request->route();
        $action = $route?->getActionName();
        $userId = $request->user('sanctum')?->getAuthIdentifier() ?? $request->user()?->getAuthIdentifier();
        $companyId = $this->resolveCompanyId($request);

        $query = $this->redactArray($request->query());
        $bodyKeys = array_slice(array_keys($request->except(['_token', '_method'])), 0, 20);

        return array_filter([
            'method' => $request->method(),
            'path' => '/'.ltrim($request->path(), '/'),
            'route' => $route?->getName(),
            'action' => is_string($action) && $action !== 'Closure' ? $action : null,
            'query' => $query !== [] ? $query : null,
            'body_keys' => $bodyKeys !== [] ? $bodyKeys : null,
            'user_id' => $userId,
            'company_id' => $companyId,
        ], static fn (mixed $v): bool => $v !== null && $v !== []);
    }

    /**
     * @param  array<string, mixed>  $extra
     * @return array<string, mixed>|null
     */
    private function extractJobContext(array $extra): ?array
    {
        if (! isset($extra['job_name'])) {
            return null;
        }

        return array_filter([
            'name' => $extra['job_name'] ?? null,
            'queue' => $extra['queue'] ?? null,
            'connection' => $extra['connection'] ?? null,
            'job_id' => $extra['job_id'] ?? null,
        ], static fn (mixed $v): bool => $v !== null && $v !== '');
    }

    /**
     * @return array{app: list<string>, vendor_top: ?string}
     */
    private function extractBackendFrames(Throwable $e): array
    {
        $appFrames = [];
        $vendorTop = null;

        $firstFile = $this->normalizeBackendPath($e->getFile());
        $firstLine = $e->getLine();
        if (! $this->isVendorPath($firstFile)) {
            $appFrames[] = "{$firstFile}:{$firstLine}";
        } else {
            $vendorTop = "{$firstFile}:{$firstLine}";
        }

        foreach ($e->getTrace() as $frame) {
            if (! isset($frame['file'], $frame['line'])) {
                continue;
            }

            $file = $this->normalizeBackendPath((string) $frame['file']);
            $line = (int) $frame['line'];
            $symbol = '';
            if (isset($frame['class'], $frame['function'])) {
                $symbol = ' ('.class_basename((string) $frame['class']).'::'.$frame['function'].')';
            } elseif (isset($frame['function'])) {
                $symbol = ' ('.$frame['function'].')';
            }

            if ($this->isVendorPath($file)) {
                $vendorTop ??= "{$file}:{$line}{$symbol}";

                continue;
            }

            $formatted = "{$file}:{$line}{$symbol}";
            if (! in_array($formatted, $appFrames, true)) {
                $appFrames[] = $formatted;
            }

            if (count($appFrames) >= 6) {
                break;
            }
        }

        return [
            'app' => $appFrames,
            'vendor_top' => $vendorTop,
        ];
    }

    private function normalizeBackendPath(string $path): string
    {
        $normalized = str_replace('\\', '/', $path);
        $base = rtrim(str_replace('\\', '/', base_path()), '/').'/';

        if (str_starts_with($normalized, $base)) {
            $relative = substr($normalized, strlen($base));

            return 'backend/'.ltrim($relative, '/');
        }

        return $normalized;
    }

    private function isVendorPath(string $repoPath): bool
    {
        return str_contains($repoPath, '/vendor/') || str_starts_with($repoPath, 'backend/vendor/');
    }

    private function normalizeFrontendPath(string $rawPath): string
    {
        $clean = preg_replace('/\?.*$/', '', trim($rawPath)) ?? trim($rawPath);
        $clean = str_replace('\\', '/', $clean);

        if (preg_match('#/(src/.+)$#', $clean, $matches)) {
            return 'frontend/'.$matches[1];
        }

        if (str_starts_with($clean, 'src/')) {
            return 'frontend/'.$clean;
        }

        return Str::limit($this->redactString($clean), 160, '...');
    }

    private function normalizeFrontendFrame(string $frame): string
    {
        $clean = trim($this->redactString($frame));
        if ($clean === '') {
            return '';
        }

        $clean = preg_replace('#https?://[^/\s]+/#', '', $clean) ?? $clean;
        $clean = preg_replace('/\?[^\s:)]+/', '', $clean) ?? $clean;
        $clean = str_replace('/src/', 'frontend/src/', $clean);
        if (str_starts_with($clean, 'src/')) {
            $clean = 'frontend/'.$clean;
        }

        return Str::limit($clean, 180, '...');
    }

    private function extractFileFromFrame(string $frame): string
    {
        if (preg_match('#(frontend/src/[^:\s)]+)#', $frame, $matches)) {
            return $matches[1];
        }

        return '';
    }

    private function resolveCompanyId(?Request $request, mixed $fallback = null): ?int
    {
        if ($request !== null) {
            $headerCompany = $request->header('X-Active-Company-Id');
            if (is_string($headerCompany) && ctype_digit(trim($headerCompany))) {
                return (int) trim($headerCompany);
            }
        }

        if (is_numeric($fallback)) {
            return (int) $fallback;
        }

        return null;
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function redactArray(array $data): array
    {
        $result = [];
        $count = 0;

        foreach ($data as $key => $value) {
            if ($count >= 15) {
                break;
            }
            $count++;

            $keyStr = (string) $key;
            if (preg_match(self::SENSITIVE_KEY_PATTERN, $keyStr) === 1) {
                $result[$keyStr] = '[REDACTED]';

                continue;
            }

            if (is_array($value)) {
                $result[$keyStr] = $this->redactArray($value);
            } elseif (is_string($value)) {
                $result[$keyStr] = Str::limit($this->redactString($value), 120, '...');
            } elseif (is_scalar($value) || $value === null) {
                $result[$keyStr] = $value;
            }
        }

        return $result;
    }

    private function redactString(string $value): string
    {
        $redacted = preg_replace('/Bearer\s+[A-Za-z0-9\-._~+\/]+=*/i', 'Bearer [REDACTED]', $value) ?? $value;
        $redacted = preg_replace('/\b(?:SB-)?Mid-server-[A-Za-z0-9_-]+/i', '[REDACTED_MIDTRANS_KEY]', $redacted) ?? $redacted;
        $redacted = preg_replace('/\bEAAG[A-Za-z0-9_-]+/', '[REDACTED_META_TOKEN]', $redacted) ?? $redacted;
        $redacted = preg_replace('#https://discord(?:app)?\.com/api/webhooks/\d+/[^\s]+#i', 'https://discord.com/api/webhooks/[REDACTED]', $redacted) ?? $redacted;
        $redacted = preg_replace('#([a-z][a-z0-9+.-]*://)([^:@/\s]+):([^@/\s]+)@#i', '$1[REDACTED]@', $redacted) ?? $redacted;

        return $redacted;
    }

    /**
     * @param  array<string, mixed>|null  $httpContext
     * @param  array<string, mixed>|null  $jobContext
     */
    private function formatLocationSummary(string $repoFile, int $line, ?array $httpContext, ?array $jobContext): string
    {
        $lines = ["**Where:** `{$repoFile}:{$line}`"];

        if ($httpContext !== null) {
            $routeSuffix = isset($httpContext['route']) ? " (`{$httpContext['route']}`)" : '';
            $lines[] = "**Route:** `{$httpContext['method']} {$httpContext['path']}`{$routeSuffix}";
        } elseif ($jobContext !== null) {
            $queue = $jobContext['queue'] ?? 'default';
            $lines[] = "**Job:** `{$jobContext['name']}` (`queue: {$queue}`)";
        } else {
            $lines[] = '**Context:** `cli / background`';
        }

        return implode("\n", $lines);
    }

    private function formatActorSummary(mixed $userId, mixed $companyId, string $fallback): string
    {
        $parts = [];
        if ($userId !== null) {
            $parts[] = "user_id={$userId}";
        }
        if ($companyId !== null) {
            $parts[] = "company_id={$companyId}";
        }

        return $parts !== [] ? implode(' | ', $parts) : $fallback;
    }

    /**
     * @param  array<int, string>  $appFrames
     * @param  array<string, mixed>  $agentPayload
     * @return array<string, mixed>
     */
    private function buildDiscordPayload(
        string $env,
        string $source,
        string $titleBody,
        int $color,
        string $locationSummary,
        string $actorSummary,
        string $fingerprint,
        int $suppressedCount,
        array $appFrames,
        ?string $release,
        string $timestamp,
        array $agentPayload,
    ): array {
        $title = Str::limit('['.strtoupper($env)."] [{$source}] {$titleBody}", self::MAX_EMBED_TITLE, '...');
        $fingerprintText = "`{$fingerprint}`".($suppressedCount > 0 ? " (+{$suppressedCount} suppressed)" : '');

        $fields = [
            [
                'name' => 'Actor',
                'value' => Str::limit($actorSummary, self::MAX_FIELD_VALUE, '...'),
                'inline' => true,
            ],
            [
                'name' => 'Fingerprint',
                'value' => Str::limit($fingerprintText, self::MAX_FIELD_VALUE, '...'),
                'inline' => true,
            ],
        ];

        if ($appFrames !== []) {
            $stackBody = "```\n".implode("\n", array_slice($appFrames, 0, 5))."\n```";
            $fields[] = [
                'name' => 'App Stack',
                'value' => Str::limit($stackBody, self::MAX_FIELD_VALUE - 4, "\n```"),
                'inline' => false,
            ];
        }

        $footerParts = ['ERP FoodLab', $env];
        if ($release !== null) {
            $footerParts[] = $release;
        }

        $humanEmbed = [
            'title' => $title,
            'color' => $color,
            'description' => Str::limit($locationSummary, 1600, '...'),
            'fields' => $fields,
            'footer' => ['text' => implode(' • ', $footerParts)],
            'timestamp' => $timestamp,
        ];

        $agentEmbed = [
            'title' => 'Agentic Diagnostic Context (erp_error_v1)',
            'color' => 0x334155,
            'description' => $this->encodeBoundedAgentJson($agentPayload),
        ];

        return [
            'username' => (string) config('error_reporting.username', 'ERP FoodLab Error Bot'),
            'embeds' => [$humanEmbed, $agentEmbed],
        ];
    }

    /**
     * Ensures the JSON code block always fits inside Discord's embed limits and remains valid JSON.
     *
     * @param  array<string, mixed>  $agentPayload
     */
    private function encodeBoundedAgentJson(array $agentPayload): string
    {
        $maxJsonLength = self::MAX_EMBED_DESCRIPTION - 12; // Reserve space for ```json\n...\n```

        $json = json_encode($agentPayload, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) ?: '{}';
        if (strlen($json) <= $maxJsonLength) {
            return "```json\n{$json}\n```";
        }

        // Progressively trim lower-priority arrays while keeping valid JSON.
        unset($agentPayload['previous_error']);
        if (isset($agentPayload['app_frames']) && is_array($agentPayload['app_frames'])) {
            $agentPayload['app_frames'] = array_slice($agentPayload['app_frames'], 0, 3);
        }
        if (isset($agentPayload['component_stack']) && is_array($agentPayload['component_stack'])) {
            $agentPayload['component_stack'] = array_slice($agentPayload['component_stack'], 0, 3);
        }

        $json = json_encode($agentPayload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) ?: '{}';
        if (strlen($json) <= $maxJsonLength) {
            return "```json\n{$json}\n```";
        }

        if (isset($agentPayload['error']['message'])) {
            $agentPayload['error']['message'] = Str::limit((string) $agentPayload['error']['message'], 160, '...');
        }
        unset($agentPayload['http']['query'], $agentPayload['client']['user_agent']);

        $json = json_encode($agentPayload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) ?: '{}';
        if (strlen($json) > $maxJsonLength) {
            $json = json_encode([
                'schema' => 'erp_error_v1',
                'fingerprint' => $agentPayload['fingerprint'] ?? 'unknown',
                'source' => $agentPayload['source'] ?? 'unknown',
                'error' => $agentPayload['error'] ?? [],
                'next_step' => $agentPayload['next_step'] ?? '',
            ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) ?: '{}';
        }

        return "```json\n{$json}\n```";
    }

    private function resolveRelease(): ?string
    {
        $configured = config('error_reporting.release');
        if (is_string($configured) && trim($configured) !== '') {
            return trim($configured);
        }

        $gitHead = base_path('../.git/HEAD');
        if (! is_file($gitHead)) {
            $gitHead = base_path('.git/HEAD');
        }

        if (! is_file($gitHead)) {
            return null;
        }

        $headContents = trim((string) @file_get_contents($gitHead));
        if ($headContents === '') {
            return null;
        }

        if (str_starts_with($headContents, 'ref: ')) {
            $refPath = dirname($gitHead).DIRECTORY_SEPARATOR.str_replace('/', DIRECTORY_SEPARATOR, substr($headContents, 5));
            if (is_file($refPath)) {
                $sha = trim((string) @file_get_contents($refPath));

                return $sha !== '' ? 'git:'.substr($sha, 0, 7) : null;
            }

            return 'branch:'.basename(substr($headContents, 5));
        }

        return 'git:'.substr($headContents, 0, 7);
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function dispatchPayload(array $payload): void
    {
        $webhookUrl = $this->webhookUrl();
        if ($webhookUrl === null) {
            return;
        }

        $timeout = max(1, (int) config('error_reporting.timeout_seconds', 3));
        $mode = (string) config('error_reporting.dispatch_mode', 'terminating');

        if ($mode === 'queue') {
            SendDiscordErrorReportJob::dispatch($payload, $webhookUrl, $timeout)
                ->onQueue((string) config('error_reporting.queue_name', 'default'));

            return;
        }

        if ($mode === 'sync') {
            $this->postToDiscord($webhookUrl, $payload, $timeout);

            return;
        }

        app()->terminating(function () use ($webhookUrl, $payload, $timeout): void {
            $this->postToDiscord($webhookUrl, $payload, $timeout);
        });
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function postToDiscord(string $webhookUrl, array $payload, int $timeout): void
    {
        try {
            Http::timeout($timeout)
                ->acceptJson()
                ->asJson()
                ->post($webhookUrl, $payload);
        } catch (Throwable) {
            // Swallow transport failures so error reporting never cascades.
        }
    }
}
