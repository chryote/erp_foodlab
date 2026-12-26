<?php

use App\Services\DiscordErrorReporterService;
use Illuminate\Http\Client\Request as HttpClientRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;

describe('Lightweight Discord Error Reporting (Human + Agentic Coder)', function () {
    beforeEach(function () {
        Cache::flush();
        DiscordErrorReporterService::resetInProcessState();

        config([
            'error_reporting.enabled' => true,
            'error_reporting.webhook_url' => 'https://discord.com/api/webhooks/123456/secret-webhook-token',
            'error_reporting.environments' => ['testing'],
            'error_reporting.cooldown_seconds' => 60,
            'error_reporting.dispatch_mode' => 'sync',
        ]);
    });

    it('sends dual human + agentic-coder embeds with repo-relative paths and secret redaction', function () {
        Http::fake([
            'https://discord.com/api/webhooks/*' => Http::response(null, 204),
        ]);

        $reporter = app(DiscordErrorReporterService::class);
        $request = Request::create('/api/v1/modules/cfo/expense-items?token=supersecret&page=2', 'POST', [
            'password' => 'my-secret-password',
            'company_id' => 7,
            'amount' => 50000,
        ]);
        $request->headers->set('X-Active-Company-Id', '7');

        $exception = new RuntimeException('Failed with Bearer abc.def.ghi against mysql://root:pass123@mysql:3306/erp');
        $reporter->reportThrowable($exception, $request);

        Http::assertSentCount(1);
        Http::assertSent(function (HttpClientRequest $req): bool {
            $body = $req->data();
            $embeds = $body['embeds'] ?? [];
            if (count($embeds) !== 2) {
                return false;
            }

            $humanEmbed = $embeds[0];
            $agentEmbed = $embeds[1];

            expect($humanEmbed['title'])->toContain('[TESTING] [BACKEND] RuntimeException:');
            expect($humanEmbed['title'])->not->toContain('abc.def.ghi');
            expect($humanEmbed['title'])->not->toContain('pass123');
            expect($humanEmbed['description'])->toContain('backend/tests/Feature/DiscordErrorReportingTest.php');
            expect($humanEmbed['description'])->toContain('POST /api/v1/modules/cfo/expense-items');

            expect($agentEmbed['title'])->toBe('Agentic Diagnostic Context (erp_error_v1)');
            expect($agentEmbed['description'])->toStartWith("```json\n");
            expect($agentEmbed['description'])->toEndWith("\n```");

            $jsonRaw = substr($agentEmbed['description'], strlen("```json\n"), -strlen("\n```"));
            $decoded = json_decode($jsonRaw, true);

            expect($decoded)->toBeArray();
            expect($decoded['schema'])->toBe('erp_error_v1');
            expect($decoded['source'])->toBe('backend');
            expect($decoded['error']['class'])->toBe(RuntimeException::class);
            expect($decoded['error']['file'])->toBe('backend/tests/Feature/DiscordErrorReportingTest.php');
            expect($decoded['error']['message'])->toContain('Bearer [REDACTED]');
            expect($decoded['error']['message'])->toContain('mysql://[REDACTED]@mysql:3306/erp');
            expect($decoded['http']['query']['token'])->toBe('[REDACTED]');
            expect($decoded['http']['query']['page'])->toBe('2');
            expect($decoded['http']['company_id'])->toBe(7);
            expect($decoded['http']['body_keys'])->toContain('amount');
            expect($decoded['next_step'])->toStartWith('Inspect backend/tests/Feature/DiscordErrorReportingTest.php:');

            return true;
        });
    });

    it('deduplicates repeated exceptions within cooldown and skips 404/422 HTTP noise', function () {
        Http::fake([
            'https://discord.com/api/webhooks/*' => Http::response(null, 204),
        ]);

        Route::middleware('api')->get('/api/v1/_test-crash', function () {
            throw new RuntimeException('Simulated unhandled 500 crash');
        });

        // 404 and 422 must NOT trigger Discord error reports.
        $this->getJson('/api/v1/non-existent-route-xyz')->assertNotFound();
        $this->postJson('/api/v1/error-reports', ['kind' => 'invalid'])->assertUnprocessable();
        Http::assertNothingSent();

        // First 500 triggers one Discord report; immediate second 500 is deduplicated.
        $this->getJson('/api/v1/_test-crash')->assertStatus(500);
        $this->getJson('/api/v1/_test-crash')->assertStatus(500);
        Http::assertSentCount(1);
    });

    it('accepts frontend error reports and formats agentic client context', function () {
        Http::fake([
            'https://discord.com/api/webhooks/*' => Http::response(null, 204),
        ]);

        $user = actingAsErpUser();

        $response = $this->withHeaders([
            'X-Active-Company-Id' => '12',
        ])->postJson('/api/v1/error-reports', [
            'kind' => 'react_error_boundary',
            'name' => 'TypeError',
            'message' => "Cannot read properties of undefined (reading 'map')",
            'route' => '/cfo/12/expense-items',
            'file' => 'http://localhost:5173/src/pages/Dashboard.tsx?t=12345',
            'line' => 142,
            'column' => 18,
            'stack_frames' => [
                'at ExpenseTable (http://localhost:5173/src/modules/CFO/ExpenseTable.tsx?t=99:44:12)',
            ],
            'component_stack' => [
                'at ExpenseTable',
                'at Dashboard',
            ],
            'viewport' => '1440x900',
        ]);

        $response->assertStatus(202)
            ->assertJson([
                'accepted' => true,
                'reported' => true,
            ]);

        Http::assertSentCount(1);
        Http::assertSent(function (HttpClientRequest $req) use ($user): bool {
            $embeds = $req->data()['embeds'] ?? [];
            expect($embeds[0]['title'])->toContain('[TESTING] [FRONTEND] TypeError:');
            expect($embeds[0]['description'])->toContain('frontend/src/pages/Dashboard.tsx:142:18');
            expect($embeds[0]['description'])->toContain('/cfo/12/expense-items');

            $jsonRaw = substr($embeds[1]['description'], strlen("```json\n"), -strlen("\n```"));
            $decoded = json_decode($jsonRaw, true);

            expect($decoded['source'])->toBe('frontend');
            expect($decoded['kind'])->toBe('react_error_boundary');
            expect($decoded['error']['file'])->toBe('frontend/src/pages/Dashboard.tsx');
            expect($decoded['client']['user_id'])->toBe($user->id);
            expect($decoded['client']['company_id'])->toBe(12);
            expect($decoded['component_stack'])->toBe(['at ExpenseTable', 'at Dashboard']);

            return true;
        });
    });

    it('delivers a test alert via artisan error-reporting:test', function () {
        Http::fake([
            'https://discord.com/api/webhooks/*' => Http::response(null, 204),
        ]);

        $this->artisan('error-reporting:test', ['--message' => 'Smoke check'])
            ->expectsOutput('Test error alert delivered to Discord webhook.')
            ->assertExitCode(0);

        Http::assertSentCount(1);
    });
});
