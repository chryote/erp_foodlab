<?php

use App\Enums\BankProvider;
use App\Enums\MenuPermission;
use App\Models\CapitalCompany;
use App\Models\CapitalCompanyTransfer;
use App\Models\Company;
use App\Models\CompanyBankAccount;
use App\Modules\CFO\Services\CompanyBankAccountService;
use Illuminate\Support\Facades\Cache;

describe('CFO CompanyBankAccount CRUD API (/api/v1/modules/cfo/company-bank-accounts)', function () {
    beforeEach(function () {
        Cache::flush();
        actingAsErpUser();
    });

    it('exposes bank_provider and capital_transfer_method options on /api/v1/modules/cfo/enums', function () {
        $response = $this->getJson('/api/v1/modules/cfo/enums');

        $response->assertOk()
            ->assertJsonPath('data.bank_provider.0.value', BankProvider::BCA->value)
            ->assertJsonPath('data.capital_transfer_method.0.value', 'Transfer')
            ->assertJsonPath('data.capital_transfer_method.1.value', 'Tunai');
    });

    it('lists, filters, sorts, paginates, and caches company bank accounts', function () {
        $companyA = Company::factory()->create(['name' => 'PT. Slaras Alpha']);
        $companyB = Company::factory()->create(['name' => 'PT. Slaras Beta']);

        $acc1 = CompanyBankAccount::factory()->create([
            'company_id' => $companyA->id,
            'bank_provider' => BankProvider::BCA,
            'account_number' => '1380017389045',
        ]);
        $acc2 = CompanyBankAccount::factory()->create([
            'company_id' => $companyA->id,
            'bank_provider' => BankProvider::Mandiri,
            'account_number' => '9988776655',
        ]);
        CompanyBankAccount::factory()->create([
            'company_id' => $companyB->id,
            'bank_provider' => BankProvider::BNI,
            'account_number' => '4455667788',
        ]);

        expect(Cache::has(CompanyBankAccountService::CACHE_KEY_LIST))->toBeFalse();

        $all = $this->getJson('/api/v1/modules/cfo/company-bank-accounts');
        $all->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('meta.cache_key', CompanyBankAccountService::CACHE_KEY_LIST);

        expect(Cache::has(CompanyBankAccountService::CACHE_KEY_LIST))->toBeTrue();

        $this->getJson("/api/v1/modules/cfo/company-bank-accounts?company_id={$companyA->id}&sort=bank_provider")
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $acc1->id)
            ->assertJsonPath('data.1.id', $acc2->id);

        $this->getJson('/api/v1/modules/cfo/company-bank-accounts?search=998877')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $acc2->id);

        $this->getJson('/api/v1/modules/cfo/company-bank-accounts?page=1&per_page=2')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.total', 3)
            ->assertJsonPath('meta.last_page', 2);
    });

    it('creates, shows, updates, patches, and soft-deletes a company bank account', function () {
        $company = Company::factory()->create(['name' => 'PT. Foodlab']);

        $createRes = $this->postJson('/api/v1/modules/cfo/company-bank-accounts', [
            'company_id' => $company->id,
            'bank_provider' => 'BCA',
            'account_number' => '  1380017389045  ',
        ]);

        $createRes->assertCreated()
            ->assertJsonPath('data.company_id', $company->id)
            ->assertJsonPath('data.bank_provider', 'BCA')
            ->assertJsonPath('data.account_number', '1380017389045')
            ->assertJsonMissingPath('data.active_flag');

        $accountId = (int) $createRes->json('data.id');

        $this->getJson("/api/v1/modules/cfo/company-bank-accounts/{$accountId}")
            ->assertOk()
            ->assertJsonPath('data.account_number', '1380017389045');

        $this->putJson("/api/v1/modules/cfo/company-bank-accounts/{$accountId}", [
            'company_id' => $company->id,
            'bank_provider' => 'Mandiri',
            'account_number' => '9988776655',
        ])->assertOk()
            ->assertJsonPath('data.bank_provider', 'Mandiri')
            ->assertJsonPath('data.account_number', '9988776655');

        $this->patchJson("/api/v1/modules/cfo/company-bank-accounts/{$accountId}", [
            'account_number' => '1122334455',
        ])->assertOk()
            ->assertJsonPath('data.bank_provider', 'Mandiri')
            ->assertJsonPath('data.account_number', '1122334455');

        $this->deleteJson("/api/v1/modules/cfo/company-bank-accounts/{$accountId}")
            ->assertOk();

        $this->assertSoftDeleted('company_bank_accounts', ['id' => $accountId]);
    });

    it('rejects duplicate active account per company and provider, and blocks deleting referenced accounts', function () {
        $companyA = Company::factory()->create();
        $companyB = Company::factory()->create();

        $first = $this->postJson('/api/v1/modules/cfo/company-bank-accounts', [
            'company_id' => $companyA->id,
            'bank_provider' => 'BCA',
            'account_number' => '1234567890',
        ])->assertCreated();

        // Duplicate in same company & provider
        $this->postJson('/api/v1/modules/cfo/company-bank-accounts', [
            'company_id' => $companyA->id,
            'bank_provider' => 'BCA',
            'account_number' => '  1234567890 ',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['account_number']);

        // Same account number allowed in different company
        $this->postJson('/api/v1/modules/cfo/company-bank-accounts', [
            'company_id' => $companyB->id,
            'bank_provider' => 'BCA',
            'account_number' => '1234567890',
        ])->assertCreated();

        // Invalid bank provider
        $this->postJson('/api/v1/modules/cfo/company-bank-accounts', [
            'company_id' => $companyA->id,
            'bank_provider' => 'UNKNOWN_BANK',
            'account_number' => '',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['bank_provider', 'account_number']);

        // Referenced by a capital transfer -> cannot delete or move company
        $capital = CapitalCompany::factory()->create(['company_id' => $companyA->id]);
        CapitalCompanyTransfer::factory()->create([
            'capital_company_id' => $capital->id,
            'company_bank_account_id' => $first->json('data.id'),
            'payment_method' => 'Transfer',
            'amount' => 10000000,
        ]);

        $this->deleteJson('/api/v1/modules/cfo/company-bank-accounts/'.$first->json('data.id'))
            ->assertUnprocessable();

        $companyC = Company::factory()->create();

        $this->patchJson('/api/v1/modules/cfo/company-bank-accounts/'.$first->json('data.id'), [
            'company_id' => $companyC->id,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['company_id']);
    });

    it('allows stakeholder viewers to read company bank accounts while restricting writes to master_rekening_perusahaan permission', function () {
        $company = Company::factory()->create();
        $account = CompanyBankAccount::factory()->create(['company_id' => $company->id]);

        actingAsErpUserWithRole('stakeholder_editor', [
            MenuPermission::CFO_DAFTAR_KAPITAL_PERUSAHAAN->value,
        ], [$company->id]);

        $this->getJson('/api/v1/modules/cfo/company-bank-accounts')->assertOk();
        $this->getJson("/api/v1/modules/cfo/company-bank-accounts/{$account->id}")->assertOk();

        $this->postJson('/api/v1/modules/cfo/company-bank-accounts', [
            'company_id' => $company->id,
            'bank_provider' => 'BCA',
            'account_number' => '88888888',
        ])->assertForbidden();
    });
});
