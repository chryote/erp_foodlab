<?php

use App\Enums\PaymentInvoiceStatus;
use App\Models\Company;
use App\Models\DefaultPackage;
use App\Models\Expedition;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketInvoice;
use App\Services\HostingerMailService;
use Illuminate\Http\Client\Request as HttpClientRequest;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

describe('Hostinger Email API integration for CMO invoices & contracts', function () {
    beforeEach(function () {
        Cache::flush();
        actingAsErpUser();
    });

    it('sends invoice detail email via Hostinger Mail API on generate-invoice and skips duplicate sends when reused', function () {
        config()->set('mail.hostinger.token', 'test-hostinger-token');
        config()->set('mail.hostinger.base_url', 'https://api.mail.hostinger.com');
        config()->set('mail.hostinger.mailbox_id', null);
        config()->set('mail.hostinger.display_name', 'FoodLab ERP');
        config()->set('mail.hostinger.send_in_tests', true);

        config()->set('midtrans.server_key', 'SB-Mid-server-HOSTINGER');
        config()->set('midtrans.base_url', 'https://api.sandbox.midtrans.com');
        config()->set('midtrans.default_bank', 'mandiri');
        config()->set('midtrans.expiry_minutes', 10);
        config()->set('midtrans.charge_in_tests', true);

        Http::fake([
            'https://api.sandbox.midtrans.com/v2/charge' => Http::response([
                'status_code' => '201',
                'status_message' => 'Success, Mandiri Bill transaction is created',
                'transaction_status' => 'pending',
                'biller_code' => '70012',
                'bill_key' => '556677889900',
                'expiry_time' => now('Asia/Jakarta')->addMinutes(10)->format('Y-m-d H:i:s'),
            ], 200),
            'https://api.mail.hostinger.com/api/v1/me' => Http::response([
                'data' => [
                    'orderResourceId' => 'ORtest123',
                    'mailboxes' => [
                        [
                            'resourceId' => 'ACtestmailbox01',
                            'address' => 'production@slarasnusafoodlab.tech',
                        ],
                    ],
                ],
            ], 200),
            'https://api.mail.hostinger.com/api/v1/mailboxes/ACtestmailbox01/send' => Http::response([
                'data' => ['messageId' => 'msg-invoice-001'],
            ], 202),
        ]);

        $company = Company::factory()->create(['name' => 'PT. Hostinger Email Test']);
        $package = DefaultPackage::factory()->create([
            'company_owner_id' => $company->id,
            'price' => 1500000.00,
        ]);
        $expedition = Expedition::factory()->create([
            'company_owner_id' => $company->id,
            'delivery_fee' => 25000.00,
        ]);
        $packet = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'default_package_id' => $package->id,
            'expedition_id' => $expedition->id,
            'name' => 'Sari Hostinger',
            'email' => 'Sari.Mitra@Example.com',
        ]);

        $invoiceRes = $this->postJson("/api/v1/modules/cmo/payment-packets/{$packet->id}/generate-invoice", [])
            ->assertCreated();

        $orderId = $invoiceRes->json('data.order_id');

        Http::assertSent(function (HttpClientRequest $request) use ($orderId): bool {
            if ($request->url() !== 'https://api.mail.hostinger.com/api/v1/mailboxes/ACtestmailbox01/send') {
                return false;
            }

            $body = $request->data();

            return $request->hasHeader('Authorization', 'Bearer test-hostinger-token')
                && ($body['to'] ?? null) === ['sari.mitra@example.com']
                && ($body['displayName'] ?? null) === 'FoodLab ERP'
                && str_contains((string) ($body['subject'] ?? ''), $orderId)
                && str_contains((string) ($body['html'] ?? ''), '70012556677889900')
                && ! str_contains((string) ($body['html'] ?? ''), '70012 - 556677889900')
                && str_contains((string) ($body['html'] ?? ''), 'Rp 1.525.000')
                && trim((string) ($body['text'] ?? '')) !== '';
        });

        // Re-generating with identical parameters reuses VA without sending duplicate email
        $this->postJson("/api/v1/modules/cmo/payment-packets/{$packet->id}/generate-invoice", [])
            ->assertOk()
            ->assertJsonPath('data.order_id', $orderId);

        Http::assertSentCount(3); // 1 Midtrans charge + 1 /v1/me + 1 /send
    });

    it('sends SuratKontrak link via Hostinger Mail API when invoice becomes paid through webhook or sync-midtrans without duplicating on replay', function () {
        config()->set('app.frontend_url', 'https://app.slarasnusafoodlab.tech');
        config()->set('mail.hostinger.token', 'test-hostinger-paid-token');
        config()->set('mail.hostinger.base_url', 'https://api.mail.hostinger.com');
        config()->set('mail.hostinger.mailbox_id', 'ACfixedmailbox99');
        config()->set('mail.hostinger.display_name', 'FoodLab ERP');
        config()->set('mail.hostinger.send_in_tests', true);

        config()->set('midtrans.server_key', 'SB-Mid-server-HOSTINGER-WH');
        config()->set('midtrans.signature_secret_key', 'Mid-server-HOSTINGER-SEC');
        config()->set('midtrans.base_url', 'https://api.sandbox.midtrans.com');

        Http::fake([
            'https://api.mail.hostinger.com/api/v1/mailboxes/ACfixedmailbox99/send' => Http::response([
                'data' => ['messageId' => 'msg-contract-001'],
            ], 202),
            'https://api.sandbox.midtrans.com/v2/INV-HOSTINGER-SYNC/status' => Http::response([
                'status_code' => '200',
                'order_id' => 'INV-HOSTINGER-SYNC',
                'transaction_status' => 'settlement',
                'settlement_time' => '2026-12-02 10:15:00',
                'biller_code' => '70012',
                'bill_key' => '123456789012',
            ], 200),
        ]);

        $company = Company::factory()->create();
        $packet1 = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'name' => 'Andi Webhook',
            'email' => 'andi.webhook@example.com',
        ]);
        PaymentPacketInvoice::factory()->create([
            'company_owner_id' => $company->id,
            'payment_packet_id' => $packet1->id,
            'default_package_id' => $packet1->default_package_id,
            'order_id' => 'INV-HOSTINGER-WH',
            'gross_amount' => 2000000.00,
            'payment_status' => PaymentInvoiceStatus::Pending,
            'paid_at' => null,
        ]);

        $sig = hash('sha512', 'INV-HOSTINGER-WH2002000000.00SB-Mid-server-HOSTINGER-WH');
        $webhookRes = $this->postJson('/api/v1/webhooks/midtrans', [
            'order_id' => 'INV-HOSTINGER-WH',
            'status_code' => '200',
            'gross_amount' => '2000000.00',
            'signature_key' => $sig,
            'transaction_status' => 'settlement',
            'settlement_time' => '2026-12-02 10:05:00',
        ])->assertOk();

        $signingPath1 = (string) $webhookRes->json('data.contract.signing_path');
        $expectedLink1 = 'https://app.slarasnusafoodlab.tech'.$signingPath1;

        Http::assertSent(function (HttpClientRequest $request) use ($expectedLink1): bool {
            $body = $request->data();

            return $request->url() === 'https://api.mail.hostinger.com/api/v1/mailboxes/ACfixedmailbox99/send'
                && ($body['to'] ?? null) === ['andi.webhook@example.com']
                && str_contains((string) ($body['html'] ?? ''), $expectedLink1)
                && str_contains((string) ($body['subject'] ?? ''), 'Surat Kontrak');
        });

        // Replaying already-paid webhook should NOT re-send email
        $this->postJson('/api/v1/webhooks/midtrans', [
            'order_id' => 'INV-HOSTINGER-WH',
            'status_code' => '200',
            'gross_amount' => '2000000.00',
            'signature_key' => $sig,
            'transaction_status' => 'settlement',
            'settlement_time' => '2026-12-02 10:05:00',
        ])->assertOk();

        // Sync-midtrans on a second pending invoice also sends Surat Kontrak link email
        $packet2 = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'name' => 'Budi Sync',
            'email' => 'budi.sync@example.com',
        ]);
        $invoice2 = PaymentPacketInvoice::factory()->create([
            'company_owner_id' => $company->id,
            'payment_packet_id' => $packet2->id,
            'default_package_id' => $packet2->default_package_id,
            'order_id' => 'INV-HOSTINGER-SYNC',
            'gross_amount' => 3500000.00,
            'payment_status' => PaymentInvoiceStatus::Pending,
            'paid_at' => null,
        ]);

        $syncRes = $this->postJson("/api/v1/modules/cmo/payment-packet-invoices/{$invoice2->id}/sync-midtrans")
            ->assertOk();

        $expectedLink2 = 'https://app.slarasnusafoodlab.tech'.(string) $syncRes->json('data.contract.signing_path');

        Http::assertSent(function (HttpClientRequest $request) use ($expectedLink2): bool {
            $body = $request->data();

            return $request->url() === 'https://api.mail.hostinger.com/api/v1/mailboxes/ACfixedmailbox99/send'
                && ($body['to'] ?? null) === ['budi.sync@example.com']
                && str_contains((string) ($body['html'] ?? ''), $expectedLink2);
        });

        // Only 2 Hostinger send requests + 1 Midtrans status GET
        $hostingerSendCount = collect(Http::recorded())
            ->filter(fn (array $pair): bool => $pair[0]->url() === 'https://api.mail.hostinger.com/api/v1/mailboxes/ACfixedmailbox99/send')
            ->count();
        expect($hostingerSendCount)->toBe(2);
    });

    it('connects to live Hostinger Mail API /api/v1/me using configured HOSTINGER_EMAIL_API_TOKEN', function () {
        $liveToken = trim((string) env('HOSTINGER_EMAIL_API_TOKEN', ''));
        if ($liveToken === '') {
            $this->markTestSkipped('HOSTINGER_EMAIL_API_TOKEN is not configured in .env.');
        }

        config()->set('mail.hostinger.token', $liveToken);
        config()->set('mail.hostinger.mailbox_id', null);
        config()->set('mail.hostinger.base_url', 'https://api.mail.hostinger.com');

        $mailbox = app(HostingerMailService::class)->resolveMailbox();

        expect($mailbox['resourceId'])->toBeString()->not->toBeEmpty();
        expect($mailbox['address'])->toBeString()->toContain('@');
    });
});
