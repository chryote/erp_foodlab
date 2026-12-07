<?php

namespace App\Modules\CMO\Requests;

use App\Enums\PaymentInvoiceStatus;
use App\Models\DefaultPackage;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketInvoice;
use App\Modules\CMO\Services\ExpeditionDeliveryFeeService;
use App\Support\CompanyOwnerScope;
use App\Support\InputNormalizer;
use App\Support\WriteGuard;
use Carbon\Carbon;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SavePaymentPacketInvoiceRequest extends FormRequest
{
    private const MAX_DECIMAL_18_2 = 9999999999999999.99;

    /**
     * @var list<string>
     */
    private const TEXT_FIELDS = [
        'order_id',
        'company_owner_id',
        'payment_packet_id',
        'default_package_id',
        'default_package_name',
        'default_package_price',
        'additional_items_total',
        'expedition_delivery_fee',
        'payment_status',
        'gross_amount',
    ];

    /**
     * @var list<string>
     */
    private const NULLABLE_TEXT_FIELDS = [
        'bank',
        'va_number',
        'expires_at',
        'paid_at',
    ];

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $normalized = [];

        foreach (self::TEXT_FIELDS as $field) {
            if ($this->has($field) && is_string($this->input($field))) {
                $normalized[$field] = InputNormalizer::text($this->input($field));
            }
        }

        foreach (self::NULLABLE_TEXT_FIELDS as $field) {
            if ($this->has($field) && is_string($this->input($field))) {
                $normalized[$field] = InputNormalizer::nullableText($this->input($field));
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
            'order_id' => [...$presence, 'string', 'max:100'],
            'company_owner_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('companies', 'id')->whereNull('deleted_at'),
            ],
            'payment_packet_id' => [
                ...$presence,
                'integer',
                Rule::exists('payment_packets', 'id')->whereNull('deleted_at'),
            ],
            'default_package_id' => [
                ...$presence,
                'integer',
                Rule::exists('default_packages', 'id')->whereNull('deleted_at'),
            ],
            'default_package_name' => ['sometimes', 'required', 'string', 'max:150'],
            'default_package_price' => [
                'sometimes',
                'required',
                'numeric',
                'min:0',
                'max:9999999999999999.99',
                'decimal:0,2',
            ],
            'additional_items_total' => [
                'sometimes',
                'required',
                'numeric',
                'min:0',
                'max:9999999999999999.99',
                'decimal:0,2',
            ],
            'expedition_delivery_fee' => [
                'sometimes',
                'required',
                'numeric',
                'min:0',
                'max:9999999999999999.99',
                'decimal:0,2',
            ],
            'payment_status' => ['sometimes', 'required', Rule::enum(PaymentInvoiceStatus::class)],
            'gross_amount' => [
                'sometimes',
                'nullable',
                'numeric',
                'min:0',
                'max:9999999999999999.99',
                'decimal:0,2',
            ],
            'bank' => ['sometimes', 'nullable', 'string', 'max:50'],
            'va_number' => ['sometimes', 'nullable', 'string', 'max:100'],
            'expires_at' => ['sometimes', 'nullable', 'date'],
            'paid_at' => ['sometimes', 'nullable', 'date'],
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                /** @var PaymentPacketInvoice|null $routeInvoice */
                $routeInvoice = $this->route('paymentPacketInvoice');

                if ($routeInvoice instanceof PaymentPacketInvoice) {
                    if ($this->exists('company_owner_id')) {
                        if ($this->input('company_owner_id') === null || (int) $this->input('company_owner_id') !== (int) $routeInvoice->company_owner_id) {
                            $validator->errors()->add(
                                'company_owner_id',
                                'Tidak dapat memindahkan kepemilikan invoice ke perusahaan lain.'
                            );

                            return;
                        }
                    }

                    if (
                        $this->filled('payment_packet_id')
                        && ! $validator->errors()->has('payment_packet_id')
                        && (int) $this->input('payment_packet_id') !== (int) $routeInvoice->payment_packet_id
                    ) {
                        $validator->errors()->add(
                            'payment_packet_id',
                            'Tidak dapat memindahkan invoice ke paket pembayaran lain.'
                        );

                        return;
                    }

                    $companyOwnerId = (int) $routeInvoice->company_owner_id;
                } else {
                    if ($this->exists('company_owner_id') && $this->input('company_owner_id') === null) {
                        $validator->errors()->add('company_owner_id', 'Perusahaan pemilik wajib dipilih.');

                        return;
                    }

                    $companyOwnerId = CompanyOwnerScope::resolveForRequest($this);
                    if ($companyOwnerId === null && ! $validator->errors()->has('company_owner_id')) {
                        $validator->errors()->add('company_owner_id', 'Perusahaan pemilik wajib dipilih.');
                    }
                }

                $effectivePacketId = $this->filled('payment_packet_id')
                    ? (int) $this->input('payment_packet_id')
                    : ($routeInvoice?->payment_packet_id !== null ? (int) $routeInvoice->payment_packet_id : null);

                $effectivePackageId = $this->filled('default_package_id')
                    ? (int) $this->input('default_package_id')
                    : ($routeInvoice?->default_package_id !== null ? (int) $routeInvoice->default_package_id : null);

                $paymentPacket = null;
                if ($effectivePacketId !== null && ! $validator->errors()->has('payment_packet_id')) {
                    $paymentPacket = PaymentPacket::query()
                        ->with('expedition')
                        ->whereNull('deleted_at')
                        ->find($effectivePacketId);

                    if (
                        $paymentPacket !== null
                        && $companyOwnerId !== null
                        && (int) $paymentPacket->company_owner_id !== $companyOwnerId
                    ) {
                        $validator->errors()->add(
                            'payment_packet_id',
                            'Paket pembayaran tidak sesuai dengan perusahaan pemilik yang dipilih.'
                        );
                    }
                }

                $defaultPackage = null;
                if ($effectivePackageId !== null && ! $validator->errors()->has('default_package_id')) {
                    $defaultPackage = DefaultPackage::query()
                        ->whereNull('deleted_at')
                        ->find($effectivePackageId);

                    if (
                        $defaultPackage !== null
                        && $companyOwnerId !== null
                        && $defaultPackage->company_owner_id !== null
                        && (int) $defaultPackage->company_owner_id !== $companyOwnerId
                    ) {
                        $validator->errors()->add(
                            'default_package_id',
                            'Paket default tidak sesuai dengan perusahaan pemilik yang dipilih.'
                        );
                    }
                }

                if (
                    $paymentPacket !== null
                    && $defaultPackage !== null
                    && ! $validator->errors()->hasAny(['payment_packet_id', 'default_package_id'])
                    && (int) $defaultPackage->id !== (int) $paymentPacket->default_package_id
                ) {
                    $validator->errors()->add(
                        'default_package_id',
                        'Paket default harus sesuai dengan paket pembayaran yang dipilih.'
                    );
                }

                $effectiveOrderId = $this->filled('order_id')
                    ? (string) $this->input('order_id')
                    : ($routeInvoice?->order_id ?? null);

                if (
                    $companyOwnerId !== null
                    && $effectiveOrderId !== null
                    && $effectiveOrderId !== ''
                    && ! $validator->errors()->hasAny(['company_owner_id', 'order_id'])
                    && WriteGuard::existsCaseInsensitive(
                        PaymentPacketInvoice::query(),
                        'order_id',
                        $effectiveOrderId,
                        ['company_owner_id' => $companyOwnerId],
                        $routeInvoice?->getKey()
                    )
                ) {
                    $validator->errors()->add('order_id', 'Order ID sudah digunakan untuk perusahaan ini.');
                }

                $hasExplicitGross = $this->has('gross_amount') && $this->input('gross_amount') !== null;
                if (! $hasExplicitGross && ! $validator->errors()->hasAny(['default_package_price', 'additional_items_total', 'expedition_delivery_fee'])) {
                    $packagePrice = $this->has('default_package_price')
                        ? (float) $this->input('default_package_price')
                        : (float) ($routeInvoice?->default_package_price ?? $defaultPackage?->price ?? 0);
                    $additionalItemsTotal = $this->has('additional_items_total')
                        ? (float) $this->input('additional_items_total')
                        : (float) ($routeInvoice?->additional_items_total ?? 0);
                    $resolvedDefaultFee = $routeInvoice?->expedition_delivery_fee;
                    if ($resolvedDefaultFee === null && $paymentPacket !== null && $paymentPacket->expedition_id !== null) {
                        $resolvedDefaultFee = app(ExpeditionDeliveryFeeService::class)->resolveDeliveryFee(
                            (int) $paymentPacket->expedition_id,
                            (int) $paymentPacket->provinsi_id,
                            $paymentPacket->kabupaten_kota_id !== null ? (int) $paymentPacket->kabupaten_kota_id : null,
                            (float) ($defaultPackage?->weight ?? 0),
                            $paymentPacket->expedition
                        )['delivery_fee'];
                    }

                    $deliveryFee = $this->has('expedition_delivery_fee')
                        ? (float) $this->input('expedition_delivery_fee')
                        : (float) ($resolvedDefaultFee ?? 0);

                    $exceedsMax = extension_loaded('bcmath')
                        ? bccomp(
                            bcadd(
                                bcadd(number_format($packagePrice, 2, '.', ''), number_format($additionalItemsTotal, 2, '.', ''), 2),
                                number_format($deliveryFee, 2, '.', ''),
                                2
                            ),
                            '9999999999999999.99',
                            2
                        ) === 1
                        : round($packagePrice + $additionalItemsTotal + $deliveryFee, 2) > self::MAX_DECIMAL_18_2;

                    if ($exceedsMax) {
                        $validator->errors()->add(
                            'gross_amount',
                            'The computed gross amount exceeds the maximum supported decimal(18,2) amount.'
                        );
                    }
                }

                if ($this->filled('expires_at') && ! $validator->errors()->has('expires_at')) {
                    $createdAt = $routeInvoice?->created_at;
                    if ($createdAt !== null && Carbon::parse((string) $this->input('expires_at'))->lt($createdAt)) {
                        $validator->errors()->add(
                            'expires_at',
                            'Tanggal kedaluwarsa tidak boleh sebelum waktu pembuatan invoice.'
                        );
                    }
                }

                $effectiveStatus = $this->filled('payment_status')
                    ? (string) $this->input('payment_status')
                    : ($routeInvoice?->payment_status instanceof \BackedEnum
                        ? $routeInvoice->payment_status->value
                        : (string) ($routeInvoice?->payment_status ?? PaymentInvoiceStatus::Pending->value));

                if (
                    $effectiveStatus === PaymentInvoiceStatus::Paid->value
                    && $this->exists('paid_at')
                    && $this->input('paid_at') === null
                ) {
                    $validator->errors()->add(
                        'paid_at',
                        'Tanggal pembayaran wajib diisi ketika status pembayaran lunas.'
                    );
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

        foreach (['order_id', 'default_package_name'] as $field) {
            if (array_key_exists($field, $validated)) {
                $validated[$field] = InputNormalizer::text((string) $validated[$field]) ?? '';
            }
        }

        foreach (['bank', 'va_number'] as $nullableField) {
            if (array_key_exists($nullableField, $validated)) {
                $validated[$nullableField] = $validated[$nullableField] !== null
                    ? InputNormalizer::nullableText((string) $validated[$nullableField])
                    : null;
            }
        }

        foreach (['company_owner_id', 'payment_packet_id', 'default_package_id'] as $intField) {
            if (array_key_exists($intField, $validated) && $validated[$intField] !== null) {
                $validated[$intField] = (int) $validated[$intField];
            }
        }

        foreach (['default_package_price', 'additional_items_total', 'expedition_delivery_fee'] as $decimalField) {
            if (array_key_exists($decimalField, $validated)) {
                $validated[$decimalField] = round((float) $validated[$decimalField], 2);
            }
        }

        if (array_key_exists('gross_amount', $validated)) {
            if ($validated['gross_amount'] === null) {
                unset($validated['gross_amount']);
            } else {
                $validated['gross_amount'] = round((float) $validated['gross_amount'], 2);
            }
        }

        return $validated;
    }
}
