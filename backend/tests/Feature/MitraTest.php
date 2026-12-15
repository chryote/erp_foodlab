<?php

use App\Enums\ContractDocumentType;
use App\Enums\PaymentInvoiceStatus;
use App\Enums\PaymentType;
use App\Http\Resources\MitraResource;
use App\Models\Company;
use App\Models\DefaultPackage;
use App\Models\KabupatenKota;
use App\Models\Kecamatan;
use App\Models\Kelurahan;
use App\Models\Mitra;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketContract;
use App\Models\PaymentPacketContractDocument;
use App\Models\PaymentPacketInvoice;
use App\Modules\CMO\Services\CmoService;
use App\Modules\CMO\Services\MitraService;
use App\Support\IndexQuery;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;

describe('Mitra CMO module', function () {
    beforeEach(function () {
        Cache::flush();
        actingAsErpUser();
    });

    it('auto-syncs Mitra only for Pelunasan or Langsung Lunas packets with paid invoice and signed contract', function () {
        Storage::fake('public');

        $company = Company::factory()->create(['name' => 'PT. Mitra Sync']);
        $package = DefaultPackage::factory()->create([
            'company_owner_id' => $company->id,
            'brand_name' => 'Kopi Mitra',
        ]);

        // 1. DP packet with paid invoice and signed contract must NOT create Mitra
        $dpPacket = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'default_package_id' => $package->id,
            'payment_type' => PaymentType::Dp->value,
            'nik' => '3273010101900101',
            'name' => 'DP Only',
        ]);
        PaymentPacketInvoice::factory()->create([
            'company_owner_id' => $company->id,
            'payment_packet_id' => $dpPacket->id,
            'default_package_id' => $package->id,
            'payment_status' => PaymentInvoiceStatus::Paid->value,
            'paid_at' => now(),
        ]);
        $dpContract = PaymentPacketContract::factory()->create([
            'payment_packet_id' => $dpPacket->id,
        ]);
        $dpDoc = PaymentPacketContractDocument::factory()->create([
            'payment_packet_contract_id' => $dpContract->id,
            'document_type' => ContractDocumentType::SuratPerjanjian->value,
        ]);
        $this->patchJson("/api/v1/modules/cmo/payment-packet-contracts/{$dpContract->id}", [
            'payment_packet_contract_document_id' => $dpDoc->id,
            'is_signed' => true,
        ])->assertOk();

        expect(Mitra::query()->where('payment_packet_id', $dpPacket->id)->exists())->toBeFalse();

        // 2. Pelunasan packet with unpaid invoice -> contract signed -> NOT Mitra until invoice becomes paid
        $pelunasanPacket = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'default_package_id' => $package->id,
            'payment_type' => PaymentType::Pelunasan->value,
            'nik' => '3273010101900102',
            'name' => 'Siti Pelunasan',
        ]);
        $pendingInvoice = PaymentPacketInvoice::factory()->create([
            'company_owner_id' => $company->id,
            'payment_packet_id' => $pelunasanPacket->id,
            'default_package_id' => $package->id,
            'payment_status' => PaymentInvoiceStatus::Pending->value,
            'paid_at' => null,
        ]);
        $pelunasanContract = PaymentPacketContract::factory()->create([
            'payment_packet_id' => $pelunasanPacket->id,
        ]);
        $pelunasanDoc = PaymentPacketContractDocument::factory()->create([
            'payment_packet_contract_id' => $pelunasanContract->id,
            'document_type' => ContractDocumentType::SuratPerjanjian->value,
        ]);
        $this->patchJson("/api/v1/modules/cmo/payment-packet-contracts/{$pelunasanContract->id}", [
            'payment_packet_contract_document_id' => $pelunasanDoc->id,
            'is_signed' => true,
        ])->assertOk();

        expect(Mitra::query()->where('payment_packet_id', $pelunasanPacket->id)->exists())->toBeFalse();

        // Mark invoice paid -> auto-creates Mitra
        $this->patchJson("/api/v1/modules/cmo/payment-packet-invoices/{$pendingInvoice->id}", [
            'payment_status' => PaymentInvoiceStatus::Paid->value,
        ])->assertOk();

        $pelunasanMitra = Mitra::query()->where('payment_packet_id', $pelunasanPacket->id)->first();
        expect($pelunasanMitra)->not->toBeNull();
        expect($pelunasanMitra->name)->toBe('Siti Pelunasan');
        expect($pelunasanMitra->nik)->toBe('3273010101900102');
        expect($pelunasanMitra->payment_type->value)->toBe(PaymentType::Pelunasan->value);
        expect($pelunasanMitra->payment_packet_invoice_id)->toBe($pendingInvoice->id);
        expect($pelunasanMitra->payment_packet_contract_id)->toBe($pelunasanContract->id);
        expect($pelunasanMitra->mitra_code)->toStartWith('MTR-');

        // 3. Reorder packet (is_reorder = true) with Langsung Lunas & paid invoice must skip contract creation and NOT create Mitra
        $reorderPacket = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'default_package_id' => $package->id,
            'payment_type' => PaymentType::LangsungLunas->value,
            'is_reorder' => true,
            'nik' => '3273010101900199',
            'name' => 'Agus Reorder',
        ]);
        $reorderInvoiceRes = $this->postJson('/api/v1/modules/cmo/payment-packet-invoices', [
            'company_owner_id' => $company->id,
            'payment_packet_id' => $reorderPacket->id,
            'default_package_id' => $package->id,
            'order_id' => 'INV-MITRA-REORDER-001',
            'payment_status' => PaymentInvoiceStatus::Paid->value,
        ])->assertCreated();
        expect($reorderInvoiceRes->json('data.contract'))->toBeNull();
        expect(PaymentPacketContract::query()->where('payment_packet_id', $reorderPacket->id)->exists())->toBeFalse();
        expect(Mitra::query()->where('payment_packet_id', $reorderPacket->id)->exists())->toBeFalse();

        // Manual contract or Mitra creation for is_reorder = true packet must be rejected with 422
        $this->postJson('/api/v1/modules/cmo/payment-packet-contracts', [
            'payment_packet_id' => $reorderPacket->id,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['payment_packet_id']);

        $this->postJson('/api/v1/modules/cmo/mitras', [
            'payment_packet_id' => $reorderPacket->id,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['payment_packet_id']);

        // 4. Non-reorder Langsung Lunas packet with paid invoice + public e-signature -> auto-creates Mitra
        $llPacket = PaymentPacket::factory()->create([
            'company_owner_id' => $company->id,
            'default_package_id' => $package->id,
            'payment_type' => PaymentType::LangsungLunas->value,
            'is_reorder' => false,
            'nik' => '3273010101900103',
            'name' => 'Agus Langsung Lunas',
        ]);
        $llInvoiceRes = $this->postJson('/api/v1/modules/cmo/payment-packet-invoices', [
            'company_owner_id' => $company->id,
            'payment_packet_id' => $llPacket->id,
            'default_package_id' => $package->id,
            'order_id' => 'INV-MITRA-LL-001',
            'payment_status' => PaymentInvoiceStatus::Paid->value,
        ])->assertCreated();

        $llContractId = $llInvoiceRes->json('data.contract.id');
        expect($llContractId)->not->toBeNull();
        expect(Mitra::query()->where('payment_packet_id', $llPacket->id)->exists())->toBeFalse();

        $llContract = PaymentPacketContract::query()->findOrFail($llContractId);
        $tinyPngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FAAhKDveksOjmAAAAAElFTkSuQmCC';

        $this->postJson("/api/v1/public/contracts/{$llContract->id}/sign", [
            'token' => $llContract->signingToken(),
            'signature_data_url' => 'data:image/png;base64,'.$tinyPngBase64,
        ])->assertOk();

        $llMitra = Mitra::query()->where('payment_packet_id', $llPacket->id)->first();
        expect($llMitra)->not->toBeNull();
        expect($llMitra->is_reorder)->toBeFalse();
        expect($llMitra->payment_type->value)->toBe(PaymentType::LangsungLunas->value);

        // 5. Updating PaymentPacket identity syncs Mitra identity
        $this->patchJson("/api/v1/modules/cmo/payment-packets/{$llPacket->id}", [
            'name' => '  Agus   Updated  ',
            'phone_number' => '081999888777',
        ])->assertOk();

        expect($llMitra->fresh()->name)->toBe('Agus Updated');
        expect($llMitra->fresh()->phone_number)->toBe('081999888777');

        // 6. Toggling is_reorder to true soft-deletes Mitra; toggling back to false restores qualification
        $this->patchJson("/api/v1/modules/cmo/payment-packets/{$llPacket->id}", [
            'is_reorder' => true,
        ])->assertOk();

        expect(Mitra::query()->where('payment_packet_id', $llPacket->id)->exists())->toBeFalse();

        $this->patchJson("/api/v1/modules/cmo/payment-packets/{$llPacket->id}", [
            'is_reorder' => false,
        ])->assertOk();

        expect(Mitra::query()->where('payment_packet_id', $llPacket->id)->exists())->toBeTrue();

        // 7. Changing payment_type back to DP soft-deletes Mitra; restoring to Langsung Lunas creates it again
        $this->patchJson("/api/v1/modules/cmo/payment-packets/{$llPacket->id}", [
            'payment_type' => PaymentType::Dp->value,
        ])->assertOk();

        expect(Mitra::query()->where('payment_packet_id', $llPacket->id)->exists())->toBeFalse();

        $this->patchJson("/api/v1/modules/cmo/payment-packets/{$llPacket->id}", [
            'payment_type' => PaymentType::LangsungLunas->value,
        ])->assertOk();

        expect(Mitra::query()->where('payment_packet_id', $llPacket->id)->exists())->toBeTrue();

        // 8. Soft-deleting PaymentPacket also soft-deletes Mitra
        $this->deleteJson("/api/v1/modules/cmo/payment-packets/{$pelunasanPacket->id}")->assertOk();
        $this->assertSoftDeleted('mitras', ['id' => $pelunasanMitra->id]);
    });

    it('supports CRUD, QueryBuilder filtering/sorting/includes/pagination, active_company scoping, caching, and validation', function () {
        $companyA = Company::factory()->create(['name' => 'PT. Mitra Alpha']);
        $companyB = Company::factory()->create(['name' => 'PT. Mitra Beta']);

        $packageA = DefaultPackage::factory()->create([
            'company_owner_id' => $companyA->id,
            'brand_name' => 'Brand Alpha',
        ]);
        $packageB = DefaultPackage::factory()->create([
            'company_owner_id' => $companyB->id,
            'brand_name' => 'Brand Beta',
        ]);

        $kelurahan1 = Kelurahan::factory()->create();
        $kecamatan1 = $kelurahan1->kecamatan;
        $kabupaten1 = $kecamatan1->kabupatenKota;
        $provinsi1 = $kabupaten1->provinsi;

        $kelurahan2 = Kelurahan::factory()->create();
        $kecamatan2 = $kelurahan2->kecamatan;
        $kabupaten2 = $kecamatan2->kabupatenKota;
        $provinsi2 = $kabupaten2->provinsi;

        // Qualified packet for manual POST
        $qualifiedPacket = PaymentPacket::factory()->create([
            'company_owner_id' => $companyA->id,
            'default_package_id' => $packageA->id,
            'payment_type' => PaymentType::Pelunasan->value,
            'nik' => '3273010101910001',
            'name' => 'Rina Kartika',
            'jenis_kelamin' => 'Perempuan',
            'email' => 'rina@example.com',
            'phone_number' => '081211112222',
            'provinsi_id' => $provinsi1->id,
            'kabupaten_kota_id' => $kabupaten1->id,
            'kecamatan_id' => $kecamatan1->id,
            'kelurahan_id' => $kelurahan1->id,
        ]);
        PaymentPacketInvoice::factory()->create([
            'company_owner_id' => $companyA->id,
            'payment_packet_id' => $qualifiedPacket->id,
            'default_package_id' => $packageA->id,
            'payment_status' => PaymentInvoiceStatus::Paid->value,
            'paid_at' => now(),
        ]);
        PaymentPacketContract::factory()->create([
            'payment_packet_id' => $qualifiedPacket->id,
            'is_signed' => true,
            'signed_at' => now(),
        ]);

        // Unqualified DP packet for 422 check
        $dpPacket = PaymentPacket::factory()->create([
            'company_owner_id' => $companyA->id,
            'default_package_id' => $packageA->id,
            'payment_type' => PaymentType::Dp->value,
        ]);
        PaymentPacketInvoice::factory()->create([
            'company_owner_id' => $companyA->id,
            'payment_packet_id' => $dpPacket->id,
            'default_package_id' => $packageA->id,
            'payment_status' => PaymentInvoiceStatus::Paid->value,
        ]);
        PaymentPacketContract::factory()->create([
            'payment_packet_id' => $dpPacket->id,
            'is_signed' => true,
            'signed_at' => now(),
        ]);

        $this->postJson('/api/v1/modules/cmo/mitras', [
            'payment_packet_id' => $dpPacket->id,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['payment_packet_id']);

        // Warm overview cache
        $this->getJson('/api/v1/modules/cmo')->assertOk();
        expect(Cache::has(CmoService::CACHE_KEY))->toBeTrue();

        $createRes = $this->postJson('/api/v1/modules/cmo/mitras', [
            'payment_packet_id' => $qualifiedPacket->id,
            'mitra_code' => '  mtr-alpha-001 ',
            'name' => '  Rina   Kartika  ',
            'wa_number' => '   ',
        ], [
            'Idempotency-Key' => 'idem-mitra-001',
        ]);

        $createRes->assertCreated()
            ->assertJsonStructure([
                'data' => [
                    'id',
                    'company_owner_id',
                    'payment_packet_id',
                    'default_package_id',
                    'payment_packet_invoice_id',
                    'payment_packet_contract_id',
                    'mitra_code',
                    'payment_type',
                    'is_reorder',
                    'nik',
                    'name',
                    'jenis_kelamin',
                    'email',
                    'phone_number',
                    'wa_number',
                    'send_address',
                    'provinsi_id',
                    'kabupaten_kota_id',
                    'kecamatan_id',
                    'kelurahan_id',
                    'latitude_longitude',
                    'paid_at',
                    'contract_signed_at',
                    'company_owner' => ['id', 'name'],
                    'payment_packet' => ['id', 'name'],
                    'default_package' => ['id', 'brand_name'],
                    'payment_packet_invoice' => ['id', 'order_id'],
                    'payment_packet_contract' => ['id', 'contract_code'],
                    'provinsi' => ['id', 'name'],
                    'kabupaten_kota' => ['id', 'name'],
                    'kecamatan' => ['id', 'name'],
                    'kelurahan' => ['id', 'name'],
                    'created_at',
                    'updated_at',
                    'deleted_at',
                ],
            ])
            ->assertJsonMissingPath('data.active_flag')
            ->assertJsonPath('data.mitra_code', 'MTR-ALPHA-001')
            ->assertJsonPath('data.name', 'Rina Kartika')
            ->assertJsonPath('data.wa_number', null);

        expect(Cache::has(CmoService::CACHE_KEY))->toBeFalse();
        $mitraId = $createRes->json('data.id');

        // Idempotency replay
        $this->postJson('/api/v1/modules/cmo/mitras', [
            'payment_packet_id' => $qualifiedPacket->id,
            'mitra_code' => '  mtr-alpha-001 ',
            'name' => '  Rina   Kartika  ',
            'wa_number' => '   ',
        ], [
            'Idempotency-Key' => 'idem-mitra-001',
        ])->assertCreated()->assertJsonPath('data.id', $mitraId);

        // Duplicate active payment_packet_id rejected
        $this->postJson('/api/v1/modules/cmo/mitras', [
            'payment_packet_id' => $qualifiedPacket->id,
            'mitra_code' => 'MTR-ALPHA-002',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['payment_packet_id']);

        // Additional factory records across companies
        $mitraA2 = Mitra::factory()->create([
            'company_owner_id' => $companyA->id,
            'name' => 'Zaki Alpha',
            'nik' => '3273010101910002',
        ]);
        $mitraB = Mitra::factory()->create([
            'company_owner_id' => $companyB->id,
            'name' => 'Budi Beta',
            'nik' => '3273010101910003',
        ]);

        // Case-insensitive duplicate mitra_code rejected
        $this->patchJson("/api/v1/modules/cmo/mitras/{$mitraA2->id}", [
            'mitra_code' => ' mtr-alpha-001 ',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['mitra_code']);

        // Cross-hierarchy wilayah validation rejected
        $this->patchJson("/api/v1/modules/cmo/mitras/{$mitraId}", [
            'provinsi_id' => $provinsi1->id,
            'kabupaten_kota_id' => $kabupaten2->id,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['kabupaten_kota_id']);

        // Active company filtering + cache
        $this->getJson('/api/v1/modules/cmo/mitras')
            ->assertOk()
            ->assertJsonCount(3, 'data');

        $this->getJson('/api/v1/modules/cmo/mitras?active_company=1', [
            'X-Active-Company-Id' => (string) $companyA->id,
        ])->assertOk()->assertJsonCount(2, 'data');

        $this->getJson('/api/v1/modules/cmo/mitras?active_company=1', [
            'X-Active-Company-Id' => (string) $companyB->id,
        ])->assertOk()->assertJsonCount(1, 'data');

        // Search & filters & pagination cap
        $this->getJson('/api/v1/modules/cmo/mitras?filter[search]=Rina')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $mitraId);

        $this->getJson('/api/v1/modules/cmo/mitras?include=defaultPackage.packet,defaultPackage.ingredients.item,provinsi,kabupatenKota,kecamatan,kelurahan')
            ->assertOk();

        $this->getJson('/api/v1/modules/cmo/mitras?page=1&per_page=99999')
            ->assertOk()
            ->assertJsonPath('meta.per_page', IndexQuery::MAX_PER_PAGE);

        // Partial PATCH
        $this->patchJson("/api/v1/modules/cmo/mitras/{$mitraId}", [
            'name' => '  Rina   Updated  ',
            'email' => '  RINA.NEW@EXAMPLE.COM ',
        ])->assertOk()
            ->assertJsonPath('data.name', 'Rina Updated')
            ->assertJsonPath('data.email', 'rina.new@example.com');

        // Soft delete & re-create for same qualified packet
        $this->deleteJson("/api/v1/modules/cmo/mitras/{$mitraId}")->assertOk();
        $this->assertSoftDeleted('mitras', ['id' => $mitraId]);

        $recreatedRes = $this->postJson('/api/v1/modules/cmo/mitras', [
            'payment_packet_id' => $qualifiedPacket->id,
            'mitra_code' => 'MTR-ALPHA-001',
        ])->assertCreated()
            ->assertJsonPath('data.mitra_code', 'MTR-ALPHA-001');

        expect($recreatedRes->json('data.id'))->not->toBe($mitraId);

        // Resource omits unloaded relations
        $freshMitra = Mitra::query()->findOrFail($mitraB->id);
        $resourceArr = (new MitraResource($freshMitra))->resolve(Request::create('/'));
        expect($resourceArr)->not->toHaveKey('company_owner');
        expect($resourceArr)->not->toHaveKey('payment_packet');
    });
});
