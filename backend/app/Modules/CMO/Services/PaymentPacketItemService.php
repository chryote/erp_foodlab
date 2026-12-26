<?php

namespace App\Modules\CMO\Services;

use App\Models\Item;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketItem;
use App\Support\CompanyAccessGuard;
use App\Support\CompanyOwnerScope;
use App\Support\IndexQuery;
use App\Support\WriteGuard;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class PaymentPacketItemService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cmo:payment_packet_items:list';

    private const MAX_DECIMAL_18_2 = 9999999999999999.99;

    /**
     * @var array<int, string>
     */
    private const RELATIONS = ['paymentPacket', 'item'];

    /**
     * @return LengthAwarePaginator|Collection<int, PaymentPacketItem>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations($this->query($request), $request, self::RELATIONS);

        $activeCompanyId = active_company_id();
        if ($activeCompanyId !== null) {
            $query->getEloquentBuilder()->whereHas('paymentPacket', static function (Builder $packetQuery) use ($activeCompanyId): void {
                $packetQuery->where('company_owner_id', $activeCompanyId);
            });
        } elseif ($request->boolean('active_company')) {
            $query->getEloquentBuilder()->whereRaw('1 = 0');
        } else {
            CompanyAccessGuard::scopeQuery($query->getEloquentBuilder(), 'paymentPacket.company_owner_id');
        }

        if (IndexQuery::isPaginated($request)) {
            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            /** @var Collection<int, PaymentPacketItem> $cached */
            $cached = Cache::remember(
                CompanyOwnerScope::listCacheKey(self::CACHE_KEY_LIST, $activeCompanyId),
                60,
                fn () => $query->get()
            );

            return CompanyAccessGuard::filterCollection(
                $cached,
                static fn (PaymentPacketItem $pi): ?int => $pi->paymentPacket?->company_owner_id !== null
                    ? (int) $pi->paymentPacket->company_owner_id
                    : null
            );
        }

        return $query->get();
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createPaymentPacketItem(array $attributes): PaymentPacketItem
    {
        $attributes = $this->normalizeAttributes($attributes);
        $paymentPacketId = (int) ($attributes['payment_packet_id'] ?? 0);
        $itemId = (int) ($attributes['item_id'] ?? 0);
        $isAddition = (bool) ($attributes['is_addition'] ?? false);

        ['item' => $created, 'owner_id' => $ownerId] = DB::transaction(function () use ($attributes, $paymentPacketId, $itemId, $isAddition): array {
            $paymentPacket = $this->assertActiveParentsAndTenant($paymentPacketId, $itemId);
            CompanyAccessGuard::assertCanAccess((int) $paymentPacket->company_owner_id);
            $this->assertPairUnique($paymentPacketId, $itemId, $isAddition);

            $payload = $this->withComputedTotal($attributes);
            $created = PaymentPacketItem::query()->create($payload);

            return [
                'item' => $created,
                'owner_id' => (int) $paymentPacket->company_owner_id,
            ];
        });

        $this->forgetDependentCaches($ownerId);

        return $created->load(self::RELATIONS);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updatePaymentPacketItem(PaymentPacketItem $paymentPacketItem, array $attributes): PaymentPacketItem
    {
        $attributes = $this->normalizeAttributes($attributes);

        ['item' => $updated, 'owner_id' => $ownerId] = DB::transaction(function () use ($paymentPacketItem, $attributes): array {
            $locked = PaymentPacketItem::query()->lockForUpdate()->findOrFail($paymentPacketItem->getKey());

            if (
                array_key_exists('payment_packet_id', $attributes)
                && (int) $attributes['payment_packet_id'] !== (int) $locked->payment_packet_id
            ) {
                throw ValidationException::withMessages([
                    'payment_packet_id' => ['Tidak dapat memindahkan item ke paket pembayaran lain.'],
                ]);
            }

            $targetPacketId = (int) $locked->payment_packet_id;
            $targetItemId = (int) ($attributes['item_id'] ?? $locked->item_id);
            $targetIsAddition = array_key_exists('is_addition', $attributes)
                ? (bool) $attributes['is_addition']
                : (bool) $locked->is_addition;

            $paymentPacket = $this->assertActiveParentsAndTenant($targetPacketId, $targetItemId);
            CompanyAccessGuard::assertCanAccess((int) $paymentPacket->company_owner_id);
            $this->assertPairUnique($targetPacketId, $targetItemId, $targetIsAddition, $locked->getKey());

            $locked->update($this->withComputedTotal($attributes, $locked));

            return [
                'item' => $locked,
                'owner_id' => (int) $paymentPacket->company_owner_id,
            ];
        });

        $this->forgetDependentCaches($ownerId);

        return $updated->refresh()->load(self::RELATIONS);
    }

    public function deletePaymentPacketItem(PaymentPacketItem $paymentPacketItem): void
    {
        $ownerId = DB::transaction(function () use ($paymentPacketItem): ?int {
            $locked = PaymentPacketItem::query()->lockForUpdate()->findOrFail($paymentPacketItem->getKey());

            $ownerId = PaymentPacket::withTrashed()
                ->whereKey($locked->payment_packet_id)
                ->value('company_owner_id');
            CompanyAccessGuard::assertCanAccess($ownerId !== null ? (int) $ownerId : null);

            $locked->delete();

            return $ownerId !== null ? (int) $ownerId : null;
        });

        $this->forgetDependentCaches($ownerId);
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(PaymentPacketItem::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('payment_packet_id'),
                AllowedFilter::exact('item_id'),
                AllowedFilter::exact('is_addition'),
                AllowedFilter::callback('min_total', function (Builder $query, mixed $value): void {
                    if (is_array($value)) {
                        return;
                    }

                    $trimmed = trim((string) $value);
                    if ($trimmed === '' || ! is_numeric($trimmed)) {
                        return;
                    }

                    $query->where('total', '>=', round((float) $trimmed, 2));
                }),
                AllowedFilter::callback('max_total', function (Builder $query, mixed $value): void {
                    if (is_array($value)) {
                        return;
                    }

                    $trimmed = trim((string) $value);
                    if ($trimmed === '' || ! is_numeric($trimmed)) {
                        return;
                    }

                    $query->where('total', '<=', round((float) $trimmed, 2));
                }),
            ])
            ->allowedSorts(['id', 'quantity', 'price', 'total', 'created_at', 'updated_at'])
            ->allowedIncludes(self::RELATIONS)
            ->defaultSort('id');
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function normalizeAttributes(array $attributes): array
    {
        foreach (['payment_packet_id', 'item_id', 'quantity'] as $intField) {
            if (array_key_exists($intField, $attributes) && $attributes[$intField] !== null) {
                $attributes[$intField] = (int) $attributes[$intField];
            }
        }

        if (array_key_exists('is_addition', $attributes) && $attributes['is_addition'] !== null) {
            $attributes['is_addition'] = filter_var($attributes['is_addition'], FILTER_VALIDATE_BOOLEAN);
        }

        if (array_key_exists('price', $attributes) && $attributes['price'] !== null) {
            $attributes['price'] = round((float) $attributes['price'], 2);
        }

        unset($attributes['total']);

        return $attributes;
    }

    /**
     * `total` is derived server-side so partial PATCH updates preserve omitted `quantity` or `price`.
     *
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function withComputedTotal(array $attributes, ?PaymentPacketItem $existing = null): array
    {
        $quantity = (int) ($attributes['quantity'] ?? $existing?->quantity ?? 1);
        $price = (float) ($attributes['price'] ?? $existing?->price ?? 0);

        if ($quantity < 1) {
            throw ValidationException::withMessages([
                'quantity' => ['The quantity field must be at least 1.'],
            ]);
        }

        if ($price < 0) {
            throw ValidationException::withMessages([
                'price' => ['The price field must be at least 0.'],
            ]);
        }

        if (extension_loaded('bcmath')) {
            $computedStr = bcmul((string) $quantity, number_format($price, 2, '.', ''), 2);
            if (bccomp($computedStr, '9999999999999999.99', 2) === 1) {
                throw ValidationException::withMessages([
                    'total' => ['The computed total exceeds the maximum supported decimal(18,2) amount.'],
                ]);
            }
            $total = (float) $computedStr;
        } else {
            $total = round($quantity * $price, 2);
            if ($total > self::MAX_DECIMAL_18_2) {
                throw ValidationException::withMessages([
                    'total' => ['The computed total exceeds the maximum supported decimal(18,2) amount.'],
                ]);
            }
        }

        if (array_key_exists('quantity', $attributes) || $existing === null) {
            $attributes['quantity'] = $quantity;
        }

        if (array_key_exists('price', $attributes) || $existing === null) {
            $attributes['price'] = round($price, 2);
        }

        $attributes['total'] = $total;

        return $attributes;
    }

    private function assertActiveParentsAndTenant(int $paymentPacketId, int $itemId): PaymentPacket
    {
        $paymentPacket = PaymentPacket::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->find($paymentPacketId);

        if ($paymentPacket === null) {
            throw ValidationException::withMessages([
                'payment_packet_id' => ['The selected payment packet is invalid or has been deleted.'],
            ]);
        }

        $item = Item::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->find($itemId);

        if ($item === null) {
            throw ValidationException::withMessages([
                'item_id' => ['The selected item is invalid or has been deleted.'],
            ]);
        }

        if (
            $item->company_owner_id !== null
            && (int) $item->company_owner_id !== (int) $paymentPacket->company_owner_id
        ) {
            throw ValidationException::withMessages([
                'item_id' => ['Item tidak sesuai dengan perusahaan pemilik paket pembayaran.'],
            ]);
        }

        return $paymentPacket;
    }

    private function assertPairUnique(int $paymentPacketId, int $itemId, bool $isAddition = false, mixed $ignoreKey = null): void
    {
        WriteGuard::assertUniqueActive(
            PaymentPacketItem::query(),
            'item_id',
            (string) $itemId,
            [
                'payment_packet_id' => $paymentPacketId,
                'is_addition' => $isAddition ? 1 : 0,
            ],
            'item_id',
            'Item sudah terdaftar pada paket pembayaran ini.',
            $ignoreKey,
            true
        );
    }

    private function forgetDependentCaches(?int $ownerId = null): void
    {
        CompanyOwnerScope::forgetListCache(self::CACHE_KEY_LIST, $ownerId);
        Cache::forget(CmoService::CACHE_KEY);
        CompanyOwnerScope::forgetListCache(PaymentPacketService::CACHE_KEY_LIST, $ownerId);
    }
}
