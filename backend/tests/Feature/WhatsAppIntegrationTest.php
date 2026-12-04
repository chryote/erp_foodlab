<?php

use App\Enums\WhatsAppMessageDirection;
use App\Enums\WhatsAppMessageStatus;
use App\Enums\WhatsAppMessageType;
use App\Jobs\SendWhatsAppMessageJob;
use App\Models\Company;
use App\Models\WhatsAppMessage;
use App\Services\WhatsApp\MetaWhatsAppService;
use App\Services\WhatsApp\WhatsAppService;
use App\Support\ActiveCompany;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpClientRequest;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;

uses(RefreshDatabase::class);

describe('Meta Facebook WhatsApp Cloud API groundwork', function () {
    beforeEach(function () {
        Cache::flush();
        ActiveCompany::clear();
    });

    it('requires authentication for ERP WhatsApp endpoints and exposes non-sensitive status & enums', function () {
        $this->getJson('/api/v1/whatsapp/status')->assertUnauthorized();
        $this->getJson('/api/v1/whatsapp/messages')->assertUnauthorized();

        actingAsErpUser();

        config()->set('whatsapp.enabled', true);
        config()->set('whatsapp.access_token', 'EAAG-SECRET-TOKEN');
        config()->set('whatsapp.app_secret', 'super-secret-app-key');
        config()->set('whatsapp.webhook_verify_token', 'verify-secret-token');
        config()->set('whatsapp.phone_number_id', '123456789012345');
        config()->set('whatsapp.business_account_id', '987654321098765');

        $statusRes = $this->getJson('/api/v1/whatsapp/status')
            ->assertOk()
            ->assertJsonPath('data.enabled', true)
            ->assertJsonPath('data.configured', true)
            ->assertJsonPath('data.live_dispatch_ready', true)
            ->assertJsonPath('data.has_access_token', true)
            ->assertJsonPath('data.has_app_secret', true)
            ->assertJsonPath('data.has_webhook_verify_token', true)
            ->assertJsonPath('data.phone_number_id_configured', true)
            ->assertJsonPath('data.business_account_id_configured', true);

        $rawContent = (string) $statusRes->getContent();
        expect($rawContent)
            ->not->toContain('EAAG-SECRET-TOKEN')
            ->not->toContain('super-secret-app-key')
            ->not->toContain('verify-secret-token');

        $this->getJson('/api/v1/whatsapp/enums')
            ->assertOk()
            ->assertJsonPath('data.direction', WhatsAppMessageDirection::options())
            ->assertJsonPath('data.message_type', WhatsAppMessageType::options())
            ->assertJsonPath('data.status', WhatsAppMessageStatus::options());
    });

    it('normalizes Indonesian and international phone numbers to E.164 digits', function () {
        config()->set('whatsapp.default_country_code', '62');
        $client = app(MetaWhatsAppService::class);

        expect($client->normalizePhoneNumber('0812-3456-7890'))->toBe('6281234567890');
        expect($client->normalizePhoneNumber('+62 812 3456 7890'))->toBe('6281234567890');
        expect($client->normalizePhoneNumber('006281234567890'))->toBe('6281234567890');
        expect($client->normalizePhoneNumber('12345'))->toBeNull();
        expect($client->normalizePhoneNumber('abc'))->toBeNull();
        expect($client->normalizePhoneNumber(null))->toBeNull();
    });

    it('records queued dry-run message logs when WhatsApp live dispatch is disabled', function () {
        actingAsErpUser();
        Http::fake();

        config()->set('whatsapp.enabled', false);
        config()->set('whatsapp.send_in_tests', false);

        $company = Company::factory()->create(['name' => 'PT. WA DryRun']);

        $res = $this->postJson('/api/v1/whatsapp/messages/text', [
            'company_id' => $company->id,
            'to' => '0812-9988-7766',
            'body' => "Halo Mitra,\nInvoice Anda sudah siap.",
            'contact_name' => 'Budi Santoso',
            'context_type' => 'payment_packet_invoice',
            'context_id' => 42,
        ])->assertCreated()
            ->assertJsonPath('data.company_id', $company->id)
            ->assertJsonPath('data.direction', 'outbound')
            ->assertJsonPath('data.message_type', 'text')
            ->assertJsonPath('data.status', 'queued')
            ->assertJsonPath('data.recipient_phone', '6281299887766')
            ->assertJsonPath('data.response_payload.mode', 'dry_run');

        expect($res->json('data.body_text'))->toBe("Halo Mitra,\nInvoice Anda sudah siap.");
        Http::assertNothingSent();
    });

    it('dispatches text, template, and media messages to Meta Graph API and respects Idempotency-Key', function () {
        actingAsErpUser();

        config()->set('whatsapp.enabled', true);
        config()->set('whatsapp.send_in_tests', true);
        config()->set('whatsapp.graph_version', 'v22.0');
        config()->set('whatsapp.base_url', 'https://graph.facebook.com');
        config()->set('whatsapp.access_token', 'EAAG-TEST-TOKEN');
        config()->set('whatsapp.phone_number_id', '555000111222');
        config()->set('whatsapp.business_account_id', '777000111222');

        $counter = 0;
        Http::fake(function (HttpClientRequest $request) use (&$counter) {
            if (str_ends_with($request->url(), '/555000111222/messages')) {
                $counter++;

                return Http::response([
                    'messaging_product' => 'whatsapp',
                    'contacts' => [
                        ['input' => $request->data()['to'] ?? '', 'wa_id' => $request->data()['to'] ?? ''],
                    ],
                    'messages' => [
                        ['id' => "wamid.HBgTEST{$counter}"],
                    ],
                ], 200);
            }

            if (str_contains($request->url(), '/777000111222/message_templates')) {
                return Http::response([
                    'data' => [
                        [
                            'name' => 'invoice_payment_reminder',
                            'status' => 'APPROVED',
                            'language' => 'id',
                        ],
                    ],
                    'paging' => ['cursors' => ['before' => 'a', 'after' => 'b']],
                ], 200);
            }

            return Http::response([], 404);
        });

        $company = Company::factory()->create();

        // 1. Text message with Idempotency-Key deduplication
        $textPayload = [
            'company_id' => $company->id,
            'to' => '+62 811 2233 4455',
            'body' => 'Tagihan Anda sebesar Rp 1.500.000',
            'preview_url' => true,
        ];

        $firstText = $this->withHeader('Idempotency-Key', 'wa-text-idem-001')
            ->postJson('/api/v1/whatsapp/messages/text', $textPayload)
            ->assertCreated()
            ->assertJsonPath('data.wamid', 'wamid.HBgTEST1')
            ->assertJsonPath('data.status', 'sent')
            ->assertJsonPath('data.recipient_phone', '6281122334455');

        $replayText = $this->withHeader('Idempotency-Key', 'wa-text-idem-001')
            ->postJson('/api/v1/whatsapp/messages/text', $textPayload)
            ->assertCreated()
            ->assertHeader('X-Idempotency-Replayed', 'true')
            ->assertJsonPath('data.id', $firstText->json('data.id'));

        expect($replayText->json('data.wamid'))->toBe('wamid.HBgTEST1');

        // 2. Template message
        $this->postJson('/api/v1/whatsapp/messages/template', [
            'company_id' => $company->id,
            'to' => '081355667788',
            'template_name' => 'invoice_payment_reminder',
            'language' => 'id',
            'components' => [
                [
                    'type' => 'body',
                    'parameters' => [
                        ['type' => 'text', 'text' => 'INV-CMO-001'],
                    ],
                ],
            ],
        ])->assertCreated()
            ->assertJsonPath('data.message_type', 'template')
            ->assertJsonPath('data.template_name', 'invoice_payment_reminder')
            ->assertJsonPath('data.template_language', 'id')
            ->assertJsonPath('data.wamid', 'wamid.HBgTEST2')
            ->assertJsonPath('data.status', 'sent');

        // 3. Document media message
        $this->postJson('/api/v1/whatsapp/messages/media', [
            'company_id' => $company->id,
            'to' => '081355667788',
            'type' => 'document',
            'media_url' => 'https://cdn.foodlab.test/contracts/kontrak-001.pdf',
            'filename' => 'Surat_Kontrak_001.pdf',
            'caption' => 'Berikut Surat Kontrak Anda.',
        ])->assertCreated()
            ->assertJsonPath('data.message_type', 'document')
            ->assertJsonPath('data.wamid', 'wamid.HBgTEST3')
            ->assertJsonPath('data.status', 'sent');

        // 4. Templates proxy endpoint
        $this->getJson('/api/v1/whatsapp/templates?status=APPROVED')
            ->assertOk()
            ->assertJsonPath('data.0.name', 'invoice_payment_reminder');

        Http::assertSentCount(4); // 1 text + 1 template + 1 document + 1 templates GET
    });

    it('persists failure metadata when Meta Graph API returns an error', function () {
        actingAsErpUser();

        config()->set('whatsapp.enabled', true);
        config()->set('whatsapp.send_in_tests', true);
        config()->set('whatsapp.access_token', 'EAAG-TEST-TOKEN');
        config()->set('whatsapp.phone_number_id', '555000111222');

        Http::fake([
            'https://graph.facebook.com/v22.0/555000111222/messages' => Http::response([
                'error' => [
                    'message' => '(#131030) Recipient phone number not in allowed list',
                    'type' => 'OAuthException',
                    'code' => 131030,
                ],
            ], 400),
        ]);

        $this->postJson('/api/v1/whatsapp/messages/text', [
            'to' => '081200009999',
            'body' => 'Test failure audit',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['whatsapp']);

        $failed = WhatsAppMessage::query()->latest('id')->firstOrFail();
        expect($failed->status)->toBe(WhatsAppMessageStatus::Failed);
        expect($failed->error_code)->toBe('131030');
        expect($failed->error_message)->toContain('131030');
        expect($failed->failed_at)->not->toBeNull();
    });

    it('queues SendWhatsAppMessageJob when queue=true and dispatches when job runs', function () {
        actingAsErpUser();
        Queue::fake();

        config()->set('whatsapp.enabled', true);
        config()->set('whatsapp.send_in_tests', true);
        config()->set('whatsapp.access_token', 'EAAG-TEST-TOKEN');
        config()->set('whatsapp.phone_number_id', '555000111222');

        $res = $this->postJson('/api/v1/whatsapp/messages/text', [
            'to' => '081211112222',
            'body' => 'Queued message test',
            'queue' => true,
        ])->assertCreated()
            ->assertJsonPath('data.status', 'queued');

        $messageId = (int) $res->json('data.id');
        Queue::assertPushed(SendWhatsAppMessageJob::class, fn (SendWhatsAppMessageJob $job): bool => $job->whatsAppMessageId === $messageId);

        Http::fake([
            'https://graph.facebook.com/v22.0/555000111222/messages' => Http::response([
                'messaging_product' => 'whatsapp',
                'messages' => [['id' => 'wamid.QUEUED001']],
            ], 200),
        ]);

        (new SendWhatsAppMessageJob($messageId))->handle(app(WhatsAppService::class));

        $updated = WhatsAppMessage::query()->findOrFail($messageId);
        expect($updated->status)->toBe(WhatsAppMessageStatus::Sent);
        expect($updated->wamid)->toBe('wamid.QUEUED001');
    });

    it('verifies Meta webhook challenge and enforces X-Hub-Signature-256 for status and inbound ingestion', function () {
        config()->set('whatsapp.enabled', true);
        config()->set('whatsapp.send_in_tests', true);
        config()->set('whatsapp.access_token', 'EAAG-TEST-TOKEN');
        config()->set('whatsapp.phone_number_id', '555000111222');
        config()->set('whatsapp.app_secret', 'meta-app-secret-123');
        config()->set('whatsapp.webhook_verify_token', 'meta-verify-token-xyz');

        // 1. GET webhook challenge verification
        $this->get('/api/v1/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=112233')
            ->assertForbidden();

        $this->get('/api/v1/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=meta-verify-token-xyz&hub.challenge=CHALLENGE_9988')
            ->assertOk()
            ->assertSee('CHALLENGE_9988', false);

        // Seed an outbound message to receive status callbacks
        $company = Company::factory()->create();
        $outbound = WhatsAppMessage::factory()->create([
            'company_id' => $company->id,
            'wamid' => 'wamid.OUTBOUND_TRACK_1',
            'direction' => WhatsAppMessageDirection::Outbound,
            'status' => WhatsAppMessageStatus::Sent,
            'phone_number_id' => '555000111222',
        ]);

        // 2. Reject invalid HMAC signature
        $this->postJson('/api/v1/webhooks/whatsapp', ['object' => 'whatsapp_business_account'])
            ->assertForbidden();

        // 3. Valid signed webhook: status delivered -> read + inbound message
        $webhookPayload = [
            'object' => 'whatsapp_business_account',
            'entry' => [
                [
                    'id' => 'WABA_1',
                    'changes' => [
                        [
                            'field' => 'messages',
                            'value' => [
                                'messaging_product' => 'whatsapp',
                                'metadata' => [
                                    'display_phone_number' => '6281100000001',
                                    'phone_number_id' => '555000111222',
                                ],
                                'statuses' => [
                                    [
                                        'id' => 'wamid.OUTBOUND_TRACK_1',
                                        'status' => 'read',
                                        'timestamp' => '1764660000',
                                    ],
                                    [
                                        // Out-of-order older event must NOT downgrade read -> delivered
                                        'id' => 'wamid.OUTBOUND_TRACK_1',
                                        'status' => 'delivered',
                                        'timestamp' => '1764659900',
                                    ],
                                ],
                                'contacts' => [
                                    [
                                        'profile' => ['name' => 'Siti Mitra'],
                                        'wa_id' => '6281277778888',
                                    ],
                                ],
                                'messages' => [
                                    [
                                        'from' => '6281277778888',
                                        'id' => 'wamid.INBOUND_001',
                                        'timestamp' => '1764660100',
                                        'type' => 'text',
                                        'text' => ['body' => 'Halo, bukti transfer sudah dikirim.'],
                                    ],
                                ],
                            ],
                        ],
                    ],
                ],
            ],
        ];

        $rawJson = json_encode($webhookPayload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        $sig = 'sha256='.hash_hmac('sha256', (string) $rawJson, 'meta-app-secret-123');

        $this->call(
            'POST',
            '/api/v1/webhooks/whatsapp',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_ACCEPT' => 'application/json',
                'HTTP_X_HUB_SIGNATURE_256' => $sig,
            ],
            $rawJson
        )->assertOk()
            ->assertJsonPath('status', 'ok')
            ->assertJsonPath('data.processed_statuses', 2)
            ->assertJsonPath('data.processed_messages', 1);

        $outbound->refresh();
        expect($outbound->status)->toBe(WhatsAppMessageStatus::Read);
        expect($outbound->read_at)->not->toBeNull();
        expect($outbound->delivered_at)->not->toBeNull();

        $inbound = WhatsAppMessage::query()->where('wamid', 'wamid.INBOUND_001')->firstOrFail();
        expect($inbound->direction)->toBe(WhatsAppMessageDirection::Inbound);
        expect($inbound->status)->toBe(WhatsAppMessageStatus::Received);
        expect($inbound->company_id)->toBe($company->id);
        expect($inbound->sender_phone)->toBe('6281277778888');
        expect($inbound->contact_name)->toBe('Siti Mitra');
        expect($inbound->body_text)->toBe('Halo, bukti transfer sudah dikirim.');

        // Replay of the exact same webhook must deduplicate inbound message cleanly
        $this->call(
            'POST',
            '/api/v1/webhooks/whatsapp',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_ACCEPT' => 'application/json',
                'HTTP_X_HUB_SIGNATURE_256' => $sig,
            ],
            $rawJson
        )->assertOk()
            ->assertJsonPath('data.processed_messages', 0);

        expect(WhatsAppMessage::query()->where('wamid', 'wamid.INBOUND_001')->count())->toBe(1);

        // Mark inbound message as read through authenticated ERP endpoint
        actingAsErpUser();
        Http::fake([
            'https://graph.facebook.com/v22.0/555000111222/messages' => Http::response(['success' => true], 200),
        ]);

        $this->postJson("/api/v1/whatsapp/messages/{$inbound->id}/read")
            ->assertOk()
            ->assertJsonPath('data.status', 'read');
    });

    it('supports IndexQuery filters, active_company scoping, warm cache zero-query reads, and soft delete', function () {
        actingAsErpUser();

        $companyA = Company::factory()->create(['name' => 'PT. WA Alpha']);
        $companyB = Company::factory()->create(['name' => 'PT. WA Beta']);

        $msgA = WhatsAppMessage::factory()->create([
            'company_id' => $companyA->id,
            'direction' => WhatsAppMessageDirection::Outbound,
            'status' => WhatsAppMessageStatus::Sent,
            'recipient_phone' => '6281210001000',
            'body_text' => 'Alpha invoice ready',
        ]);
        WhatsAppMessage::factory()->create([
            'company_id' => $companyB->id,
            'direction' => WhatsAppMessageDirection::Inbound,
            'status' => WhatsAppMessageStatus::Received,
            'recipient_phone' => '6281220002000',
            'body_text' => 'Beta inquiry',
        ]);

        // Filter & search
        $this->getJson('/api/v1/whatsapp/messages?direction=outbound&search=Alpha')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $msgA->id);

        // Active company scoping
        $this->postJson('/api/v1/active-company', ['company_id' => $companyA->id])->assertOk();
        $this->getJson('/api/v1/whatsapp/messages?active_company=1')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.company_id', $companyA->id);

        // Warm cache hit executes 0 SQL queries
        $this->getJson('/api/v1/whatsapp/messages')->assertOk();

        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->getJson('/api/v1/whatsapp/messages')->assertOk();
        $warmQueries = DB::getQueryLog();
        DB::disableQueryLog();

        expect($warmQueries)->toHaveCount(0);

        // Show & soft delete
        $this->getJson("/api/v1/whatsapp/messages/{$msgA->id}")
            ->assertOk()
            ->assertJsonMissingPath('data.active_flag');

        $this->deleteJson("/api/v1/whatsapp/messages/{$msgA->id}")->assertOk();
        $this->assertSoftDeleted('whatsapp_messages', ['id' => $msgA->id]);
    });

    it('seeds WhatsAppMessage records idempotently with valid company relations', function () {
        $this->seed(\Database\Seeders\DatabaseSeeder::class);
        $this->seed(\Database\Seeders\DatabaseSeeder::class);

        expect(WhatsAppMessage::query()->count())->toBeGreaterThanOrEqual(2);
        expect(WhatsAppMessage::query()->whereHas('company')->count())->toBeGreaterThanOrEqual(2);
        expect(WhatsAppMessage::query()->whereDoesntHave('company')->count())->toBe(0);
    });
});
