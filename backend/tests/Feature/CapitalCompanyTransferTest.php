<?php

use App\Enums\BankProvider;
use App\Enums\CapitalTransferMethod;
use App\Models\CapitalCompany;
use App\Models\CapitalCompanyTransfer;
use App\Models\Company;
use App\Models\CompanyBankAccount;
use App\Modules\CFO\Services\CapitalCompanyTransferService;
use Illuminate\Support\Facades\Cache;

describe('CFO CapitalCompanyTransfer CRUD API (/api/v1/modules/cfo/capital-company-transfers)', function () {
    beforeEach(function () {
        Cache::flush();
        actingAsErpUser();
    });

    it('creates, lists, updates, patches, and soft-deletes transfer and tunai accounting notes', function () {
        $company = Company::factory()->create(['name' => 'PT. Slaras Nusa Foodlab']);
        $bankAccount = CompanyBankAccount::factory()->create([
            'company_id' => $company->id,
            'bank_provider' => BankProvider::BCA,
            'account_number' => '1380017389045',
        ]);
        $stakeholder = CapitalCompany::factory()->create([
            'company_id' => $company->id,
            'stakeholder_name' => 'Rian',
            'capital' => 25000000,
        ]);

        expect(Cache::has(CapitalCompanyTransferService::CACHE_KEY_LIST))->toBeFalse();

        // Transfer via company bank account
        $transferRes = $this->postJson('/api/v1/modules/cfo/capital-company-transfers', [
            'capital_company_id' => $stakeholder->id,
            'payment_method' => CapitalTransferMethod::Transfer->value,
            'company_bank_account_id' => $bankAccount->id,
            'amount' => 10000000,
            'notes' => '  Setoran tahap 1  ',
        ]);

        $transferRes->assertCreated()
            ->assertJsonPath('data.capital_company_id', $stakeholder->id)
            ->assertJsonPath('data.company_bank_account_id', $bankAccount->id)
            ->assertJsonPath('data.payment_method', 'Transfer')
            ->assertJsonPath('data.notes', 'Setoran tahap 1')
            ->assertJsonPath('data.company_bank_account.bank_provider', 'BCA')
            ->assertJsonPath('data.company_bank_account.account_number', '1380017389045');

        expect((float) $transferRes->json('data.amount'))->toBe(10000000.0);

        // Tunai without bank account
        $tunaiRes = $this->postJson('/api/v1/modules/cfo/capital-company-transfers', [
            'capital_company_id' => $stakeholder->id,
            'payment_method' => CapitalTransferMethod::Tunai->value,
            'company_bank_account_id' => null,
            'amount' => 5000000,
            'notes' => 'Tunai kantor',
        ]);

        $tunaiRes->assertCreated()
            ->assertJsonPath('data.payment_method', 'Tunai')
            ->assertJsonPath('data.company_bank_account_id', null);

        $listRes = $this->getJson("/api/v1/modules/cfo/capital-company-transfers?capital_company_id={$stakeholder->id}");
        $listRes->assertOk()
            ->assertJsonCount(2, 'data');

        expect((float) $listRes->json('meta.total_transferred'))->toBe(15000000.0);

        // Unfiltered list caches
        $this->getJson('/api/v1/modules/cfo/capital-company-transfers')->assertOk();
        expect(Cache::has(CapitalCompanyTransferService::CACHE_KEY_LIST))->toBeTrue();

        $transferId = (int) $transferRes->json('data.id');

        // PATCH switching from Transfer to Tunai clears company_bank_account_id
        $patchRes = $this->patchJson("/api/v1/modules/cfo/capital-company-transfers/{$transferId}", [
            'payment_method' => 'Tunai',
            'amount' => 12000000,
        ]);
        $patchRes->assertOk()
            ->assertJsonPath('data.payment_method', 'Tunai')
            ->assertJsonPath('data.company_bank_account_id', null);

        expect((float) $patchRes->json('data.amount'))->toBe(12000000.0);

        // PUT back to Transfer
        $this->putJson("/api/v1/modules/cfo/capital-company-transfers/{$transferId}", [
            'capital_company_id' => $stakeholder->id,
            'payment_method' => 'Transfer',
            'company_bank_account_id' => $bankAccount->id,
            'amount' => 10000000,
            'notes' => 'Updated transfer note',
        ])->assertOk()
            ->assertJsonPath('data.payment_method', 'Transfer')
            ->assertJsonPath('data.company_bank_account_id', $bankAccount->id)
            ->assertJsonPath('data.notes', 'Updated transfer note');

        $this->deleteJson("/api/v1/modules/cfo/capital-company-transfers/{$transferId}")
            ->assertOk();

        $this->assertSoftDeleted('capital_company_transfers', ['id' => $transferId]);
    });

    it('validates bank account requirements, cross-company isolation, and positive amount bounds', function () {
        $companyA = Company::factory()->create();
        $companyB = Company::factory()->create();
        $stakeholderA = CapitalCompany::factory()->create(['company_id' => $companyA->id]);
        $bankB = CompanyBankAccount::factory()->create(['company_id' => $companyB->id]);

        // Transfer without bank account -> 422
        $this->postJson('/api/v1/modules/cfo/capital-company-transfers', [
            'capital_company_id' => $stakeholderA->id,
            'payment_method' => 'Transfer',
            'amount' => 1000000,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['company_bank_account_id']);

        // Transfer using another company's bank account -> 422
        $this->postJson('/api/v1/modules/cfo/capital-company-transfers', [
            'capital_company_id' => $stakeholderA->id,
            'payment_method' => 'Transfer',
            'company_bank_account_id' => $bankB->id,
            'amount' => 1000000,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['company_bank_account_id']);

        // Tunai with bank account -> 422
        $bankA = CompanyBankAccount::factory()->create(['company_id' => $companyA->id]);
        $this->postJson('/api/v1/modules/cfo/capital-company-transfers', [
            'capital_company_id' => $stakeholderA->id,
            'payment_method' => 'Tunai',
            'company_bank_account_id' => $bankA->id,
            'amount' => 1000000,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['company_bank_account_id']);

        // Zero or negative amount -> 422
        $this->postJson('/api/v1/modules/cfo/capital-company-transfers', [
            'capital_company_id' => $stakeholderA->id,
            'payment_method' => 'Tunai',
            'amount' => 0,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['amount']);
    });

    it('soft-deletes child capital transfer notes when stakeholder is soft-deleted', function () {
        $company = Company::factory()->create();
        $stakeholder = CapitalCompany::factory()->create(['company_id' => $company->id]);
        $transfer = CapitalCompanyTransfer::factory()->create([
            'capital_company_id' => $stakeholder->id,
            'payment_method' => 'Tunai',
            'amount' => 2500000,
        ]);

        $this->deleteJson("/api/v1/modules/cfo/capital-companies/{$stakeholder->id}")
            ->assertOk();

        $this->assertSoftDeleted('capital_companies', ['id' => $stakeholder->id]);
        $this->assertSoftDeleted('capital_company_transfers', ['id' => $transfer->id]);
    });
});
