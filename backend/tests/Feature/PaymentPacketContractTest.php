<?php

use App\Enums\ContractDocumentType;
use App\Http\Resources\PaymentPacketContractResource;
use App\Models\Company;
use App\Models\KabupatenKota;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketContract;
use App\Models\PaymentPacketContractDocument;
use App\Models\Provinsi;
use App\Modules\CMO\Services\CmoService;
use App\Modules\CMO\Services\PaymentPacketContractDocumentService;
use App\Modules\CMO\Services\PaymentPacketContractService;
use App\Modules\CMO\Services\PaymentPacketService;
use App\Support\IndexQuery;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

describe('PaymentPacketContract CMO module', function () {
    beforeEach(function () {
        Cache::flush();
        actingAsErpUser();
    });

    it('supports CRUD, QueryBuilder filtering/sorting/includes/pagination, active_company scoping, and cache invalidation', function () {
        $companyA = Company::factory()->create(['name' => 'PT. Kontrak Alpha']);
        $companyB = Company::factory()->create(['name' => 'PT. Kontrak Beta']);

        $packetA1 = PaymentPacket::factory()->create(['company_owner_id' => $companyA->id]);
        $packetA2 = PaymentPacket::factory()->create(['company_owner_id' => $companyA->id]);
        $packetB1 = PaymentPacket::factory()->create(['company_owner_id' => $companyB->id]);

        // Warm dependent caches to confirm writes invalidate them
        $this->getJson('/api/v1/modules/cmo')->assertOk();
        $this->getJson('/api/v1/modules/cmo/payment-packets')->assertOk();
        expect(Cache::has(CmoService::CACHE_KEY))->toBeTrue();
        expect(Cache::has(PaymentPacketService::CACHE_KEY_LIST))->toBeTrue();

        // Create unsigned contract
        $createRes = $this->postJson('/api/v1/modules/cmo/payment-packet-contracts', [
            'payment_packet_id' => $packetA1->id,
        ]);

        $createRes->assertCreated()
            ->assertJsonStructure([
                'data' => [
                    'id',
                    'payment_packet_id',
                    'contract_code',
                    'payment_packet_contract_document_id',
                    'is_signed',
                    'signed_at',
                    'payment_packet' => ['id', 'name'],
                    'primary_document',
                    'created_at',
                    'updated_at',
                    'deleted_at',
                ],
            ])
            ->assertJsonMissingPath('data.active_flag')
            ->assertJsonPath('data.payment_packet_id', $packetA1->id)
            ->assertJsonPath('data.payment_packet_contract_document_id', null)
            ->assertJsonPath('data.is_signed', false)
            ->assertJsonPath('data.signed_at', null);

        expect($createRes->json('data.contract_code'))->toMatch('/^KTR-[A-Z]{2}-[A-Z]{2}-\d{6}$/');

        expect(Cache::has(CmoService::CACHE_KEY))->toBeFalse();
        expect(Cache::has(PaymentPacketService::CACHE_KEY_LIST))->toBeFalse();

        $contractA1Id = (int) $createRes->json('data.id');

        // Attach documents to contract A1 (auto-links first document as primary)
        $doc1 = PaymentPacketContractDocument::factory()->create([
            'payment_packet_contract_id' => $contractA1Id,
            'document_type' => ContractDocumentType::AkadKredit,
            'file_url' => '/storage/documents/contracts/a1-akad.pdf',
        ]);
        $doc2 = PaymentPacketContractDocument::factory()->create([
            'payment_packet_contract_id' => $contractA1Id,
            'document_type' => ContractDocumentType::Ktp,
            'file_url' => '/storage/documents/contracts/a1-ktp.pdf',
        ]);

        // Partial PATCH to set primary document and sign contract (auto-stamps signed_at)
        $patchRes = $this->patchJson("/api/v1/modules/cmo/payment-packet-contracts/{$contractA1Id}", [
            'payment_packet_contract_document_id' => $doc1->id,
            'is_signed' => true,
        ])->assertOk()
            ->assertJsonPath('data.payment_packet_id', $packetA1->id)
            ->assertJsonPath('data.payment_packet_contract_document_id', $doc1->id)
            ->assertJsonPath('data.is_signed', true)
            ->assertJsonPath('data.primary_document.id', $doc1->id);

        expect($patchRes->json('data.signed_at'))->not->toBeNull();

        // PUT update to switch primary document to $doc2 and set explicit signed_at
        $signedAt = '2026-11-30T10:00:00+00:00';
        $this->putJson("/api/v1/modules/cmo/payment-packet-contracts/{$contractA1Id}", [
            'payment_packet_id' => $packetA1->id,
            'payment_packet_contract_document_id' => $doc2->id,
            'is_signed' => true,
            'signed_at' => $signedAt,
        ])->assertOk()
            ->assertJsonPath('data.payment_packet_contract_document_id', $doc2->id)
            ->assertJsonPath('data.is_signed', true);

        // Additional contracts for filtering/sorting
        $contractA2 = PaymentPacketContract::factory()->create([
            'payment_packet_id' => $packetA2->id,
            'is_signed' => false,
        ]);
        $contractB1 = PaymentPacketContract::factory()->create([
            'payment_packet_id' => $packetB1->id,
            'is_signed' => false,
        ]);

        // Unfiltered list populates cache and uses defaultSort('id')
        expect(Cache::has(PaymentPacketContractService::CACHE_KEY_LIST))->toBeFalse();

        $this->getJson('/api/v1/modules/cmo/payment-packet-contracts')
            ->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('meta.cache_key', PaymentPacketContractService::CACHE_KEY_LIST)
            ->assertJsonPath('data.0.id', $contractA1Id)
            ->assertJsonPath('data.1.id', $contractA2->id)
            ->assertJsonPath('data.2.id', $contractB1->id);

        expect(Cache::has(PaymentPacketContractService::CACHE_KEY_LIST))->toBeTrue();

        // ?active_company=1 scoping
        $this->getJson('/api/v1/modules/cmo/payment-packet-contracts?active_company=1', [
            'X-Active-Company-Id' => (string) $companyA->id,
        ])->assertOk()->assertJsonCount(2, 'data');

        $this->getJson('/api/v1/modules/cmo/payment-packet-contracts?active_company=1', [
            'X-Active-Company-Id' => (string) $companyB->id,
        ])->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $contractB1->id);

        // Filters: payment_packet_id, payment_packet_contract_document_id, is_signed
        $this->getJson("/api/v1/modules/cmo/payment-packet-contracts?filter[payment_packet_id]={$packetA2->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $contractA2->id);

        $this->getJson("/api/v1/modules/cmo/payment-packet-contracts?payment_packet_contract_document_id={$doc2->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $contractA1Id);

        $this->getJson('/api/v1/modules/cmo/payment-packet-contracts?filter[is_signed]=true')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $contractA1Id);

        $this->getJson('/api/v1/modules/cmo/payment-packet-contracts?filter[is_signed]=false')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        // Sorts, pagination + per_page cap, and includes
        $this->getJson('/api/v1/modules/cmo/payment-packet-contracts?sort=-is_signed,-id&per_page=2&page=1')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.total', 3)
            ->assertJsonPath('data.0.id', $contractA1Id);

        $this->getJson('/api/v1/modules/cmo/payment-packet-contracts?page=1&per_page=99999')
            ->assertOk()
            ->assertJsonPath('meta.per_page', IndexQuery::MAX_PER_PAGE);

        $this->getJson('/api/v1/modules/cmo/payment-packet-contracts?include=paymentPacket,primaryDocument,documents')
            ->assertOk()
            ->assertJsonStructure([
                'data' => [[
                    'id',
                    'payment_packet',
                    'primary_document',
                    'documents',
                ]],
            ]);

        // Show single contract includes documents
        $this->getJson("/api/v1/modules/cmo/payment-packet-contracts/{$contractA1Id}")
            ->assertOk()
            ->assertJsonPath('data.id', $contractA1Id)
            ->assertJsonCount(2, 'data.documents');

        // Resource shape sanity
        $model = PaymentPacketContract::query()->with(['paymentPacket', 'primaryDocument', 'documents'])->findOrFail($contractA1Id);
        $resolved = (new PaymentPacketContractResource($model))->resolve(Request::create('/'));
        expect($resolved)->toHaveKeys([
            'id',
            'payment_packet_id',
            'contract_code',
            'payment_packet_contract_document_id',
            'is_signed',
            'signed_at',
            'payment_packet',
            'primary_document',
            'documents',
        ])->not->toHaveKey('active_flag');
    });

    it('formats contract_code using province and kabupaten 2-letter codes and enforces contract_code uniqueness', function () {
        $company = Company::factory()->create();
        $yogyaProv = Provinsi::factory()->create([
            'code' => '34',
            'name' => 'Daerah Istimewa Yogyakarta',
        ]);
        $slemanKab = KabupatenKota::factory()->create([
            'provinsi_id' => $yogyaProv->id,
            'code' => '34.04',
            'name' => 'Kabupaten Sleman',
        ]);
        $kotaYogyaKab = KabupatenKota::factory()->create([
            'provinsi_id' => $yogyaProv->id,
            'code' => '34.71',
            'name' => 'Kota Yogyakarta',
        ]);
        $kulonProgoKab = KabupatenKota::factory()->create([
            'provinsi_id' => $yogyaProv->id,
            'code' => '34.01',
            'name' => 'Kabupaten Kulon Progo',
        ]);

        $packetSleman = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'provinsi_id' => $yogyaProv->id,
            'kabupaten_kota_id' => $slemanKab->id,
        ]);
        $packetKotaYogya = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'provinsi_id' => $yogyaProv->id,
            'kabupaten_kota_id' => $kotaYogyaKab->id,
        ]);
        $packetKulonProgo = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'provinsi_id' => $yogyaProv->id,
            'kabupaten_kota_id' => $kulonProgoKab->id,
        ]);

        $resSleman = $this->postJson('/api/v1/modules/cmo/payment-packet-contracts', [
            'payment_packet_id' => $packetSleman->id,
        ])->assertCreated();
        expect($resSleman->json('data.contract_code'))->toMatch('/^KTR-YK-SL-\d{6}$/');

        $resKotaYogya = $this->postJson('/api/v1/modules/cmo/payment-packet-contracts', [
            'payment_packet_id' => $packetKotaYogya->id,
        ])->assertCreated();
        expect($resKotaYogya->json('data.contract_code'))->toMatch('/^KTR-YK-YK-\d{6}$/');

        $resKulonProgo = $this->postJson('/api/v1/modules/cmo/payment-packet-contracts', [
            'payment_packet_id' => $packetKulonProgo->id,
        ])->assertCreated();
        expect($resKulonProgo->json('data.contract_code'))->toMatch('/^KTR-YK-KP-\d{6}$/');

        $slemanCode = $resSleman->json('data.contract_code');
        $this->getJson('/api/v1/modules/cmo/payment-packet-contracts?filter[contract_code]='.urlencode($slemanCode))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.contract_code', $slemanCode);

        // Duplicate contract_code (case/whitespace variant) -> 422
        $packetExtra = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'provinsi_id' => $yogyaProv->id,
            'kabupaten_kota_id' => $slemanKab->id,
        ]);
        $this->postJson('/api/v1/modules/cmo/payment-packet-contracts', [
            'payment_packet_id' => $packetExtra->id,
            'contract_code' => '  '.strtolower($slemanCode).'  ',
        ])->assertUnprocessable()->assertJsonValidationErrors(['contract_code']);

        // Soft-delete allows re-using the same contract_code
        $this->deleteJson('/api/v1/modules/cmo/payment-packet-contracts/'.$resSleman->json('data.id'))->assertOk();
        $this->postJson('/api/v1/modules/cmo/payment-packet-contracts', [
            'payment_packet_id' => $packetExtra->id,
            'contract_code' => '  '.strtolower($slemanCode).'  ',
        ])->assertCreated()->assertJsonPath('data.contract_code', $slemanCode);
    });

    it('enforces validation rules, cross-contract document checks, and soft-delete cascading + re-create', function () {
        $company = Company::factory()->create();
        $packet1 = PaymentPacket::factory()->create(['company_owner_id' => $company->id]);
        $packet2 = PaymentPacket::factory()->create(['company_owner_id' => $company->id]);
        $packet3 = PaymentPacket::factory()->create(['company_owner_id' => $company->id]);

        $contract1 = PaymentPacketContract::factory()->create(['payment_packet_id' => $packet1->id]);
        $contract2 = PaymentPacketContract::factory()->create(['payment_packet_id' => $packet2->id]);

        $docOnContract2 = PaymentPacketContractDocument::factory()->create([
            'payment_packet_contract_id' => $contract2->id,
            'document_type' => ContractDocumentType::AkadKredit,
        ]);

        // Duplicate active contract for same payment_packet_id -> 422
        $this->postJson('/api/v1/modules/cmo/payment-packet-contracts', [
            'payment_packet_id' => $packet1->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['payment_packet_id']);

        // Signing on creation without documents -> 422
        $this->postJson('/api/v1/modules/cmo/payment-packet-contracts', [
            'payment_packet_id' => $packet3->id,
            'is_signed' => true,
        ])->assertUnprocessable()->assertJsonValidationErrors(['is_signed']);

        // Supplying primary document on creation -> 422
        $this->postJson('/api/v1/modules/cmo/payment-packet-contracts', [
            'payment_packet_id' => $packet3->id,
            'payment_packet_contract_document_id' => $docOnContract2->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['payment_packet_contract_document_id']);

        // Signing existing contract with zero documents -> 422
        $this->patchJson("/api/v1/modules/cmo/payment-packet-contracts/{$contract1->id}", [
            'is_signed' => true,
        ])->assertUnprocessable()->assertJsonValidationErrors(['is_signed']);

        // Assigning primary document belonging to another contract -> 422
        $this->patchJson("/api/v1/modules/cmo/payment-packet-contracts/{$contract1->id}", [
            'payment_packet_contract_document_id' => $docOnContract2->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['payment_packet_contract_document_id']);

        // Signing with explicit signed_at = null -> 422
        $this->patchJson("/api/v1/modules/cmo/payment-packet-contracts/{$contract2->id}", [
            'payment_packet_contract_document_id' => $docOnContract2->id,
            'is_signed' => true,
            'signed_at' => null,
        ])->assertUnprocessable()->assertJsonValidationErrors(['signed_at']);

        // Reassigning payment_packet_id while active documents exist -> 422
        $this->patchJson("/api/v1/modules/cmo/payment-packet-contracts/{$contract2->id}", [
            'payment_packet_id' => $packet3->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['payment_packet_id']);

        // Reassigning payment_packet_id when NO active documents exist -> 200 OK
        $this->patchJson("/api/v1/modules/cmo/payment-packet-contracts/{$contract1->id}", [
            'payment_packet_id' => $packet3->id,
        ])->assertOk()->assertJsonPath('data.payment_packet_id', $packet3->id);

        // Warm document list cache before contract destroy
        $this->getJson('/api/v1/modules/cmo/payment-packet-contract-documents')->assertOk();
        expect(Cache::has(PaymentPacketContractDocumentService::CACHE_KEY_LIST))->toBeTrue();

        // Soft-delete contract2 cascades to its documents
        $this->deleteJson("/api/v1/modules/cmo/payment-packet-contracts/{$contract2->id}")
            ->assertOk()
            ->assertJsonPath('message', 'Payment packet contract deleted successfully.');

        $this->assertSoftDeleted('payment_packet_contracts', ['id' => $contract2->id]);
        $this->assertSoftDeleted('payment_packet_contract_documents', ['id' => $docOnContract2->id]);
        expect(Cache::has(PaymentPacketContractDocumentService::CACHE_KEY_LIST))->toBeFalse();

        // Re-create contract for packet2 after soft-delete succeeds
        $this->postJson('/api/v1/modules/cmo/payment-packet-contracts', [
            'payment_packet_id' => $packet2->id,
        ])->assertCreated()->assertJsonPath('data.payment_packet_id', $packet2->id);
    });
});
