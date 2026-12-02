<?php

namespace App\Modules\CMO\Requests;

use App\Models\Item;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketItem;
use App\Support\InputNormalizer;
use App\Support\WriteGuard;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SavePaymentPacketItemRequest extends FormRequest
{
    private const MAX_DECIMAL_18_2 = 9999999999999999.99;

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $normalized = [];

        foreach (['payment_packet_id', 'item_id', 'quantity', 'price', 'total'] as $field) {
            if ($this->has($field) && is_string($this->input($field))) {
                $normalized[$field] = InputNormalizer::text($this->input($field));
            }
        }

        if ($normalized !== []) {
            $this->merge($normalized);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $presence = $this->isMethod('PATCH') ? ['sometimes', 'required'] : ['required'];

        return [
            'payment_packet_id' => [
                ...$presence,
                'integer',
                Rule::exists('payment_packets', 'id')->whereNull('deleted_at'),
            ],
            'item_id' => [
                ...$presence,
                'integer',
                Rule::exists('items', 'id')->whereNull('deleted_at'),
            ],
            'is_addition' => [
                'sometimes',
                'boolean',
            ],
            'quantity' => [
                'sometimes',
                'required',
                'integer',
                'min:1',
                'max:4294967295',
            ],
            'price' => [
                'sometimes',
                'required',
                'numeric',
                'min:0',
                'max:9999999999999999.99',
                'decimal:0,2',
            ],
            'total' => [
                'sometimes',
                'nullable',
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
                /** @var PaymentPacketItem|null $routeItem */
                $routeItem = $this->route('paymentPacketItem');

                if (
                    $routeItem instanceof PaymentPacketItem
                    && $this->filled('payment_packet_id')
                    && ! $validator->errors()->has('payment_packet_id')
                    && (int) $this->input('payment_packet_id') !== (int) $routeItem->payment_packet_id
                ) {
                    $validator->errors()->add(
                        'payment_packet_id',
                        'Tidak dapat memindahkan item ke paket pembayaran lain.'
                    );

                    return;
                }

                $effectivePacketId = $this->filled('payment_packet_id')
                    ? (int) $this->input('payment_packet_id')
                    : (int) ($routeItem?->payment_packet_id ?? 0);

                $effectiveItemId = $this->filled('item_id')
                    ? (int) $this->input('item_id')
                    : (int) ($routeItem?->item_id ?? 0);

                $paymentPacket = null;
                if (! $validator->errors()->has('payment_packet_id') && $effectivePacketId > 0) {
                    $paymentPacket = PaymentPacket::query()
                        ->whereNull('deleted_at')
                        ->find($effectivePacketId);

                    if ($paymentPacket === null) {
                        $validator->errors()->add(
                            'payment_packet_id',
                            'The selected payment packet is invalid or has been deleted.'
                        );
                    }
                }

                $item = null;
                if (! $validator->errors()->has('item_id') && $effectiveItemId > 0) {
                    $item = Item::query()
                        ->whereNull('deleted_at')
                        ->find($effectiveItemId);

                    if ($item === null) {
                        $validator->errors()->add(
                            'item_id',
                            'The selected item is invalid or has been deleted.'
                        );
                    }
                }

                if (
                    $paymentPacket !== null
                    && $item !== null
                    && $item->company_owner_id !== null
                    && (int) $item->company_owner_id !== (int) $paymentPacket->company_owner_id
                ) {
                    $validator->errors()->add(
                        'item_id',
                        'Item tidak sesuai dengan perusahaan pemilik paket pembayaran.'
                    );
                }

                $effectiveIsAddition = $this->has('is_addition')
                    ? $this->boolean('is_addition')
                    : (bool) ($routeItem?->is_addition ?? false);

                if (
                    ! $validator->errors()->hasAny(['payment_packet_id', 'item_id', 'is_addition'])
                    && $effectivePacketId > 0
                    && $effectiveItemId > 0
                    && WriteGuard::existsCaseInsensitive(
                        PaymentPacketItem::query(),
                        'item_id',
                        (string) $effectiveItemId,
                        [
                            'payment_packet_id' => $effectivePacketId,
                            'is_addition' => $effectiveIsAddition ? 1 : 0,
                        ],
                        $routeItem?->getKey()
                    )
                ) {
                    $validator->errors()->add(
                        'item_id',
                        'Item sudah terdaftar pada paket pembayaran ini.'
                    );
                }

                if (! $validator->errors()->hasAny(['quantity', 'price'])) {
                    $quantity = $this->has('quantity')
                        ? (int) $this->input('quantity')
                        : (int) ($routeItem?->quantity ?? 1);
                    $price = $this->has('price')
                        ? (float) $this->input('price')
                        : (float) ($routeItem?->price ?? 0);

                    $exceedsMax = extension_loaded('bcmath')
                        ? bccomp(
                            bcmul((string) $quantity, number_format($price, 2, '.', ''), 2),
                            '9999999999999999.99',
                            2
                        ) === 1
                        : round($quantity * $price, 2) > self::MAX_DECIMAL_18_2;

                    if ($exceedsMax) {
                        $validator->errors()->add(
                            'total',
                            'The computed total exceeds the maximum supported decimal(18,2) amount.'
                        );
                    }
                }
            },
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function payload(): array
    {
        $validated = $this->validated();
        $isPatch = $this->isMethod('PATCH');
        /** @var PaymentPacketItem|null $routeItem */
        $routeItem = $this->route('paymentPacketItem');

        unset($validated['total']);

        foreach (['payment_packet_id', 'item_id', 'quantity'] as $intField) {
            if (array_key_exists($intField, $validated)) {
                $validated[$intField] = (int) $validated[$intField];
            }
        }

        if (array_key_exists('is_addition', $validated)) {
            $validated['is_addition'] = (bool) $validated['is_addition'];
        } elseif (! $isPatch && ! ($routeItem instanceof PaymentPacketItem)) {
            $validated['is_addition'] = false;
        }

        if (array_key_exists('price', $validated)) {
            $validated['price'] = round((float) $validated['price'], 2);
        } elseif (! $isPatch && ! ($routeItem instanceof PaymentPacketItem)) {
            $validated['price'] = 0.0;
        }

        if (! array_key_exists('quantity', $validated) && ! $isPatch && ! ($routeItem instanceof PaymentPacketItem)) {
            $validated['quantity'] = 1;
        }

        return $validated;
    }
}
