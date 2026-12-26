<?php

use App\Enums\Agama;
use App\Enums\GolonganDarah;
use App\Enums\JenisDokumen;
use App\Enums\JenisKelamin;
use App\Enums\MenuPermission;
use App\Enums\PaymentInvoiceStatus;
use App\Models\CapitalCompany;
use App\Models\Company;
use App\Models\CompanyAsset;
use App\Models\CompanyBankAccount;
use App\Models\DefaultPackage;
use App\Models\Employee;
use App\Models\EmployeePosition;
use App\Models\EmploymentStatus;
use App\Models\ExpenseCategory;
use App\Models\ExpenseItem;
use App\Models\ExpenseType;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketContract;
use App\Models\PaymentPacketInvoice;
use App\Models\PayrollGrade;
use App\Models\TaxStatus;
use App\Models\User;
use App\Models\WhatsAppMessage;
use App\Services\DiscordErrorReporterService;
use App\Services\DocumentService;
use Database\Seeders\PermissionSeeder;
use Illuminate\Http\Client\Request as HttpClientRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;

describe('Security Audit Patches Verification', function () {
    beforeEach(function () {
        Cache::flush();
        PermissionSeeder::seedDefaults();
    });

    it('enforces cross-company IDOR isolation on list, filter, show, create, update, and delete across modules', function () {
        $companyA = Company::factory()->create(['name' => 'PT. Tenant A']);
        $companyB = Company::factory()->create(['name' => 'PT. Tenant B']);

        $catA = ExpenseCategory::factory()->create(['company_id' => $companyA->id]);
        $typeA = ExpenseType::factory()->create(['company_id' => $companyA->id, 'expense_category_id' => $catA->id]);
        $itemA = ExpenseItem::factory()->create([
            'company_id' => $companyA->id,
            'expense_category_id' => $catA->id,
            'expense_type_id' => $typeA->id,
            'name' => 'Expense A',
        ]);

        $catB = ExpenseCategory::factory()->create(['company_id' => $companyB->id]);
        $typeB = ExpenseType::factory()->create(['company_id' => $companyB->id, 'expense_category_id' => $catB->id]);
        $itemB = ExpenseItem::factory()->create([
            'company_id' => $companyB->id,
            'expense_category_id' => $catB->id,
            'expense_type_id' => $typeB->id,
            'name' => 'Expense B',
        ]);

        $bankB = CompanyBankAccount::factory()->create(['company_id' => $companyB->id]);
        $capitalB = CapitalCompany::factory()->create(['company_id' => $companyB->id]);
        $assetB = CompanyAsset::factory()->create(['company_id' => $companyB->id]);
        $empB = Employee::factory()->create(['company_id' => $companyB->id]);

        $pkgB = DefaultPackage::factory()->create(['company_owner_id' => $companyB->id]);
        $packetB = PaymentPacket::factory()->create([
            'company_owner_id' => $companyB->id,
            'default_package_id' => $pkgB->id,
        ]);
        $invoiceB = PaymentPacketInvoice::factory()->create([
            'company_owner_id' => $companyB->id,
            'payment_packet_id' => $packetB->id,
            'default_package_id' => $pkgB->id,
        ]);
        $contractB = PaymentPacketContract::factory()->create([
            'payment_packet_id' => $packetB->id,
        ]);
        $waB = WhatsAppMessage::factory()->create(['company_id' => $companyB->id]);

        // Warm caches as superadmin first
        actingAsErpUser();
        $this->getJson('/api/v1/modules/cfo/expense-items')->assertOk()->assertJsonCount(2, 'data');

        // Switch to user scoped ONLY to Company A with broad module permissions
        $tenantAUser = actingAsErpUserWithRole('tenant_a_manager', [
            MenuPermission::CFO_ITEM_OPERASIONAL->value,
            MenuPermission::CFO_MASTER_REKENING_PERUSAHAAN->value,
            MenuPermission::CFO_DAFTAR_KAPITAL_PERUSAHAAN->value,
            MenuPermission::CFO_MASTER_ASET->value,
            MenuPermission::CHO_INPUT_KARYAWAN->value,
            MenuPermission::CMO_PAKET_USAHA->value,
        ], [$companyA->id]);

        // Unfiltered list (even from warm cache!) only returns Company A items
        $this->getJson('/api/v1/modules/cfo/expense-items')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $itemA->id);

        // Explicit ?filter[company_id]=B returns 0 items
        $this->getJson("/api/v1/modules/cfo/expense-items?filter[company_id]={$companyB->id}")
            ->assertOk()
            ->assertJsonCount(0, 'data');

        // Direct IDOR show/update/delete/create on Company B records return 403
        $this->getJson("/api/v1/modules/cfo/expense-items/{$itemB->id}")->assertForbidden();
        $this->patchJson("/api/v1/modules/cfo/expense-items/{$itemB->id}", ['name' => 'Hacked'])->assertForbidden();
        $this->deleteJson("/api/v1/modules/cfo/expense-items/{$itemB->id}")->assertForbidden();
        $this->postJson('/api/v1/modules/cfo/expense-items', [
            'company_id' => $companyB->id,
            'expense_type_id' => $typeB->id,
            'name' => 'Cross Tenant Expense',
            'amount' => 1000,
            'purchased_on' => '2026-12-01',
        ])->assertForbidden();

        $this->getJson("/api/v1/modules/cfo/company-bank-accounts/{$bankB->id}")->assertForbidden();
        $this->getJson("/api/v1/modules/cfo/capital-companies/{$capitalB->id}")->assertForbidden();
        $this->getJson("/api/v1/modules/cfo/company-assets/{$assetB->id}")->assertForbidden();
        $this->getJson("/api/v1/modules/cho/employees/{$empB->id}")->assertForbidden();
        $this->getJson("/api/v1/modules/cmo/payment-packets/{$packetB->id}")->assertForbidden();
        $this->postJson("/api/v1/modules/cmo/payment-packets/{$packetB->id}/generate-invoice", [])->assertForbidden();
        $this->getJson("/api/v1/modules/cmo/payment-packet-invoices/{$invoiceB->id}")->assertForbidden();
        $this->getJson("/api/v1/modules/cmo/payment-packet-contracts/{$contractB->id}")->assertForbidden();
        $this->getJson("/api/v1/whatsapp/messages/{$waB->id}")->assertForbidden();

        // Legitimate Company A read still works
        $this->getJson("/api/v1/modules/cfo/expense-items/{$itemA->id}")->assertOk();
    });

    it('blocks privilege escalation in ChoRoleController, ChoUserController, and WhatsAppController', function () {
        $companyA = Company::factory()->create();
        $companyB = Company::factory()->create();

        // Basic staff cannot access WhatsApp endpoints
        $staff = User::factory()->create();
        $staff->assignRole('staff');
        Sanctum::actingAs($staff);

        $this->getJson('/api/v1/whatsapp/messages')->assertForbidden();
        $this->postJson('/api/v1/whatsapp/messages/text', [
            'to' => '081234567890',
            'body' => 'Unauthorized blast',
        ])->assertForbidden();

        // CHO manager cannot escalate privileges via Role creation/update or self-role assignment
        $choManager = actingAsErpUserWithRole('cho_limited_mgr', [
            MenuPermission::CHO_KELOLA_USER->value,
            MenuPermission::CHO_KELOLA_ROLE->value,
        ], [$companyA->id]);

        // Cannot modify own roles
        $this->putJson("/api/v1/modules/cho/users/{$choManager->id}", [
            'name' => $choManager->name,
            'roles' => ['cfo'],
        ])->assertForbidden();

        // Cannot create a role with permissions the actor does not possess
        $this->postJson('/api/v1/modules/cho/roles', [
            'name' => 'escalated_role',
            'permissions' => [MenuPermission::CFO_PERUSAHAAN->value],
            'company_ids' => [$companyA->id],
        ])->assertForbidden();

        // Cannot create a role granting access to an unauthorized company
        $this->postJson('/api/v1/modules/cho/roles', [
            'name' => 'cross_company_role',
            'permissions' => [MenuPermission::CHO_KELOLA_USER->value],
            'company_ids' => [$companyB->id],
        ])->assertForbidden();

        // Cannot modify or delete superadmin role
        $superRole = \Spatie\Permission\Models\Role::query()
            ->where('name', User::SUPERADMIN_ROLE)
            ->firstOrFail();

        $this->putJson("/api/v1/modules/cho/roles/{$superRole->id}", [
            'name' => User::SUPERADMIN_ROLE,
            'permissions' => [MenuPermission::CHO_KELOLA_USER->value],
        ])->assertForbidden();
        $this->deleteJson("/api/v1/modules/cho/roles/{$superRole->id}")->assertForbidden();
    });

    it('protects /api/metrics in production from unauthenticated external requests', function () {
        $originalEnv = app()->environment();
        app()->detectEnvironment(fn () => 'production');

        try {
            config()->set('prometheus.metrics_token', 'prod-metrics-secret');

            // Public proxied request without token is denied
            $this->withHeaders(['X-Forwarded-For' => '203.0.113.10'])
                ->get('/api/metrics')
                ->assertForbidden();

            // Request with valid bearer metrics token succeeds
            $this->withHeaders([
                'X-Forwarded-For' => '203.0.113.10',
                'Authorization' => 'Bearer prod-metrics-secret',
            ])->get('/api/metrics')->assertOk();

            // Superadmin user succeeds
            $admin = User::factory()->create();
            $admin->assignRole(User::SUPERADMIN_ROLE);
            Sanctum::actingAs($admin);
            $this->withHeaders(['X-Forwarded-For' => '203.0.113.10'])
                ->get('/api/metrics')
                ->assertOk();
        } finally {
            app()->detectEnvironment(fn () => $originalEnv);
        }
    });

    it('prevents Midtrans webhook amount mismatch and paid-invoice state downgrade', function () {
        config()->set('midtrans.server_key', 'SB-Mid-server-SEC');

        $invoice = PaymentPacketInvoice::factory()->create([
            'order_id' => 'INV-SEC-001',
            'gross_amount' => 500000.00,
            'payment_status' => PaymentInvoiceStatus::Paid,
            'paid_at' => now()->subMinute(),
        ]);

        // 1. Amount mismatch fails with 422 even with valid SHA-512 signature for the spoofed amount
        $mismatchSig = hash('sha512', 'INV-SEC-001200100.00SB-Mid-server-SEC');
        $this->postJson('/api/v1/webhooks/midtrans', [
            'order_id' => 'INV-SEC-001',
            'status_code' => '200',
            'gross_amount' => '100.00',
            'signature_key' => $mismatchSig,
            'transaction_status' => 'settlement',
        ])->assertUnprocessable();

        // 2. Replaying an expire webhook against an already Paid invoice does NOT downgrade it
        $expireSig = hash('sha512', 'INV-SEC-001202500000.00SB-Mid-server-SEC');
        $this->postJson('/api/v1/webhooks/midtrans', [
            'order_id' => 'INV-SEC-001',
            'status_code' => '202',
            'gross_amount' => '500000.00',
            'signature_key' => $expireSig,
            'transaction_status' => 'expire',
        ])->assertOk()
            ->assertJsonPath('data.payment_status', PaymentInvoiceStatus::Paid->value);

        expect($invoice->fresh()->payment_status)->toBe(PaymentInvoiceStatus::Paid);
    });

    it('prevents unauthenticated user_id spoofing and redacts gateway keys in Discord error reports', function () {
        DiscordErrorReporterService::resetInProcessState();
        config([
            'error_reporting.enabled' => true,
            'error_reporting.webhook_url' => 'https://discord.com/api/webhooks/123456/secret-webhook',
            'error_reporting.environments' => ['testing'],
            'error_reporting.cooldown_seconds' => 60,
            'error_reporting.dispatch_mode' => 'sync',
        ]);

        Http::fake([
            'https://discord.com/api/webhooks/*' => Http::response(null, 204),
        ]);

        auth()->forgetGuards();

        $this->postJson('/api/v1/error-reports', [
            'kind' => 'window_error',
            'name' => 'Error',
            'message' => 'Failed with SB-Mid-server-XYZ123 and EAAGabc999',
            'user_id' => 1,
            'company_id' => 99,
        ])->assertStatus(202);

        Http::assertSent(function (HttpClientRequest $req): bool {
            $embeds = $req->data()['embeds'] ?? [];
            $jsonRaw = substr($embeds[1]['description'], strlen("```json\n"), -strlen("\n```"));
            $decoded = json_decode($jsonRaw, true);

            expect($decoded['error']['message'])->not->toContain('SB-Mid-server-XYZ123');
            expect($decoded['error']['message'])->not->toContain('EAAGabc999');
            expect($decoded['client']['user_id'] ?? null)->toBeNull();
            expect($decoded['client']['company_id'] ?? null)->toBeNull();

            return true;
        });
    });

    it('rejects javascript/traversal URLs and enforces safe upload extensions', function () {
        Storage::fake('public');
        actingAsErpUser();

        $company = Company::factory()->create();
        $position = EmployeePosition::factory()->create();
        $status = EmploymentStatus::factory()->create();
        $grade = PayrollGrade::factory()->create();
        $taxStatus = TaxStatus::factory()->create();

        // SaveEmployeeRequest rejects javascript: URLs in photo_url and documents.*.file_url
        $this->postJson('/api/v1/modules/cho/employees', [
            'company_id' => $company->id,
            'employee_position_id' => $position->id,
            'employment_status_id' => $status->id,
            'payroll_grade_id' => $grade->id,
            'tax_status_id' => $taxStatus->id,
            'name' => 'XSS Test',
            'email' => 'xss@foodlab.test',
            'phone' => '081234567890',
            'photo_url' => 'javascript:alert(1)',
            'nik_ktp' => '3273011504960777',
            'nickname' => 'XSS',
            'birth_place' => 'Bandung',
            'birth_date' => '1995-01-01',
            'gender' => JenisKelamin::LAKI_LAKI->value,
            'religion' => Agama::ISLAM->value,
            'blood_type' => GolonganDarah::O->value,
            'mother_name' => 'Ibu',
            'ktp_address' => 'Alamat',
            'domicile_address' => 'Alamat',
            'whatsapp_number' => '081234567890',
            'emergency_phone_number' => '081234567891',
            'instagram' => '@x',
            'tiktok' => '@x',
            'bpjs_ketenagakerjaan' => '123',
            'bpjs_kesehatan' => '123',
            'npwp_number' => '123',
            'documents' => [
                [
                    'document_type' => JenisDokumen::KTP->value,
                    'file_url' => 'javascript:alert(2)',
                ],
            ],
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['photo_url', 'documents.0.file_url']);

        // Path traversal rejected in contract document file_url
        $pkg = DefaultPackage::factory()->create(['company_owner_id' => $company->id]);
        $packet = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'default_package_id' => $pkg->id,
        ]);
        $contract = PaymentPacketContract::factory()->create(['payment_packet_id' => $packet->id]);

        $this->postJson('/api/v1/modules/cmo/payment-packet-contract-documents', [
            'payment_packet_contract_id' => $contract->id,
            'document_type' => 'surat_perjanjian',
            'file_url' => '/storage/../../etc/passwd',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['file_url']);

        // SendWhatsAppMediaRequest rejects non-HTTP schemes
        $this->postJson('/api/v1/whatsapp/messages/media', [
            'company_id' => $company->id,
            'to' => '081234567890',
            'type' => 'document',
            'media_url' => 'ftp://internal.local/secret.pdf',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['media_url']);

        // DocumentService derives safe extension from MIME/allowlist
        $docService = new DocumentService('public', 'public');
        $pdf = UploadedFile::fake()->create('doc.pdf', 10, 'application/pdf');
        $uploaded = $docService->upload($pdf, 'security-test', documentType: JenisDokumen::KTP);
        expect($uploaded['path'])->toEndWith('.pdf');
    });
});
