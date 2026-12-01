<?php

use App\Http\Resources\PaymentPacketItemResource;
use App\Models\Company;
use App\Models\Item;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketItem;
use App\Modules\CMO\Services\CmoService;
use App\Modules\CMO\Services\PaymentPacketItemService;
use App\Modules\CMO\Services\PaymentPacketService;
use App\Support\CompanyOwnerScope;
use App\Support\IndexQuery;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

describe('PaymentPacketItem CMO module', function () {
    beforeEach(function () {
        Cache::flush();
        actingAsErpUser();
    });

    it('supports CRUD, total recalculation, QueryBuilder filtering/sorting/includes/pagination, active_company scoping, and caching', function () {
        $companyA = Company::factory()->create(['name' => 'PT. PPI Alpha']);
        $companyB = Company::factory()->create(['name' => 'PT. PPI Beta']);

        $packetA1 = PaymentPacket::factory()->create(['company_owner_id' => $companyA->id]);
        $packetA2 = PaymentPacket::factory()->create(['company_owner_id' => $companyA->id]);
        $packetB1 = PaymentPacket::factory()->create(['company_owner_id' => $companyB->id]);

        $itemA1 = Item::factory()->create([
            'company_owner_id' => $companyA->id,
            'company_id' => $companyA->id,
            'name' => 'Tepung Terigu Alpha',
        ]);
        $itemA2 = Item::factory()->create([
            'company_owner_id' => $companyA->id,
            'company_id' => $companyA->id,
            'name' => 'Gula Pasir Alpha',
        ]);
        $itemB1 = Item::factory()->create([
            'company_owner_id' => $companyB->id,
            'company_id' => $companyB->id,
            'name' => 'Kemasan Beta',
        ]);

        // Warm dependent caches to confirm writes invalidate them
        $this->getJson('/api/v1/modules/cmo')->assertOk();
        $this->getJson('/api/v1/modules/cmo/payment-packets')->assertOk();
        expect(Cache::has(CmoService::CACHE_KEY))->toBeTrue();
        expect(Cache::has(PaymentPacketService::CACHE_KEY_LIST))->toBeTrue();

        // Create via POST (server derives total = quantity * price)
        $createRes = $this->postJson('/api/v1/modules/cmo/payment-packet-items', [
            'payment_packet_id' => $packetA1->id,
            'item_id' => $itemA1->id,
            'quantity' => 3,
            'price' => 15000.50,
            'total' => 999.00, // client-supplied total must be overridden by server calculation
        ]);

        $createRes->assertCreated()
            ->assertJsonStructure([
                'data' => [
                    'id',
                    'payment_packet_id',
                    'item_id',
                    'quantity',
                    'price',
                    'total',
                    'payment_packet' => ['id', 'name'],
                    'item' => ['id', 'name'],
                    'created_at',
                    'updated_at',
                    'deleted_at',
                ],
            ])
            ->assertJsonMissingPath('data.active_flag')
            ->assertJsonPath('data.payment_packet_id', $packetA1->id)
            ->assertJsonPath('data.item_id', $itemA1->id)
            ->assertJsonPath('data.quantity', 3);

        expect((float) $createRes->json('data.price'))->toBe(15000.5);
        expect((float) $createRes->json('data.total'))->toBe(45001.5);
        expect(Cache::has(CmoService::CACHE_KEY))->toBeFalse();
        expect(Cache::has(PaymentPacketService::CACHE_KEY_LIST))->toBeFalse();

        $lineA1Id = $createRes->json('data.id');

        // Default quantity=1 and price=0.00 when omitted on POST
        $defaultRes = $this->postJson('/api/v1/modules/cmo/payment-packet-items', [
            'payment_packet_id' => $packetA2->id,
            'item_id' => $itemA2->id,
        ])->assertCreated()
            ->assertJsonPath('data.quantity', 1);
        expect((float) $defaultRes->json('data.price'))->toBe(0.0);
        expect((float) $defaultRes->json('data.total'))->toBe(0.0);
        $lineA2Id = $defaultRes->json('data.id');

        $lineB1 = PaymentPacketItem::factory()->create([
            'payment_packet_id' => $packetB1->id,
            'item_id' => $itemB1->id,
            'quantity' => 5,
            'price' => 20000.00,
            'total' => 100000.00,
        ]);

        // Unfiltered list uses defaultSort('id') and populates cache
        expect(Cache::has(PaymentPacketItemService::CACHE_KEY_LIST))->toBeFalse();

        $this->getJson('/api/v1/modules/cmo/payment-packet-items')
            ->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('meta.cache_key', PaymentPacketItemService::CACHE_KEY_LIST)
            ->assertJsonPath('data.0.id', $lineA1Id)
            ->assertJsonPath('data.1.id', $lineA2Id)
            ->assertJsonPath('data.2.id', $lineB1->id);

        expect(Cache::has(PaymentPacketItemService::CACHE_KEY_LIST))->toBeTrue();

        // ?active_company=1 filters through paymentPacket.company_owner_id
        $this->getJson('/api/v1/modules/cmo/payment-packet-items?active_company=1', [
            'X-Active-Company-Id' => (string) $companyA->id,
        ])->assertOk()->assertJsonCount(2, 'data');

        $this->getJson('/api/v1/modules/cmo/payment-packet-items?active_company=1', [
            'X-Active-Company-Id' => (string) $companyB->id,
        ])->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $lineB1->id);

        // Filters: payment_packet_id, item_id, min_total, max_total (both filter[] and legacy flat params)
        $this->getJson("/api/v1/modules/cmo/payment-packet-items?filter[payment_packet_id]={$packetA1->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $lineA1Id);

        $this->getJson("/api/v1/modules/cmo/payment-packet-items?item_id={$itemB1->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $lineB1->id);

        $this->getJson('/api/v1/modules/cmo/payment-packet-items?filter[min_total]=45000&filter[max_total]=50000')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $lineA1Id);

        // Sorts, pagination + per_page cap & includes
        $this->getJson('/api/v1/modules/cmo/payment-packet-items?sort=-total&per_page=2&page=1')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.total', 3)
            ->assertJsonPath('meta.per_page', 2)
            ->assertJsonPath('data.0.id', $lineB1->id)
            ->assertJsonPath('data.1.id', $lineA1Id);

        $this->getJson('/api/v1/modules/cmo/payment-packet-items?sort=price&page=1&per_page=99999')
            ->assertOk()
            ->assertJsonPath('meta.per_page', IndexQuery::MAX_PER_PAGE)
            ->assertJsonPath('data.0.id', $lineA2Id);

        $this->getJson('/api/v1/modules/cmo/payment-packet-items?include=paymentPacket,item')
            ->assertOk()
            ->assertJsonStructure(['data' => [['id', 'payment_packet_id', 'item_id', 'quantity', 'price', 'total', 'payment_packet', 'item']]]);

        // Show single line item
        $this->getJson("/api/v1/modules/cmo/payment-packet-items/{$lineA1Id}")
            ->assertOk()
            ->assertJsonPath('data.id', $lineA1Id)
            ->assertJsonPath('data.item.id', $itemA1->id)
            ->assertJsonPath('data.payment_packet.id', $packetA1->id);

        // PUT update changes item_id, quantity, price and recalculates total
        $this->putJson("/api/v1/modules/cmo/payment-packet-items/{$lineA1Id}", [
            'payment_packet_id' => $packetA1->id,
            'item_id' => $itemA2->id,
            'quantity' => 4,
            'price' => 12500.25,
        ])->assertOk()
            ->assertJsonPath('data.item_id', $itemA2->id)
            ->assertJsonPath('data.quantity', 4);

        expect((float) $this->getJson("/api/v1/modules/cmo/payment-packet-items/{$lineA1Id}")->json('data.total'))
            ->toBe(50001.0);
        expect(Cache::has(PaymentPacketItemService::CACHE_KEY_LIST))->toBeFalse();

        // Partial PATCH updating only quantity preserves price and recalculates total
        $this->patchJson("/api/v1/modules/cmo/payment-packet-items/{$lineA1Id}", [
            'quantity' => 2,
        ])->assertOk()
            ->assertJsonPath('data.quantity', 2)
            ->assertJsonPath('data.item_id', $itemA2->id);
        expect((float) $this->getJson("/api/v1/modules/cmo/payment-packet-items/{$lineA1Id}")->json('data.total'))
            ->toBe(25000.5);

        // Partial PATCH updating only price preserves quantity and recalculates total
        $this->patchJson("/api/v1/modules/cmo/payment-packet-items/{$lineA1Id}", [
            'price' => 30000.00,
        ])->assertOk()
            ->assertJsonPath('data.quantity', 2);
        expect((float) $this->getJson("/api/v1/modules/cmo/payment-packet-items/{$lineA1Id}")->json('data.total'))
            ->toBe(60000.0);

        // Referenced Item cannot be deleted while active PaymentPacketItem exists
        $this->deleteJson("/api/v1/modules/cpo/items/{$itemA2->id}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['item']);

        // Soft delete clears caches and hides record
        $this->getJson('/api/v1/modules/cmo')->assertOk();
        $this->getJson('/api/v1/modules/cmo/payment-packet-items')->assertOk();
        $this->getJson('/api/v1/modules/cmo/payment-packet-items', ['X-Active-Company-Id' => (string) $companyA->id])->assertOk();
        expect(Cache::has(PaymentPacketItemService::CACHE_KEY_LIST))->toBeTrue();
        expect(Cache::has(CompanyOwnerScope::listCacheKey(PaymentPacketItemService::CACHE_KEY_LIST, $companyA->id)))->toBeTrue();

        $this->deleteJson("/api/v1/modules/cmo/payment-packet-items/{$lineA1Id}")
            ->assertOk()
            ->assertJsonStructure(['message']);

        expect(Cache::has(PaymentPacketItemService::CACHE_KEY_LIST))->toBeFalse();
        expect(Cache::has(CompanyOwnerScope::listCacheKey(PaymentPacketItemService::CACHE_KEY_LIST, $companyA->id)))->toBeFalse();
        expect(Cache::has(CmoService::CACHE_KEY))->toBeFalse();
        $this->assertSoftDeleted('payment_packet_items', ['id' => $lineA1Id]);
        $this->getJson("/api/v1/modules/cmo/payment-packet-items/{$lineA1Id}")->assertNotFound();

        // Re-create same (payment_packet_id, item_id) after soft delete succeeds
        $this->postJson('/api/v1/modules/cmo/payment-packet-items', [
            'payment_packet_id' => $packetA1->id,
            'item_id' => $itemA2->id,
            'quantity' => 1,
            'price' => 10000,
        ])->assertCreated();

        // Deleting parent PaymentPacket soft-deletes its PaymentPacketItem children
        $this->deleteJson("/api/v1/modules/cmo/payment-packets/{$packetA2->id}")->assertOk();
        $this->assertSoftDeleted('payment_packets', ['id' => $packetA2->id]);
        $this->assertSoftDeleted('payment_packet_items', ['id' => $lineA2Id]);
    });

    it('enforces validation bounds, cross-company item ownership, uniqueness, and payment_packet_id immutability', function () {
        $companyA = Company::factory()->create(['name' => 'PT. PPI Tenant A']);
        $companyB = Company::factory()->create(['name' => 'PT. PPI Tenant B']);

        $packetA = PaymentPacket::factory()->create(['company_owner_id' => $companyA->id]);
        $packetA2 = PaymentPacket::factory()->create(['company_owner_id' => $companyA->id]);

        $itemA1 = Item::factory()->create([
            'company_owner_id' => $companyA->id,
            'company_id' => $companyA->id,
        ]);
        $itemA2 = Item::factory()->create([
            'company_owner_id' => $companyA->id,
            'company_id' => $companyA->id,
        ]);
        $itemB = Item::factory()->create([
            'company_owner_id' => $companyB->id,
            'company_id' => $companyB->id,
        ]);
        $globalItem = Item::factory()->create([
            'company_owner_id' => null,
            'company_id' => null,
        ]);

        // Empty payload fails with 422 on required FKs
        $this->postJson('/api/v1/modules/cmo/payment-packet-items', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['payment_packet_id', 'item_id']);

        // Bounds & decimal precision validation
        $this->postJson('/api/v1/modules/cmo/payment-packet-items', [
            'payment_packet_id' => $packetA->id,
            'item_id' => $itemA1->id,
            'quantity' => 0,
            'price' => -1,
            'total' => 100.123,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['quantity', 'price', 'total']);

        $this->postJson('/api/v1/modules/cmo/payment-packet-items', [
            'payment_packet_id' => $packetA->id,
            'item_id' => $itemA1->id,
            'quantity' => 4294967296,
            'price' => 100.123,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['quantity', 'price']);

        // Derived total exceeding decimal(18,2) fails with 422
        $this->postJson('/api/v1/modules/cmo/payment-packet-items', [
            'payment_packet_id' => $packetA->id,
            'item_id' => $itemA1->id,
            'quantity' => 20,
            'price' => 1000000000000000.00,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['total']);

        // Cross-company item_id fails with 422
        $this->postJson('/api/v1/modules/cmo/payment-packet-items', [
            'payment_packet_id' => $packetA->id,
            'item_id' => $itemB->id,
            'quantity' => 1,
            'price' => 5000,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['item_id']);

        // Global (company_owner_id = NULL) item is allowed
        $this->postJson('/api/v1/modules/cmo/payment-packet-items', [
            'payment_packet_id' => $packetA->id,
            'item_id' => $globalItem->id,
            'quantity' => 1,
            'price' => 5000,
        ])->assertCreated();

        // Create tenant item line and assert duplicate (payment_packet_id, item_id) fails with 422
        $created = $this->postJson('/api/v1/modules/cmo/payment-packet-items', [
            'payment_packet_id' => $packetA->id,
            'item_id' => $itemA1->id,
            'quantity' => 2,
            'price' => 12000,
        ])->assertCreated();

        $lineId = $created->json('data.id');

        $this->postJson('/api/v1/modules/cmo/payment-packet-items', [
            'payment_packet_id' => $packetA->id,
            'item_id' => $itemA1->id,
            'quantity' => 1,
            'price' => 12000,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['item_id']);

        // Create second item on same packet and try updating it to duplicate itemA1
        $second = $this->postJson('/api/v1/modules/cmo/payment-packet-items', [
            'payment_packet_id' => $packetA->id,
            'item_id' => $itemA2->id,
            'quantity' => 1,
            'price' => 8000,
        ])->assertCreated();

        $this->patchJson("/api/v1/modules/cmo/payment-packet-items/{$second->json('data.id')}", [
            'item_id' => $itemA1->id,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['item_id']);

        // Reassigning payment_packet_id on update fails with 422
        $this->patchJson("/api/v1/modules/cmo/payment-packet-items/{$lineId}", [
            'payment_packet_id' => $packetA2->id,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['payment_packet_id']);

        // Soft-deleted parent PaymentPacket or Item fails with 422
        $deletedItem = Item::factory()->create([
            'company_owner_id' => $companyA->id,
            'company_id' => $companyA->id,
        ]);
        $deletedItem->delete();

        $this->postJson('/api/v1/modules/cmo/payment-packet-items', [
            'payment_packet_id' => $packetA->id,
            'item_id' => $deletedItem->id,
            'quantity' => 1,
            'price' => 1000,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['item_id']);
    });

    it('renders PaymentPacketItemResource conditional relations cleanly', function () {
        $lineItem = PaymentPacketItem::factory()->create([
            'quantity' => 3,
            'price' => 15000.50,
            'total' => 45001.50,
        ]);

        $unloaded = (new PaymentPacketItemResource($lineItem))->resolve(Request::create('/'));
        expect($unloaded)
            ->toHaveKeys([
                'id',
                'payment_packet_id',
                'item_id',
                'quantity',
                'price',
                'total',
                'created_at',
                'updated_at',
                'deleted_at',
            ])
            ->not->toHaveKey('payment_packet')
            ->not->toHaveKey('item')
            ->not->toHaveKey('active_flag');

        expect((float) $unloaded['price'])->toBe(15000.5);
        expect((float) $unloaded['total'])->toBe(45001.5);

        $lineItem->load(['paymentPacket', 'item']);
        $loaded = (new PaymentPacketItemResource($lineItem))->resolve(Request::create('/'));
        expect($loaded['payment_packet'])->not->toBeNull();
        expect($loaded['item'])->not->toBeNull();
    });
});
