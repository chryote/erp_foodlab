<?php

namespace App\Modules\CMO\Requests;

use App\Enums\ItemType;
use App\Models\Item;
use App\Models\PaymentPacket;
use App\Support\InputNormalizer;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SyncPaymentPacketItemsRequest extends FormRequest
{
    private const MAX_DECIMAL_18_2 = 9999999999999999.99;

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $items = $this->input('items');
        if (! is_array($items)) {
            return;
        }

        $normalized = [];
        foreach ($items as $index => $row) {
            if (! is_array($row)) {
                $normalized[$index] = $row;

                continue;
            }

            foreach (['item_id', 'quantity', 'price'] as $scalarKey) {
                if (array_key_exists($scalarKey, $row) && is_string($row[$scalarKey])) {
                    $row[$scalarKey] = InputNormalizer::text($row[$scalarKey]);
                }
            }

            $normalized[$index] = $row;
        }

        $this->merge(['items' => $normalized]);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'items' => ['present', 'array'],
            'items.*.item_id' => [
                'required',
                'integer',
                Rule::exists('items', 'id')->whereNull('deleted_at'),
            ],
            'items.*.is_addition' => ['required', 'boolean'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:4294967295'],
            'items.*.price' => [
                'required',
                'numeric',
                'min:0',
                'max:9999999999999999.99',
                'decimal:0,2',
            ],
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                /** @var PaymentPacket|null $paymentPacket */
                $paymentPacket = $this->route('paymentPacket');
                if (! $paymentPacket instanceof PaymentPacket) {
                    return;
                }

                $items = $this->input('items', []);
                if (! is_array($items)) {
                    return;
                }

                $seenKeys = [];
                $itemIds = [];

                foreach ($items as $idx => $row) {
                    $itemId = (int) ($row['item_id'] ?? 0);
                    $isAddition = filter_var($row['is_addition'] ?? false, FILTER_VALIDATE_BOOLEAN);
                    $key = $itemId.'|'.($isAddition ? '1' : '0');

                    if (isset($seenKeys[$key])) {
                        $validator->errors()->add(
                            "items.{$idx}.item_id",
                            'Item duplikat dalam daftar yang sama.'
                        );
                    }
                    $seenKeys[$key] = true;
                    $itemIds[] = $itemId;

                    $quantity = (int) ($row['quantity'] ?? 1);
                    $price = (float) ($row['price'] ?? 0);
                    $exceedsMax = extension_loaded('bcmath')
                        ? bccomp(
                            bcmul((string) $quantity, number_format($price, 2, '.', ''), 2),
                            '9999999999999999.99',
                            2
                        ) === 1
                        : round($quantity * $price, 2) > self::MAX_DECIMAL_18_2;

                    if ($exceedsMax) {
                        $validator->errors()->add(
                            "items.{$idx}.price",
                            'The computed total exceeds the maximum supported decimal(18,2) amount.'
                        );
                    }
                }

                if ($itemIds !== []) {
                    $loadedItems = Item::query()
                        ->whereNull('deleted_at')
                        ->whereIn('id', array_unique($itemIds))
                        ->get()
                        ->keyBy('id');

                    foreach ($items as $idx => $row) {
                        $itemId = (int) ($row['item_id'] ?? 0);
                        $item = $loadedItems->get($itemId);
                        if (
                            $item !== null
                            && $item->company_owner_id !== null
                            && (int) $item->company_owner_id !== (int) $paymentPacket->company_owner_id
                        ) {
                            $validator->errors()->add(
                                "items.{$idx}.item_id",
                                'Item tidak sesuai dengan perusahaan pemilik paket pembayaran.'
                            );
                        }

                        if ($item !== null && (bool) $paymentPacket->is_reorder) {
                            $itemTypeValue = $item->type instanceof ItemType
                                ? $item->type->value
                                : (string) $item->type;
                            if ($itemTypeValue !== ItemType::Bahan->value) {
                                $validator->errors()->add(
                                    "items.{$idx}.item_id",
                                    'Item reorder harus bertipe Bahan.'
                                );
                            }
                        }
                    }
                }
            },
        ];
    }

    /**
     * @return list<array{item_id: int, is_addition: bool, quantity: int, price: float}>
     */
    public function payload(): array
    {
        $items = $this->validated('items', []);

        return array_values(array_map(static fn (array $row): array => [
            'item_id' => (int) $row['item_id'],
            'is_addition' => (bool) $row['is_addition'],
            'quantity' => (int) $row['quantity'],
            'price' => round((float) $row['price'], 2),
        ], $items));
    }
}
