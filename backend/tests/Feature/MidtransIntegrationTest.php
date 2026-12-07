<?php

use App\Enums\ContractDocumentType;
use App\Enums\PaymentInvoiceStatus;
use App\Models\Company;
use App\Models\DefaultPackage;
use App\Models\Expedition;
use App\Models\KabupatenKota;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketContract;
use App\Models\PaymentPacketContractDocument;
use App\Models\PaymentPacketInvoice;
use App\Models\Provinsi;
use App\Modules\CMO\Services\CmoService;
use App\Modules\CMO\Services\PaymentPacketInvoiceService;
use App\Modules\CMO\Services\PaymentPacketService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;

describe('Midtrans CMO PaymentPacketInvoice integration', function () {
    beforeEach(function () {
        Cache::flush();
        actingAsErpUser();
    });

    it('charges Midtrans VA on generate-invoice across BCA, Permata, and Mandiri, and re-charges with a new order_id when amount or bank changes', function () {
        config()->set('midtrans.server_key', 'SB-Mid-server-TESTKEY');
        config()->set('midtrans.signature_secret_key', 'Mid-server-TESTSECRET');
        config()->set('midtrans.base_url', 'https://api.sandbox.midtrans.com');
        config()->set('midtrans.charge_in_tests', true);

        Http::fake([
            'https://api.sandbox.midtrans.com/v2/charge' => Http::sequence()
                ->push([
                    'status_code' => '201',
                    'status_message' => 'Success, Bank Transfer transaction is created',
                    'transaction_status' => 'pending',
                    'va_numbers' => [
                        ['bank' => 'bca', 'va_number' => '29150000111222333'],
                    ],
                    'expiry_time' => now('Asia/Jakarta')->addMinutes(10)->format('Y-m-d H:i:s'),
                ], 200)
                ->push([
                    'status_code' => '201',
                    'status_message' => 'Success, Mandiri Bill transaction is created',
                    'transaction_status' => 'pending',
                    'biller_code' => '70012',
                    'bill_key' => '998877665544',
                    'expiry_time' => now('Asia/Jakarta')->addMinutes(15)->format('Y-m-d H:i:s'),
                ], 200)
                ->push([
                    'status_code' => '201',
                    'status_message' => 'Success, Permata VA transaction is created',
                    'transaction_status' => 'pending',
                    'permata_va_number' => '8855001122334455',
                    'expiry_time' => now('Asia/Jakarta')->addMinutes(20)->format('Y-m-d H:i:s'),
                ], 200),
        ]);

        $company = Company::factory()->create(['name' => 'PT. Midtrans Test']);
        $yogya = Provinsi::factory()->create(['code' => '34', 'name' => 'Daerah Istimewa Yogyakarta']);
        $sleman = KabupatenKota::factory()->create(['provinsi_id' => $yogya->id, 'code' => '34.04', 'name' => 'Kabupaten Sleman']);
        $package = DefaultPackage::factory()->create([
            'company_owner_id' => $company->id,
            'price' => 500000.00,
        ]);
        $expedition = Expedition::factory()->create([
            'company_owner_id' => $company->id,
            'delivery_fee' => 25000.00,
        ]);
        $packet = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'default_package_id' => $package->id,
            'expedition_id' => $expedition->id,
            'provinsi_id' => $yogya->id,
            'kabupaten_kota_id' => $sleman->id,
            'name' => 'Siti Midtrans',
            'email' => 'siti@example.com',
            'phone_number' => '081234567890',
        ]);

        // 1. Initial generate-invoice charges BCA VA
        $firstRes = $this->postJson("/api/v1/modules/cmo/payment-packets/{$packet->id}/generate-invoice", [
            'bank' => 'bca',
        ])->assertCreated()
            ->assertJsonPath('data.bank', 'BCA')
            ->assertJsonPath('data.va_number', '29150000111222333')
            ->assertJsonPath('data.payment_status', PaymentInvoiceStatus::Pending->value);

        $invoiceId = $firstRes->json('data.id');
        $firstOrderId = $firstRes->json('data.order_id');
        expect($firstOrderId)->toMatch('/^INV-YK-SL-\d{6}$/');

        // 2. Re-calling generate-invoice with same bank and amount reuses existing VA without charging Midtrans again
        $reuseRes = $this->postJson("/api/v1/modules/cmo/payment-packets/{$packet->id}/generate-invoice", [
            'bank' => 'BCA',
        ])->assertOk()
            ->assertJsonPath('data.id', $invoiceId)
            ->assertJsonPath('data.order_id', $firstOrderId)
            ->assertJsonPath('data.va_number', '29150000111222333');

        expect($reuseRes->json('data.va_number'))->toBe('29150000111222333');

        // 3. Switching bank to Mandiri generates a new order_id and charges Mandiri echannel
        $mandiriRes = $this->postJson("/api/v1/modules/cmo/payment-packets/{$packet->id}/generate-invoice", [
            'bank' => 'mandiri',
        ])->assertOk()
            ->assertJsonPath('data.id', $invoiceId)
            ->assertJsonPath('data.bank', 'MANDIRI')
            ->assertJsonPath('data.va_number', '70012 - 998877665544');

        expect($mandiriRes->json('data.order_id'))->not->toBe($firstOrderId);
        expect($mandiriRes->json('data.order_id'))->toMatch('/^INV-YK-SL-\d{6}$/');

        // 4. Switching bank to Permata charges Permata VA
        $this->postJson("/api/v1/modules/cmo/payment-packets/{$packet->id}/generate-invoice", [
            'bank' => 'permata',
        ])->assertOk()
            ->assertJsonPath('data.bank', 'PERMATA')
            ->assertJsonPath('data.va_number', '8855001122334455');

        Http::assertSentCount(3);
    });

    it('regenerates a brand-new Mandiri order_id and VA when force_regenerate is true on a pending Mandiri invoice', function () {
        config()->set('midtrans.server_key', 'SB-Mid-server-REGENKEY');
        config()->set('midtrans.base_url', 'https://api.sandbox.midtrans.com');
        config()->set('midtrans.charge_in_tests', true);

        Http::fake([
            'https://api.sandbox.midtrans.com/v2/charge' => Http::sequence()
                ->push([
                    'status_code' => '201',
                    'status_message' => 'Success, Mandiri Bill transaction is created',
                    'transaction_status' => 'pending',
                    'biller_code' => '70012',
                    'bill_key' => '111222333444',
                    'expiry_time' => now('Asia/Jakarta')->addMinutes(10)->format('Y-m-d H:i:s'),
                ], 200)
                ->push([
                    'status_code' => '201',
                    'status_message' => 'Success, Mandiri Bill transaction is created',
                    'transaction_status' => 'pending',
                    'biller_code' => '70012',
                    'bill_key' => '555666777888',
                    'expiry_time' => now('Asia/Jakarta')->addMinutes(10)->format('Y-m-d H:i:s'),
                ], 200)
                ->push([
                    'status_code' => '201',
                    'status_message' => 'Success, Mandiri Bill transaction is created',
                    'transaction_status' => 'pending',
                    'biller_code' => '70012',
                    'bill_key' => '000999888777',
                    'expiry_time' => now('Asia/Jakarta')->addMinutes(10)->format('Y-m-d H:i:s'),
                ], 200),
        ]);

        $company = Company::factory()->create(['name' => 'PT. Regen Mandiri']);
        $package = DefaultPackage::factory()->create([
            'company_owner_id' => $company->id,
            'price' => 300000.00,
        ]);
        $packet = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'default_package_id' => $package->id,
            'name' => 'Regen Test',
            'email' => 'regen@example.com',
        ]);

        $first = $this->postJson("/api/v1/modules/cmo/payment-packets/{$packet->id}/generate-invoice", [
            'bank' => 'mandiri',
            'use_midtrans' => true,
        ])->assertCreated()
            ->assertJsonPath('data.bank', 'MANDIRI')
            ->assertJsonPath('data.va_number', '70012 - 111222333444');

        $firstOrderId = $first->json('data.order_id');

        $regen = $this->postJson("/api/v1/modules/cmo/payment-packets/{$packet->id}/generate-invoice", [
            'bank' => 'mandiri',
            'use_midtrans' => true,
            'force_regenerate' => true,
        ])->assertOk()
            ->assertJsonPath('data.id', $first->json('data.id'))
            ->assertJsonPath('data.bank', 'MANDIRI')
            ->assertJsonPath('data.va_number', '70012 - 555666777888');

        expect($regen->json('data.order_id'))->not->toBe($firstOrderId);
        Http::assertSentCount(2);

        // Mark current invoice expired and regenerate -> creates new invoice row, and packet.invoices[0] must be the newest one
        $firstInvoiceModel = PaymentPacketInvoice::query()->findOrFail($first->json('data.id'));
        $firstInvoiceModel->update(['payment_status' => PaymentInvoiceStatus::Expired->value]);

        $recreated = $this->postJson("/api/v1/modules/cmo/payment-packets/{$packet->id}/generate-invoice", [
            'bank' => 'mandiri',
            'use_midtrans' => true,
            'force_regenerate' => true,
        ])->assertCreated()
            ->assertJsonPath('data.bank', 'MANDIRI')
            ->assertJsonPath('data.va_number', '70012 - 000999888777');

        $listRes = $this->getJson("/api/v1/modules/cmo/payment-packets?include=invoices", [
            'X-Active-Company-Id' => (string) $company->id,
        ])->assertOk();

        $listedPacket = collect($listRes->json('data'))->firstWhere('id', $packet->id);
        expect($listedPacket['invoices'][0]['id'])->toBe($recreated->json('data.id'));
        expect($listedPacket['invoices'][0]['va_number'])->toBe('70012 - 000999888777');
        expect($listedPacket['invoices'][0]['payment_status'])->toBe('pending');
    });

    it('skips Midtrans charge and invoice email when generate-invoice is called on a PaymentPacket that already has a paid invoice', function () {
        config()->set('midtrans.server_key', 'SB-Mid-server-PAIDSKIP');
        config()->set('midtrans.base_url', 'https://api.sandbox.midtrans.com');
        config()->set('midtrans.charge_in_tests', true);
        config()->set('mail.hostinger.token', 'test-hostinger-paid-skip');
        config()->set('mail.hostinger.mailbox_id', 'ACtestmailbox01');
        config()->set('mail.hostinger.send_in_tests', true);

        Http::fake();

        $company = Company::factory()->create();
        $package = DefaultPackage::factory()->create([
            'company_owner_id' => $company->id,
            'price' => 500000.00,
        ]);
        $packet = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'default_package_id' => $package->id,
            'email' => 'paid-mitra@example.com',
        ]);

        $paidInvoice = PaymentPacketInvoice::factory()->create([
            'order_id' => 'INV-CMO-PAID-001',
            'company_owner_id' => $company->id,
            'payment_packet_id' => $packet->id,
            'default_package_id' => $package->id,
            'gross_amount' => 500000.00,
            'payment_status' => PaymentInvoiceStatus::Paid,
            'bank' => 'MANDIRI',
            'va_number' => '70012 - 999888777666',
            'paid_at' => now()->subMinutes(5),
        ]);

        $this->postJson("/api/v1/modules/cmo/payment-packets/{$packet->id}/generate-invoice", [
            'bank' => 'bca',
        ])->assertOk()
            ->assertJsonPath('data.id', $paidInvoice->id)
            ->assertJsonPath('data.order_id', 'INV-CMO-PAID-001')
            ->assertJsonPath('data.payment_status', PaymentInvoiceStatus::Paid->value)
            ->assertJsonPath('data.bank', 'MANDIRI');

        Http::assertNothingSent();
        expect(PaymentPacketInvoice::query()->where('payment_packet_id', $packet->id)->count())->toBe(1);
    });

    it('verifies Midtrans webhook SHA-512 signature, updates invoice status across lifecycle, and invalidates caches', function () {
        config()->set('midtrans.server_key', 'SB-Mid-server-WEBHOOK');
        config()->set('midtrans.signature_secret_key', 'Mid-server-ALTSECRET');

        $invoice = PaymentPacketInvoice::factory()->create([
            'order_id' => 'INV-WEBHOOK-001',
            'gross_amount' => 525000.00,
            'payment_status' => PaymentInvoiceStatus::Pending,
            'paid_at' => null,
        ]);

        // Warm caches
        $this->getJson('/api/v1/modules/cmo')->assertOk();
        $this->getJson('/api/v1/modules/cmo/payment-packet-invoices')->assertOk();
        $this->getJson('/api/v1/modules/cmo/payment-packets')->assertOk();
        expect(Cache::has(CmoService::CACHE_KEY))->toBeTrue();
        expect(Cache::has(PaymentPacketInvoiceService::CACHE_KEY_LIST))->toBeTrue();
        expect(Cache::has(PaymentPacketService::CACHE_KEY_LIST))->toBeTrue();

        // Invalid signature returns 403
        $this->postJson('/api/v1/webhooks/midtrans', [
            'order_id' => 'INV-WEBHOOK-001',
            'status_code' => '200',
            'gross_amount' => '525000.00',
            'signature_key' => 'invalid-signature',
            'transaction_status' => 'settlement',
        ])->assertForbidden();

        // Unknown order_id with valid signature returns 404
        $missingSig = hash('sha512', 'INV-UNKNOWN-999200525000.00SB-Mid-server-WEBHOOK');
        $this->postJson('/api/v1/webhooks/midtrans', [
            'order_id' => 'INV-UNKNOWN-999',
            'status_code' => '200',
            'gross_amount' => '525000.00',
            'signature_key' => $missingSig,
            'transaction_status' => 'settlement',
        ])->assertNotFound();

        // Valid settlement webhook marks invoice as paid and stamps paid_at
        $validSig = hash('sha512', 'INV-WEBHOOK-001200525000.00SB-Mid-server-WEBHOOK');
        $res = $this->postJson('/api/v1/webhooks/midtrans', [
            'order_id' => 'INV-WEBHOOK-001',
            'status_code' => '200',
            'gross_amount' => '525000.00',
            'signature_key' => $validSig,
            'transaction_status' => 'settlement',
            'settlement_time' => '2026-12-01 14:15:00',
        ])->assertOk()
            ->assertJsonPath('data.payment_status', PaymentInvoiceStatus::Paid->value);

        expect($res->json('data.paid_at'))->not->toBeNull();
        expect($res->json('data.contract.payment_packet_id'))->toBe($invoice->payment_packet_id);
        expect($res->json('data.contract.contract_code'))->toMatch('/^KTR-[A-Z]{2}-[A-Z]{2}-\d{6}$/');
        expect($res->json('data.contract.is_signed'))->toBeFalse();
        expect($res->json('data.contract.signing_path'))->toContain('/contracts/');

        $contractId = $res->json('data.contract.id');
        expect(PaymentPacketContract::query()->where('payment_packet_id', $invoice->payment_packet_id)->count())->toBe(1);

        // Replaying settlement webhook does not create duplicate contract
        $this->postJson('/api/v1/webhooks/midtrans', [
            'order_id' => 'INV-WEBHOOK-001',
            'status_code' => '200',
            'gross_amount' => '525000.00',
            'signature_key' => $validSig,
            'transaction_status' => 'settlement',
            'settlement_time' => '2026-12-01 14:15:00',
        ])->assertOk()
            ->assertJsonPath('data.contract.id', $contractId);

        expect(PaymentPacketContract::query()->where('payment_packet_id', $invoice->payment_packet_id)->count())->toBe(1);
        expect(Cache::has(CmoService::CACHE_KEY))->toBeFalse();
        expect(Cache::has(PaymentPacketInvoiceService::CACHE_KEY_LIST))->toBeFalse();
        expect(Cache::has(PaymentPacketService::CACHE_KEY_LIST))->toBeFalse();

        // Expire webhook on another invoice using signature_secret_key
        $invoice2 = PaymentPacketInvoice::factory()->create([
            'order_id' => 'INV-WEBHOOK-002',
            'gross_amount' => 100000.00,
            'payment_status' => PaymentInvoiceStatus::Pending,
        ]);
        $expireSig = hash('sha512', 'INV-WEBHOOK-002202100000.00Mid-server-ALTSECRET');
        $this->postJson('/api/v1/webhooks/midtrans', [
            'order_id' => 'INV-WEBHOOK-002',
            'status_code' => '202',
            'gross_amount' => '100000.00',
            'signature_key' => $expireSig,
            'transaction_status' => 'expire',
        ])->assertOk()
            ->assertJsonPath('data.payment_status', PaymentInvoiceStatus::Expired->value);

        expect($invoice2->fresh()->payment_status)->toBe(PaymentInvoiceStatus::Expired);
    });

    it('syncs invoice status from Midtrans status endpoint', function () {
        config()->set('midtrans.server_key', 'SB-Mid-server-SYNC');
        config()->set('midtrans.base_url', 'https://api.sandbox.midtrans.com');

        $invoice = PaymentPacketInvoice::factory()->create([
            'order_id' => 'INV-SYNC-001',
            'bank' => null,
            'va_number' => null,
            'payment_status' => PaymentInvoiceStatus::Pending,
            'paid_at' => null,
        ]);

        Http::fake([
            'https://api.sandbox.midtrans.com/v2/INV-SYNC-001/status' => Http::response([
                'status_code' => '200',
                'order_id' => 'INV-SYNC-001',
                'transaction_status' => 'settlement',
                'settlement_time' => '2026-12-01 14:20:00',
                'va_numbers' => [
                    ['bank' => 'bni', 'va_number' => '988123456789'],
                ],
            ], 200),
        ]);

        $res = $this->postJson("/api/v1/modules/cmo/payment-packet-invoices/{$invoice->id}/sync-midtrans")
            ->assertOk()
            ->assertJsonPath('data.payment_status', PaymentInvoiceStatus::Paid->value)
            ->assertJsonPath('data.va_number', '988123456789');

        expect($res->json('data.paid_at'))->not->toBeNull();
        expect($res->json('data.contract.payment_packet_id'))->toBe($invoice->payment_packet_id);
        expect($res->json('data.contract.contract_code'))->toMatch('/^KTR-[A-Z]{2}-[A-Z]{2}-\d{6}$/');
        expect($res->json('data.contract.is_signed'))->toBeFalse();
        expect($res->json('data.contract.signing_path'))->toContain('/contracts/');

        expect(PaymentPacketContract::query()->where('payment_packet_id', $invoice->payment_packet_id)->count())->toBe(1);
    });

    it('serves public contract link and saves drawn PNG signature to update is_signed and signed_at without auth', function () {
        Storage::fake('public');

        $company = Company::factory()->create(['name' => 'PT. Kontrak Publik']);
        $package = DefaultPackage::factory()->create([
            'company_owner_id' => $company->id,
            'brand_name' => 'Brand Kontrak Publik',
            'price' => 4500000.00,
        ]);
        $packet = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'default_package_id' => $package->id,
            'name' => 'Rina Penandatangan',
            'nik' => '3273010101990011',
            'phone_number' => '081234500000',
            'send_address' => 'Jl. Asia Afrika No. 10',
        ]);

        $contract = PaymentPacketContract::factory()->create([
            'payment_packet_id' => $packet->id,
            'is_signed' => false,
            'signed_at' => null,
        ]);
        $token = $contract->signingToken();

        auth()->forgetGuards();

        $this->getJson("/api/v1/public/contracts/{$contract->id}?token=invalid-token")
            ->assertForbidden();

        $this->getJson("/api/v1/public/contracts/{$contract->id}?token={$token}")
            ->assertOk()
            ->assertJsonPath('data.id', $contract->id)
            ->assertJsonPath('data.contract_code', $contract->contract_code)
            ->assertJsonPath('data.contract_number', $contract->contract_code)
            ->assertJsonPath('data.is_signed', false)
            ->assertJsonPath('data.customer.name', 'Rina Penandatangan')
            ->assertJsonPath('data.brand_name', 'Brand Kontrak Publik');

        $pngBinary = base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFElEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC',
            true
        );
        $dataUrl = 'data:image/png;base64,'.base64_encode($pngBinary);

        $this->postJson("/api/v1/public/contracts/{$contract->id}/sign", [
            'token' => 'wrong-token',
            'signature_data_url' => $dataUrl,
        ])->assertForbidden();

        $signRes = $this->postJson("/api/v1/public/contracts/{$contract->id}/sign", [
            'token' => $token,
            'signature_data_url' => $dataUrl,
        ])->assertOk()
            ->assertJsonPath('data.id', $contract->id)
            ->assertJsonPath('data.is_signed', true);

        expect($signRes->json('data.signed_at'))->not->toBeNull();
        expect($signRes->json('data.signature_url'))->toStartWith('/storage/contracts/'.$contract->id.'/');

        $freshContract = $contract->fresh();
        expect($freshContract->is_signed)->toBeTrue();
        expect($freshContract->signed_at)->not->toBeNull();
        expect($freshContract->payment_packet_contract_document_id)->not->toBeNull();

        $doc = PaymentPacketContractDocument::query()->findOrFail($freshContract->payment_packet_contract_document_id);
        expect($doc->document_type)->toBe(ContractDocumentType::SuratPerjanjian);

        $storedRelPath = ltrim(str_replace('/storage/', '', $doc->file_url), '/');
        Storage::disk('public')->assertExists($storedRelPath);

        $this->postJson("/api/v1/public/contracts/{$contract->id}/sign", [
            'token' => $token,
            'signature_data_url' => $dataUrl,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['is_signed']);
    });

    it('defaults generate-invoice to Mandiri VA with 10 minute expiry when bank is omitted', function () {
        config()->set('midtrans.server_key', 'SB-Mid-server-DEFAULT');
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
                'bill_key' => '112233445566',
                'expiry_time' => now('Asia/Jakarta')->addMinutes(10)->format('Y-m-d H:i:s'),
            ], 200),
        ]);

        $company = Company::factory()->create();
        $package = DefaultPackage::factory()->create([
            'company_owner_id' => $company->id,
            'price' => 300000.00,
        ]);
        $packet = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'default_package_id' => $package->id,
            'name' => 'Mandiri Default User',
            'email' => 'mandiri@example.com',
            'phone_number' => '081234567890',
        ]);

        $this->postJson("/api/v1/modules/cmo/payment-packets/{$packet->id}/generate-invoice", [])
            ->assertCreated()
            ->assertJsonPath('data.bank', 'MANDIRI')
            ->assertJsonPath('data.va_number', '70012 - 112233445566')
            ->assertJsonPath('data.payment_status', PaymentInvoiceStatus::Pending->value);

        Http::assertSent(function (\Illuminate\Http\Client\Request $request) {
            $body = $request->data();

            return ($body['payment_type'] ?? null) === 'echannel'
                && ($body['custom_expiry']['expiry_duration'] ?? null) === 10
                && ($body['custom_expiry']['unit'] ?? null) === 'minute';
        });
    });

    it('connects to live Midtrans Sandbox API to create a Mandiri Virtual Account and fetch its transaction status', function () {
        $sandboxKey = trim((string) env('MIDTRANS_SANDBOX_SERVER_KEY', ''));
        if ($sandboxKey === '') {
            $this->markTestSkipped('MIDTRANS_SANDBOX_SERVER_KEY is not configured in .env.');
        }

        config()->set('midtrans.is_production', false);
        config()->set('midtrans.server_key', $sandboxKey);
        config()->set('midtrans.default_bank', 'mandiri');
        config()->set('midtrans.expiry_minutes', 10);
        config()->set('midtrans.base_url', 'https://api.sandbox.midtrans.com');
        config()->set('midtrans.charge_in_tests', true);

        $company = Company::factory()->create(['name' => 'PT. Sandbox Live Test']);
        $package = DefaultPackage::factory()->create([
            'company_owner_id' => $company->id,
            'price' => 250000.00,
        ]);
        $expedition = Expedition::factory()->create([
            'company_owner_id' => $company->id,
            'delivery_fee' => 15000.00,
        ]);
        $packet = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'default_package_id' => $package->id,
            'expedition_id' => $expedition->id,
            'name' => 'Live Sandbox Tester',
            'email' => 'sandbox@foodlab.test',
            'phone_number' => '081234567890',
        ]);

        $chargeRes = $this->postJson("/api/v1/modules/cmo/payment-packets/{$packet->id}/generate-invoice", [])
            ->assertCreated()
            ->assertJsonPath('data.bank', 'MANDIRI')
            ->assertJsonPath('data.payment_status', PaymentInvoiceStatus::Pending->value);

        $invoiceId = $chargeRes->json('data.id');
        $vaNumber = $chargeRes->json('data.va_number');
        expect($vaNumber)->toBeString()->not->toBeEmpty();

        $this->postJson("/api/v1/modules/cmo/payment-packet-invoices/{$invoiceId}/sync-midtrans")
            ->assertOk()
            ->assertJsonPath('data.id', $invoiceId)
            ->assertJsonPath('data.payment_status', PaymentInvoiceStatus::Pending->value)
            ->assertJsonPath('data.va_number', $vaNumber);
    });
});
