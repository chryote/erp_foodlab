<?php

use App\Enums\ContractDocumentType;
use App\Http\Resources\PaymentPacketContractDocumentResource;
use App\Models\Company;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketContract;
use App\Models\PaymentPacketContractDocument;
use App\Modules\CMO\Services\CmoService;
use App\Modules\CMO\Services\PaymentPacketContractDocumentService;
use App\Modules\CMO\Services\PaymentPacketContractService;
use App\Modules\CMO\Services\PaymentPacketService;
use App\Support\IndexQuery;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

describe('PaymentPacketContractDocument CMO module', function () {
    beforeEach(function () {
        Cache::flush();
        actingAsErpUser();
    });

    it('supports CRUD, primary document auto-linking, QueryBuilder filtering/sorting/includes/pagination, active_company scoping, and caching', function () {
        $companyA = Company::factory()->create(['name' => 'PT. Dokumen Alpha']);
        $companyB = Company::factory()->create(['name' => 'PT. Dokumen Beta']);

        $packetA = PaymentPacket::factory()->create(['company_owner_id' => $companyA->id]);
        $packetB = PaymentPacket::factory()->create(['company_owner_id' => $companyB->id]);

        $contractA = PaymentPacketContract::factory()->create(['payment_packet_id' => $packetA->id]);
        $contractB = PaymentPacketContract::factory()->create(['payment_packet_id' => $packetB->id]);

        // Warm dependent caches to confirm writes invalidate them
        $this->getJson('/api/v1/modules/cmo')->assertOk();
        $this->getJson('/api/v1/modules/cmo/payment-packets')->assertOk();
        $this->getJson('/api/v1/modules/cmo/payment-packet-contracts')->assertOk();
        expect(Cache::has(CmoService::CACHE_KEY))->toBeTrue();
        expect(Cache::has(PaymentPacketService::CACHE_KEY_LIST))->toBeTrue();
        expect(Cache::has(PaymentPacketContractService::CACHE_KEY_LIST))->toBeTrue();

        // POST first document auto-links parent contract's primary document
        $createRes = $this->postJson('/api/v1/modules/cmo/payment-packet-contract-documents', [
            'payment_packet_contract_id' => $contractA->id,
            'document_type' => '  akad_kredit  ',
            'file_url' => '  https://cdn.example.com/contracts/akad-01.pdf  ',
        ]);

        $createRes->assertCreated()
            ->assertJsonStructure([
                'data' => [
                    'id',
                    'payment_packet_contract_id',
                    'document_type',
                    'file_url',
                    'contract' => ['id', 'payment_packet_id', 'payment_packet_contract_document_id', 'is_signed'],
                    'created_at',
                    'updated_at',
                    'deleted_at',
                ],
            ])
            ->assertJsonMissingPath('data.active_flag')
            ->assertJsonPath('data.payment_packet_contract_id', $contractA->id)
            ->assertJsonPath('data.document_type', 'akad_kredit')
            ->assertJsonPath('data.file_url', 'https://cdn.example.com/contracts/akad-01.pdf')
            ->assertJsonPath('data.contract.payment_packet_contract_document_id', $createRes->json('data.id'));

        expect(Cache::has(CmoService::CACHE_KEY))->toBeFalse();
        expect(Cache::has(PaymentPacketService::CACHE_KEY_LIST))->toBeFalse();
        expect(Cache::has(PaymentPacketContractService::CACHE_KEY_LIST))->toBeFalse();

        $docA1Id = (int) $createRes->json('data.id');

        // POST second document does NOT overwrite existing primary document
        $secondRes = $this->postJson('/api/v1/modules/cmo/payment-packet-contract-documents', [
            'payment_packet_contract_id' => $contractA->id,
            'document_type' => ContractDocumentType::Ktp->value,
            'file_url' => '/storage/documents/contracts/ktp-a1.pdf',
        ])->assertCreated()
            ->assertJsonPath('data.document_type', 'ktp');

        $docA2Id = (int) $secondRes->json('data.id');
        expect((int) $contractA->fresh()->payment_packet_contract_document_id)->toBe($docA1Id);

        $docB1 = PaymentPacketContractDocument::factory()->create([
            'payment_packet_contract_id' => $contractB->id,
            'document_type' => ContractDocumentType::BeritaAcara,
            'file_url' => '/storage/documents/contracts/ba-100%_beta.pdf',
        ]);

        // Unfiltered list populates cache and uses defaultSort('id')
        expect(Cache::has(PaymentPacketContractDocumentService::CACHE_KEY_LIST))->toBeFalse();

        $this->getJson('/api/v1/modules/cmo/payment-packet-contract-documents')
            ->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('meta.cache_key', PaymentPacketContractDocumentService::CACHE_KEY_LIST)
            ->assertJsonPath('data.0.id', $docA1Id)
            ->assertJsonPath('data.1.id', $docA2Id)
            ->assertJsonPath('data.2.id', $docB1->id);

        expect(Cache::has(PaymentPacketContractDocumentService::CACHE_KEY_LIST))->toBeTrue();

        // ?active_company=1 scoping through contract.paymentPacket.company_owner_id
        $this->getJson('/api/v1/modules/cmo/payment-packet-contract-documents?active_company=1', [
            'X-Active-Company-Id' => (string) $companyA->id,
        ])->assertOk()->assertJsonCount(2, 'data');

        $this->getJson('/api/v1/modules/cmo/payment-packet-contract-documents?active_company=1', [
            'X-Active-Company-Id' => (string) $companyB->id,
        ])->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $docB1->id);

        // Filters: payment_packet_contract_id, document_type (LIKE + whitespace-only), search (escaped LIKE)
        $this->getJson("/api/v1/modules/cmo/payment-packet-contract-documents?filter[payment_packet_contract_id]={$contractA->id}")
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->getJson('/api/v1/modules/cmo/payment-packet-contract-documents?filter[document_type]=akad')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $docA1Id);

        $this->getJson('/api/v1/modules/cmo/payment-packet-contract-documents?filter[document_type]=%20%20%20')
            ->assertOk()
            ->assertJsonCount(3, 'data');

        $this->getJson('/api/v1/modules/cmo/payment-packet-contract-documents?filter[search]='.urlencode('100%'))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $docB1->id);

        // Sorts, pagination + per_page cap, and includes
        $this->getJson('/api/v1/modules/cmo/payment-packet-contract-documents?sort=-document_type&per_page=2&page=1')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.total', 3)
            ->assertJsonPath('data.0.id', $docA2Id);

        $this->getJson('/api/v1/modules/cmo/payment-packet-contract-documents?page=1&per_page=99999')
            ->assertOk()
            ->assertJsonPath('meta.per_page', IndexQuery::MAX_PER_PAGE);

        $this->getJson('/api/v1/modules/cmo/payment-packet-contract-documents?include=contract')
            ->assertOk()
            ->assertJsonStructure(['data' => [['id', 'payment_packet_contract_id', 'document_type', 'file_url', 'contract']]]);

        // Show single document
        $this->getJson("/api/v1/modules/cmo/payment-packet-contract-documents/{$docA1Id}")
            ->assertOk()
            ->assertJsonPath('data.id', $docA1Id)
            ->assertJsonPath('data.contract.id', $contractA->id);

        // PUT update
        $this->putJson("/api/v1/modules/cmo/payment-packet-contract-documents/{$docA2Id}", [
            'payment_packet_contract_id' => $contractA->id,
            'document_type' => ContractDocumentType::SuratPerjanjian->value,
            'file_url' => '/storage/documents/contracts/sp-a1-v2.pdf',
        ])->assertOk()
            ->assertJsonPath('data.document_type', 'surat_perjanjian')
            ->assertJsonPath('data.file_url', '/storage/documents/contracts/sp-a1-v2.pdf');

        // Partial PATCH update
        $this->patchJson("/api/v1/modules/cmo/payment-packet-contract-documents/{$docA2Id}", [
            'file_url' => 'https://cdn.example.com/contracts/sp-a1-final.pdf',
        ])->assertOk()
            ->assertJsonPath('data.document_type', 'surat_perjanjian')
            ->assertJsonPath('data.file_url', 'https://cdn.example.com/contracts/sp-a1-final.pdf');

        // Resource shape sanity
        $model = PaymentPacketContractDocument::query()->with('contract')->findOrFail($docA2Id);
        $resolved = (new PaymentPacketContractDocumentResource($model))->resolve(Request::create('/'));
        expect($resolved)->toHaveKeys([
            'id',
            'payment_packet_contract_id',
            'document_type',
            'file_url',
            'contract',
        ])->not->toHaveKey('active_flag');
    });

    it('enforces validation rules, duplicate document_type guards, signed-contract delete protection, and soft-delete re-create', function () {
        $company = Company::factory()->create();
        $packet1 = PaymentPacket::factory()->create(['company_owner_id' => $company->id]);
        $packet2 = PaymentPacket::factory()->create(['company_owner_id' => $company->id]);

        $contract1 = PaymentPacketContract::factory()->create(['payment_packet_id' => $packet1->id]);
        $contract2 = PaymentPacketContract::factory()->create(['payment_packet_id' => $packet2->id]);

        $doc1 = $this->postJson('/api/v1/modules/cmo/payment-packet-contract-documents', [
            'payment_packet_contract_id' => $contract1->id,
            'document_type' => ContractDocumentType::AkadKredit->value,
            'file_url' => '/storage/documents/contracts/akad-1.pdf',
        ])->assertCreated();

        $doc1Id = (int) $doc1->json('data.id');

        // Duplicate document_type on same contract (including padded variant) -> 422
        $this->postJson('/api/v1/modules/cmo/payment-packet-contract-documents', [
            'payment_packet_contract_id' => $contract1->id,
            'document_type' => '  akad_kredit  ',
            'file_url' => '/storage/documents/contracts/akad-dup.pdf',
        ])->assertUnprocessable()->assertJsonValidationErrors(['document_type']);

        // Same document_type on a DIFFERENT contract -> 201 Created
        $this->postJson('/api/v1/modules/cmo/payment-packet-contract-documents', [
            'payment_packet_contract_id' => $contract2->id,
            'document_type' => ContractDocumentType::AkadKredit->value,
            'file_url' => '/storage/documents/contracts/akad-c2.pdf',
        ])->assertCreated();

        // Invalid document_type enum -> 422
        $this->postJson('/api/v1/modules/cmo/payment-packet-contract-documents', [
            'payment_packet_contract_id' => $contract1->id,
            'document_type' => 'passport',
            'file_url' => '/storage/documents/contracts/passport.pdf',
        ])->assertUnprocessable()->assertJsonValidationErrors(['document_type']);

        // Invalid file_url -> 422
        $this->postJson('/api/v1/modules/cmo/payment-packet-contract-documents', [
            'payment_packet_contract_id' => $contract1->id,
            'document_type' => ContractDocumentType::Other->value,
            'file_url' => 'javascript:alert(1)',
        ])->assertUnprocessable()->assertJsonValidationErrors(['file_url']);

        // Reassigning payment_packet_contract_id -> 422
        $this->patchJson("/api/v1/modules/cmo/payment-packet-contract-documents/{$doc1Id}", [
            'payment_packet_contract_id' => $contract2->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['payment_packet_contract_id']);

        // Deleting primary document on UNSIGNED contract clears contract.payment_packet_contract_document_id and soft-deletes
        $this->deleteJson("/api/v1/modules/cmo/payment-packet-contract-documents/{$doc1Id}")
            ->assertOk()
            ->assertJsonPath('message', 'Payment packet contract document deleted successfully.');

        $this->assertSoftDeleted('payment_packet_contract_documents', ['id' => $doc1Id]);
        expect($contract1->fresh()->payment_packet_contract_document_id)->toBeNull();

        // Re-create same document_type on contract1 after soft-delete -> 201 Created
        $recreated = $this->postJson('/api/v1/modules/cmo/payment-packet-contract-documents', [
            'payment_packet_contract_id' => $contract1->id,
            'document_type' => ContractDocumentType::AkadKredit->value,
            'file_url' => '/storage/documents/contracts/akad-1-recreated.pdf',
        ])->assertCreated();

        $recreatedId = (int) $recreated->json('data.id');
        expect((int) $contract1->fresh()->payment_packet_contract_document_id)->toBe($recreatedId);

        // Sign contract1, then attempt to delete its primary document -> blocked 422!
        $this->patchJson("/api/v1/modules/cmo/payment-packet-contracts/{$contract1->id}", [
            'is_signed' => true,
        ])->assertOk();

        $this->deleteJson("/api/v1/modules/cmo/payment-packet-contract-documents/{$recreatedId}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['payment_packet_contract_id']);

        $this->assertNotSoftDeleted('payment_packet_contract_documents', ['id' => $recreatedId]);
    });
});
