<?php

namespace App\Modules\CMO\Actions;

use App\Enums\ItemType;
use App\Models\Item;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketItem;
use App\Modules\CMO\Services\CmoService;
use App\Modules\CMO\Services\PaymentPacketItemService;
use App\Modules\CMO\Services\PaymentPacketService;
use App\Support\CompanyAccessGuard;
use App\Support\CompanyOwnerScope;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SyncPaymentPacketItemsAction
{
    /**
     * @param  list<array{item_id: int, is_addition: bool, quantity: int, price: float}>  $rows
     */
    public function execute(PaymentPacket $paymentPacket, array $rows): PaymentPacket
    {
        $ownerId = DB::transaction(function () use ($paymentPacket, $rows): int {
            $lockedPacket = PaymentPacket::query()
                ->whereNull('deleted_at')
                ->lockForUpdate()
                ->findOrFail($paymentPacket->getKey());

            $packetOwnerId = (int) $lockedPacket->company_owner_id;
            CompanyAccessGuard::assertCanAccess($packetOwnerId);

            $itemIds = array_values(array_unique(array_column($rows, 'item_id')));
            if ($itemIds !== []) {
                $loadedItems = Item::query()
                    ->whereNull('deleted_at')
                    ->whereIn('id', $itemIds)
                    ->sharedLock()
                    ->get()
                    ->keyBy('id');

                foreach ($rows as $row) {
                    $item = $loadedItems->get($row['item_id']);
                    if ($item === null) {
                        throw ValidationException::withMessages([
                            'items' => ['Item tidak ditemukan atau sudah dihapus.'],
                        ]);
                    }
                    if ($item->company_owner_id !== null && (int) $item->company_owner_id !== $packetOwnerId) {
                        throw ValidationException::withMessages([
                            'items' => ['Item tidak sesuai dengan perusahaan pemilik paket pembayaran.'],
                        ]);
                    }
                    if ((bool) $lockedPacket->is_reorder) {
                        $itemTypeValue = $item->type instanceof ItemType
                            ? $item->type->value
                            : (string) $item->type;
                        if ($itemTypeValue !== ItemType::Bahan->value) {
                            throw ValidationException::withMessages([
                                'items' => ['Item reorder harus bertipe Bahan.'],
                            ]);
                        }
                    }
                }
            }

            $existingByKey = PaymentPacketItem::query()
                ->where('payment_packet_id', $lockedPacket->getKey())
                ->lockForUpdate()
                ->get()
                ->keyBy(fn (PaymentPacketItem $line): string => $line->item_id.'|'.($line->is_addition ? '1' : '0'));

            $targetKeys = [];
            foreach ($rows as $row) {
                $key = $row['item_id'].'|'.($row['is_addition'] ? '1' : '0');
                $targetKeys[$key] = $row;
            }

            foreach ($existingByKey as $key => $existingLine) {
                if (! array_key_exists($key, $targetKeys)) {
                    $existingLine->delete();
                }
            }

            foreach ($targetKeys as $key => $row) {
                $total = extension_loaded('bcmath')
                    ? (float) bcmul((string) $row['quantity'], number_format($row['price'], 2, '.', ''), 2)
                    : round($row['quantity'] * $row['price'], 2);

                /** @var PaymentPacketItem|null $existingLine */
                $existingLine = $existingByKey->get($key);
                if ($existingLine !== null) {
                    $existingLine->update([
                        'quantity' => $row['quantity'],
                        'price' => $row['price'],
                        'total' => $total,
                    ]);
                } else {
                    PaymentPacketItem::query()->create([
                        'payment_packet_id' => $lockedPacket->getKey(),
                        'item_id' => $row['item_id'],
                        'is_addition' => $row['is_addition'],
                        'quantity' => $row['quantity'],
                        'price' => $row['price'],
                        'total' => $total,
                    ]);
                }
            }

            return $packetOwnerId;
        });

        CompanyOwnerScope::forgetListCache(PaymentPacketItemService::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(PaymentPacketService::CACHE_KEY_LIST, $ownerId);
        Cache::forget(CmoService::CACHE_KEY);

        return $paymentPacket->refresh()->load([
            'companyOwner',
            'defaultPackage.company',
            'defaultPackage.packetVendor',
            'defaultPackage.packetCategory',
            'defaultPackage.packet',
            'defaultPackage.ingredients.item',
            'expedition',
            'provinsi',
            'kabupatenKota',
            'kecamatan',
            'kelurahan',
            'items.item',
            'invoices',
        ]);
    }
}
