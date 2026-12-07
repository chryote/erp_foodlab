<?php

use App\Enums\PaymentInvoiceStatus;
use App\Http\Resources\PaymentPacketInvoiceResource;
use App\Models\Company;
use App\Models\DefaultPackage;
use App\Models\Expedition;
use App\Models\ExpeditionDeliveryFee;
use App\Models\KabupatenKota;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketInvoice;
use App\Models\Provinsi;
use App\Modules\CMO\Services\CmoService;
use App\Modules\CMO\Services\PaymentPacketInvoiceService;
use App\Modules\CMO\Services\PaymentPacketService;
use App\Support\CompanyOwnerScope;
use App\Support\IndexQuery;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

describe('PaymentPacketInvoice CMO module', function () {
    beforeEach(function () {
        Cache::flush();
        actingAsErpUser();
    });

    it('supports CRUD, snapshot defaults, gross_amount calculation, QueryBuilder filtering/sorting/includes/pagination, active_company scoping, and caching', function () {
        $companyA = Company::factory()->create(['name' => 'PT. Invoice Alpha']);
        $companyB = Company::factory()->create(['name' => 'PT. Invoice Beta']);

        $packageA = DefaultPackage::factory()->create([
            'company_owner_id' => $companyA->id,
            'brand_name' => 'Paket Reseller Alpha',
            'price' => 500000.00,
        ]);
        $packageB = DefaultPackage::factory()->create([
            'company_owner_id' => $companyB->id,
            'brand_name' => 'Paket Reseller Beta',
            'price' => 750000.00,
        ]);

        $expeditionA = Expedition::factory()->create([
            'company_owner_id' => $companyA->id,
            'name' => 'JNE Invoice',
            'delivery_fee' => 25000.00,
        ]);

        $packetA1 = PaymentPacket::factory()->create([
            'company_owner_id' => $companyA->id,
            'default_package_id' => $packageA->id,
            'expedition_id' => $expeditionA->id,
        ]);
        $packetA2 = PaymentPacket::factory()->create([
            'company_owner_id' => $companyA->id,
            'default_package_id' => $packageA->id,
            'expedition_id' => $expeditionA->id,
        ]);
        $packetB1 = PaymentPacket::factory()->create([
            'company_owner_id' => $companyB->id,
            'default_package_id' => $packageB->id,
        ]);

        // Warm dependent caches to confirm writes invalidate them
        $this->getJson('/api/v1/modules/cmo')->assertOk();
        $this->getJson('/api/v1/modules/cmo/payment-packets')->assertOk();
        expect(Cache::has(CmoService::CACHE_KEY))->toBeTrue();
        expect(Cache::has(PaymentPacketService::CACHE_KEY_LIST))->toBeTrue();

        // Create via POST (company_owner_id from X-Active-Company-Id, snapshot defaults & gross_amount computed)
        $createRes = $this->postJson('/api/v1/modules/cmo/payment-packet-invoices', [
            'order_id' => '  INV-ALPHA-001  ',
            'payment_packet_id' => $packetA1->id,
            'default_package_id' => $packageA->id,
            'bank' => '  BCA   Virtual  ',
            'va_number' => ' 880011223344 ',
            'expires_at' => now()->addDay()->toISOString(),
        ], [
            'X-Active-Company-Id' => (string) $companyA->id,
        ]);

        $createRes->assertCreated()
            ->assertJsonStructure([
                'data' => [
                    'id',
                    'order_id',
                    'company_owner_id',
                    'payment_packet_id',
                    'default_package_id',
                    'default_package_name',
                    'default_package_price',
                    'expedition_delivery_fee',
                    'payment_status',
                    'gross_amount',
                    'bank',
                    'va_number',
                    'expires_at',
                    'paid_at',
                    'company_owner' => ['id', 'name'],
                    'payment_packet' => ['id', 'name'],
                    'default_package' => ['id', 'brand_name'],
                    'created_at',
                    'updated_at',
                    'deleted_at',
                ],
            ])
            ->assertJsonMissingPath('data.active_flag')
            ->assertJsonPath('data.order_id', 'INV-ALPHA-001')
            ->assertJsonPath('data.company_owner_id', $companyA->id)
            ->assertJsonPath('data.payment_packet_id', $packetA1->id)
            ->assertJsonPath('data.default_package_id', $packageA->id)
            ->assertJsonPath('data.default_package_name', 'Paket Reseller Alpha')
            ->assertJsonPath('data.payment_status', PaymentInvoiceStatus::Pending->value)
            ->assertJsonPath('data.bank', 'BCA Virtual')
            ->assertJsonPath('data.va_number', '880011223344');

        expect((float) $createRes->json('data.default_package_price'))->toBe(500000.0);
        expect((float) $createRes->json('data.expedition_delivery_fee'))->toBe(25000.0);
        expect((float) $createRes->json('data.gross_amount'))->toBe(525000.0);
        expect(Cache::has(CmoService::CACHE_KEY))->toBeFalse();
        expect(Cache::has(PaymentPacketService::CACHE_KEY_LIST))->toBeFalse();

        $invoiceA1Id = $createRes->json('data.id');

        // Create second invoice with explicit snapshot & paid status (auto-stamps paid_at)
        $invoiceA2Res = $this->postJson('/api/v1/modules/cmo/payment-packet-invoices', [
            'order_id' => 'INV-100%_SPECIAL',
            'company_owner_id' => $companyA->id,
            'payment_packet_id' => $packetA2->id,
            'default_package_id' => $packageA->id,
            'default_package_name' => '  Paket   Khusus   100%  ',
            'default_package_price' => 300000.50,
            'expedition_delivery_fee' => 15000.25,
            'payment_status' => PaymentInvoiceStatus::Paid->value,
            'bank' => 'Mandiri',
            'va_number' => '880099990001',
        ])->assertCreated()
            ->assertJsonPath('data.default_package_name', 'Paket Khusus 100%')
            ->assertJsonPath('data.payment_status', PaymentInvoiceStatus::Paid->value);

        expect((float) $invoiceA2Res->json('data.gross_amount'))->toBe(315000.75);
        expect($invoiceA2Res->json('data.paid_at'))->not->toBeNull();
        $invoiceA2Id = $invoiceA2Res->json('data.id');

        $invoiceB1 = PaymentPacketInvoice::factory()->create([
            'company_owner_id' => $companyB->id,
            'payment_packet_id' => $packetB1->id,
            'default_package_id' => $packageB->id,
            'order_id' => 'INV-BETA-001',
            'default_package_name' => 'Paket Reseller Beta',
            'default_package_price' => 750000.00,
            'expedition_delivery_fee' => 50000.00,
            'gross_amount' => 800000.00,
            'payment_status' => PaymentInvoiceStatus::Expired,
            'bank' => 'BNI',
            'va_number' => '880055550001',
        ]);

        // Unfiltered list uses defaultSort('-created_at', '-id') and populates cache
        expect(Cache::has(PaymentPacketInvoiceService::CACHE_KEY_LIST))->toBeFalse();

        $this->getJson('/api/v1/modules/cmo/payment-packet-invoices')
            ->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('meta.cache_key', PaymentPacketInvoiceService::CACHE_KEY_LIST);

        expect(Cache::has(PaymentPacketInvoiceService::CACHE_KEY_LIST))->toBeTrue();

        // ?active_company=1 filters by company_owner_id
        $this->getJson('/api/v1/modules/cmo/payment-packet-invoices?active_company=1', [
            'X-Active-Company-Id' => (string) $companyA->id,
        ])->assertOk()->assertJsonCount(2, 'data');

        $this->getJson('/api/v1/modules/cmo/payment-packet-invoices?active_company=1', [
            'X-Active-Company-Id' => (string) $companyB->id,
        ])->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $invoiceB1->id);

        // Filters: payment_packet_id, payment_status, order_id, bank, va_number, search (with % escaping & whitespace skip)
        $this->getJson("/api/v1/modules/cmo/payment-packet-invoices?filter[payment_packet_id]={$packetA1->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $invoiceA1Id);

        $this->getJson('/api/v1/modules/cmo/payment-packet-invoices?payment_status=paid')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $invoiceA2Id);

        $this->getJson('/api/v1/modules/cmo/payment-packet-invoices?filter[search]='.urlencode('100%'))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $invoiceA2Id);

        $this->getJson('/api/v1/modules/cmo/payment-packet-invoices?filter[bank]=BNI')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $invoiceB1->id);

        $this->getJson('/api/v1/modules/cmo/payment-packet-invoices?filter[va_number]=880011223344')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $invoiceA1Id);

        $this->getJson('/api/v1/modules/cmo/payment-packet-invoices?filter[order_id]=%20%20%20')
            ->assertOk()
            ->assertJsonCount(3, 'data');

        // Sorts, pagination + per_page cap & includes
        $this->getJson('/api/v1/modules/cmo/payment-packet-invoices?sort=-gross_amount&per_page=2&page=1')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.total', 3)
            ->assertJsonPath('meta.per_page', 2)
            ->assertJsonPath('data.0.id', $invoiceB1->id)
            ->assertJsonPath('data.1.id', $invoiceA1Id);

        $this->getJson('/api/v1/modules/cmo/payment-packet-invoices?sort=order_id&page=1&per_page=99999')
            ->assertOk()
            ->assertJsonPath('meta.per_page', IndexQuery::MAX_PER_PAGE);

        $this->getJson('/api/v1/modules/cmo/payment-packet-invoices?include=companyOwner,paymentPacket,defaultPackage')
            ->assertOk()
            ->assertJsonStructure(['data' => [['id', 'order_id', 'company_owner', 'payment_packet', 'default_package']]]);

        // Show single invoice
        $this->getJson("/api/v1/modules/cmo/payment-packet-invoices/{$invoiceA1Id}")
            ->assertOk()
            ->assertJsonPath('data.id', $invoiceA1Id)
            ->assertJsonPath('data.payment_packet.id', $packetA1->id)
            ->assertJsonPath('data.default_package.id', $packageA->id);

        // PUT update changes snapshot fields and recalculates gross_amount when omitted
        $this->putJson("/api/v1/modules/cmo/payment-packet-invoices/{$invoiceA1Id}", [
            'order_id' => 'INV-ALPHA-001-REV',
            'company_owner_id' => $companyA->id,
            'payment_packet_id' => $packetA1->id,
            'default_package_id' => $packageA->id,
            'default_package_name' => 'Paket Reseller Alpha Rev',
            'default_package_price' => 450000.00,
            'expedition_delivery_fee' => 30000.00,
            'payment_status' => PaymentInvoiceStatus::Pending->value,
            'bank' => 'BRI',
            'va_number' => '880077770001',
        ])->assertOk()
            ->assertJsonPath('data.order_id', 'INV-ALPHA-001-REV')
            ->assertJsonPath('data.bank', 'BRI');

        expect((float) $this->getJson("/api/v1/modules/cmo/payment-packet-invoices/{$invoiceA1Id}")->json('data.gross_amount'))
            ->toBe(480000.0);
        expect(Cache::has(PaymentPacketInvoiceService::CACHE_KEY_LIST))->toBeFalse();

        // Partial PATCH updating only expedition_delivery_fee preserves default_package_price and recalculates gross_amount
        $this->patchJson("/api/v1/modules/cmo/payment-packet-invoices/{$invoiceA1Id}", [
            'expedition_delivery_fee' => 40000.00,
        ])->assertOk()
            ->assertJsonPath('data.order_id', 'INV-ALPHA-001-REV');

        expect((float) $this->getJson("/api/v1/modules/cmo/payment-packet-invoices/{$invoiceA1Id}")->json('data.gross_amount'))
            ->toBe(490000.0);

        // Partial PATCH updating payment_status to paid auto-stamps paid_at
        $paidPatch = $this->patchJson("/api/v1/modules/cmo/payment-packet-invoices/{$invoiceA1Id}", [
            'payment_status' => PaymentInvoiceStatus::Paid->value,
        ])->assertOk()
            ->assertJsonPath('data.payment_status', PaymentInvoiceStatus::Paid->value);
        expect($paidPatch->json('data.paid_at'))->not->toBeNull();

        // Soft delete clears caches and hides record
        $this->getJson('/api/v1/modules/cmo')->assertOk();
        $this->getJson('/api/v1/modules/cmo/payment-packet-invoices')->assertOk();
        $this->getJson('/api/v1/modules/cmo/payment-packet-invoices', ['X-Active-Company-Id' => (string) $companyA->id])->assertOk();
        expect(Cache::has(PaymentPacketInvoiceService::CACHE_KEY_LIST))->toBeTrue();
        expect(Cache::has(CompanyOwnerScope::listCacheKey(PaymentPacketInvoiceService::CACHE_KEY_LIST, $companyA->id)))->toBeTrue();

        $this->deleteJson("/api/v1/modules/cmo/payment-packet-invoices/{$invoiceA1Id}")
            ->assertOk()
            ->assertJsonStructure(['message']);

        expect(Cache::has(PaymentPacketInvoiceService::CACHE_KEY_LIST))->toBeFalse();
        expect(Cache::has(CompanyOwnerScope::listCacheKey(PaymentPacketInvoiceService::CACHE_KEY_LIST, $companyA->id)))->toBeFalse();
        expect(Cache::has(CmoService::CACHE_KEY))->toBeFalse();
        $this->assertSoftDeleted('payment_packet_invoices', ['id' => $invoiceA1Id]);
        $this->getJson("/api/v1/modules/cmo/payment-packet-invoices/{$invoiceA1Id}")->assertNotFound();

        // Re-create same (company_owner_id, order_id) after soft delete succeeds
        $this->postJson('/api/v1/modules/cmo/payment-packet-invoices', [
            'order_id' => 'INV-ALPHA-001-REV',
            'company_owner_id' => $companyA->id,
            'payment_packet_id' => $packetA1->id,
            'default_package_id' => $packageA->id,
        ])->assertCreated();

        // Deleting parent PaymentPacket soft-deletes its PaymentPacketInvoice children
        $this->deleteJson("/api/v1/modules/cmo/payment-packets/{$packetA2->id}")->assertOk();
        $this->assertSoftDeleted('payment_packets', ['id' => $packetA2->id]);
        $this->assertSoftDeleted('payment_packet_invoices', ['id' => $invoiceA2Id]);
    });

    it('enforces validation rules, bounds, order_id uniqueness, cross-company & package consistency, and FK immutability', function () {
        $companyA = Company::factory()->create(['name' => 'PT. Invoice Guard A']);
        $companyB = Company::factory()->create(['name' => 'PT. Invoice Guard B']);

        $packageA1 = DefaultPackage::factory()->create(['company_owner_id' => $companyA->id]);
        $packageA2 = DefaultPackage::factory()->create(['company_owner_id' => $companyA->id]);
        $packageB = DefaultPackage::factory()->create(['company_owner_id' => $companyB->id]);

        $packetA1 = PaymentPacket::factory()->create([
            'company_owner_id' => $companyA->id,
            'default_package_id' => $packageA1->id,
        ]);
        $packetA2 = PaymentPacket::factory()->create([
            'company_owner_id' => $companyA->id,
            'default_package_id' => $packageA1->id,
        ]);
        $packetB = PaymentPacket::factory()->create([
            'company_owner_id' => $companyB->id,
            'default_package_id' => $packageB->id,
        ]);

        // Empty payload fails with 422
        $this->postJson('/api/v1/modules/cmo/payment-packet-invoices', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['order_id', 'company_owner_id', 'payment_packet_id', 'default_package_id']);

        // Bounds, decimal precision & enum validation
        $this->postJson('/api/v1/modules/cmo/payment-packet-invoices', [
            'order_id' => 'INV-ERR-001',
            'company_owner_id' => $companyA->id,
            'payment_packet_id' => $packetA1->id,
            'default_package_id' => $packageA1->id,
            'default_package_price' => -1,
            'expedition_delivery_fee' => 100.123,
            'gross_amount' => 99999999999999999.99,
            'payment_status' => 'unknown_status',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors([
                'default_package_price',
                'expedition_delivery_fee',
                'gross_amount',
                'payment_status',
            ]);

        // Computed gross_amount exceeding decimal(18,2) fails with 422
        $this->postJson('/api/v1/modules/cmo/payment-packet-invoices', [
            'order_id' => 'INV-ERR-002',
            'company_owner_id' => $companyA->id,
            'payment_packet_id' => $packetA1->id,
            'default_package_id' => $packageA1->id,
            'default_package_price' => '9000000000000000.00',
            'expedition_delivery_fee' => '2000000000000000.00',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['gross_amount']);

        // Cross-company payment_packet_id and mismatched default_package_id fail with 422
        $this->postJson('/api/v1/modules/cmo/payment-packet-invoices', [
            'order_id' => 'INV-ERR-003',
            'company_owner_id' => $companyA->id,
            'payment_packet_id' => $packetB->id,
            'default_package_id' => $packageB->id,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['payment_packet_id', 'default_package_id']);

        // default_package_id must match payment_packet.default_package_id
        $this->postJson('/api/v1/modules/cmo/payment-packet-invoices', [
            'order_id' => 'INV-ERR-004',
            'company_owner_id' => $companyA->id,
            'payment_packet_id' => $packetA1->id,
            'default_package_id' => $packageA2->id,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['default_package_id']);

        // Paid status with explicit null paid_at fails with 422
        $this->postJson('/api/v1/modules/cmo/payment-packet-invoices', [
            'order_id' => 'INV-ERR-005',
            'company_owner_id' => $companyA->id,
            'payment_packet_id' => $packetA1->id,
            'default_package_id' => $packageA1->id,
            'payment_status' => PaymentInvoiceStatus::Paid->value,
            'paid_at' => null,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['paid_at']);

        // Create valid invoice
        $created = $this->postJson('/api/v1/modules/cmo/payment-packet-invoices', [
            'order_id' => 'INV-UNIQ-001',
            'company_owner_id' => $companyA->id,
            'payment_packet_id' => $packetA1->id,
            'default_package_id' => $packageA1->id,
        ])->assertCreated();

        $invoiceId = $created->json('data.id');

        // Duplicate order_id (case + whitespace variant) within same company fails with 422
        $this->postJson('/api/v1/modules/cmo/payment-packet-invoices', [
            'order_id' => '  inv-uniq-001  ',
            'company_owner_id' => $companyA->id,
            'payment_packet_id' => $packetA2->id,
            'default_package_id' => $packageA1->id,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['order_id']);

        // Same order_id in another company is allowed
        $this->postJson('/api/v1/modules/cmo/payment-packet-invoices', [
            'order_id' => 'INV-UNIQ-001',
            'company_owner_id' => $companyB->id,
            'payment_packet_id' => $packetB->id,
            'default_package_id' => $packageB->id,
        ])->assertCreated();

        // Update checks: expires_at before created_at fails with 422
        $this->patchJson("/api/v1/modules/cmo/payment-packet-invoices/{$invoiceId}", [
            'expires_at' => now()->subDay()->toISOString(),
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['expires_at']);

        // Reassigning company_owner_id or payment_packet_id on update fails with 422
        $this->patchJson("/api/v1/modules/cmo/payment-packet-invoices/{$invoiceId}", [
            'company_owner_id' => $companyB->id,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['company_owner_id']);

        $this->patchJson("/api/v1/modules/cmo/payment-packet-invoices/{$invoiceId}", [
            'payment_packet_id' => $packetA2->id,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['payment_packet_id']);

        // DefaultPackage cannot be deleted while active PaymentPacketInvoice references it
        $this->deleteJson("/api/v1/modules/cpo/default-packages/{$packageA1->id}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['default_package']);
    });

    it('renders PaymentPacketInvoiceResource conditional relations cleanly', function () {
        $invoice = PaymentPacketInvoice::factory()->create([
            'order_id' => 'INV-RES-001',
            'default_package_price' => 250000.25,
            'expedition_delivery_fee' => 15000.50,
            'gross_amount' => 265000.75,
        ]);

        $unloaded = (new PaymentPacketInvoiceResource($invoice))->resolve(Request::create('/'));
        expect($unloaded)
            ->toHaveKeys([
                'id',
                'order_id',
                'company_owner_id',
                'payment_packet_id',
                'default_package_id',
                'default_package_name',
                'default_package_price',
                'expedition_delivery_fee',
                'payment_status',
                'gross_amount',
                'bank',
                'va_number',
                'expires_at',
                'paid_at',
                'created_at',
                'updated_at',
                'deleted_at',
            ])
            ->not->toHaveKey('company_owner')
            ->not->toHaveKey('payment_packet')
            ->not->toHaveKey('default_package')
            ->not->toHaveKey('active_flag');

        expect((float) $unloaded['default_package_price'])->toBe(250000.25);
        expect((float) $unloaded['expedition_delivery_fee'])->toBe(15000.5);
        expect((float) $unloaded['gross_amount'])->toBe(265000.75);

        $invoice->load(['companyOwner', 'paymentPacket', 'defaultPackage']);
        $loaded = (new PaymentPacketInvoiceResource($invoice))->resolve(Request::create('/'));
        expect($loaded['company_owner'])->not->toBeNull();
        expect($loaded['payment_packet'])->not->toBeNull();
        expect($loaded['default_package'])->not->toBeNull();
    });

    it('computes expedition_delivery_fee from ExpeditionDeliveryFee by destination and package weight on invoice generation', function () {
        $company = Company::factory()->create();
        $prov = Provinsi::factory()->create(['code' => '33', 'name' => 'Jawa Tengah']);
        $kabTarget = KabupatenKota::factory()->create(['provinsi_id' => $prov->id, 'code' => '33.22', 'name' => 'Kabupaten Semarang']);
        $kabOther = KabupatenKota::factory()->create(['provinsi_id' => $prov->id, 'code' => '33.74', 'name' => 'Kota Semarang']);

        $packageLight = DefaultPackage::factory()->create([
            'company_owner_id' => $company->id,
            'price' => 500000,
            'weight' => 8,
        ]);
        $packageMedium = DefaultPackage::factory()->create([
            'company_owner_id' => $company->id,
            'price' => 800000,
            'weight' => 25,
        ]);

        $jnt = Expedition::factory()->create([
            'company_owner_id' => $company->id,
            'name' => 'J&T',
            'delivery_fee' => 9999,
        ]);

        ExpeditionDeliveryFee::factory()->create([
            'expedition_id' => $jnt->id,
            'provinsi_id' => $prov->id,
            'kabupaten_kota_id' => $kabTarget->id,
            'min_weight' => 0,
            'max_weight' => 10,
            'delivery_fee' => 30000,
        ]);
        ExpeditionDeliveryFee::factory()->create([
            'expedition_id' => $jnt->id,
            'provinsi_id' => $prov->id,
            'kabupaten_kota_id' => $kabTarget->id,
            'min_weight' => 10,
            'max_weight' => 50,
            'delivery_fee' => 33000,
        ]);
        ExpeditionDeliveryFee::factory()->create([
            'expedition_id' => $jnt->id,
            'provinsi_id' => $prov->id,
            'kabupaten_kota_id' => null,
            'min_weight' => 10,
            'max_weight' => 50,
            'delivery_fee' => 40700,
        ]);

        $packetLight = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'default_package_id' => $packageLight->id,
            'expedition_id' => $jnt->id,
            'provinsi_id' => $prov->id,
            'kabupaten_kota_id' => $kabTarget->id,
        ]);

        $genLight = $this->postJson("/api/v1/modules/cmo/payment-packets/{$packetLight->id}/generate-invoice", [
            'use_midtrans' => false,
        ])->assertSuccessful();
        expect((float) $genLight->json('data.expedition_delivery_fee'))->toBe(30000.0);
        expect((float) $genLight->json('data.gross_amount'))->toBe(530000.0);

        // Medium weight in another kabupaten falls back to province-level rate (40700)
        $packetProvFallback = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'default_package_id' => $packageMedium->id,
            'expedition_id' => $jnt->id,
            'provinsi_id' => $prov->id,
            'kabupaten_kota_id' => $kabOther->id,
        ]);

        $genProv = $this->postJson("/api/v1/modules/cmo/payment-packets/{$packetProvFallback->id}/generate-invoice", [
            'use_midtrans' => false,
        ])->assertSuccessful();
        expect((float) $genProv->json('data.expedition_delivery_fee'))->toBe(40700.0);
        expect((float) $genProv->json('data.gross_amount'))->toBe(840700.0);
    });
});
