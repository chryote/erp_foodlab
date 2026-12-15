<?php

namespace App\Modules\CMO\Requests;

use App\Models\PaymentPacket;
use App\Models\PaymentPacketContract;
use App\Models\PaymentPacketContractDocument;
use App\Support\InputNormalizer;
use App\Support\WriteGuard;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SavePaymentPacketContractRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $normalized = [];

        foreach (['payment_packet_id', 'contract_code'] as $textField) {
            if ($this->has($textField) && is_string($this->input($textField))) {
                $normalized[$textField] = InputNormalizer::text($this->input($textField));
            }
        }

        foreach (['payment_packet_contract_document_id', 'signed_at'] as $nullableField) {
            if ($this->has($nullableField) && is_string($this->input($nullableField))) {
                $normalized[$nullableField] = InputNormalizer::nullableText($this->input($nullableField));
            }
        }

        if ($this->has('is_signed') && is_string($this->input('is_signed'))) {
            $raw = InputNormalizer::text($this->input('is_signed')) ?? '';
            $lower = strtolower($raw);
            $normalized['is_signed'] = match ($lower) {
                'true' => true,
                'false' => false,
                default => $raw,
            };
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
            'contract_code' => ['sometimes', 'required', 'string', 'max:50'],
            'payment_packet_contract_document_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('payment_packet_contract_documents', 'id')->whereNull('deleted_at'),
            ],
            'is_signed' => ['sometimes', 'required', 'boolean'],
            'signed_at' => ['sometimes', 'nullable', 'date'],
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                /** @var PaymentPacketContract|null $routeContract */
                $routeContract = $this->route('paymentPacketContract');

                if (
                    $routeContract instanceof PaymentPacketContract
                    && $this->filled('payment_packet_id')
                    && ! $validator->errors()->has('payment_packet_id')
                    && (int) $this->input('payment_packet_id') !== (int) $routeContract->payment_packet_id
                    && $routeContract->documents()->whereNull('deleted_at')->exists()
                ) {
                    $validator->errors()->add(
                        'payment_packet_id',
                        'Tidak dapat memindahkan kontrak ke paket pembayaran lain selama masih memiliki dokumen kontrak aktif.'
                    );

                    return;
                }

                $effectivePacketId = $this->filled('payment_packet_id')
                    ? (int) $this->input('payment_packet_id')
                    : (int) ($routeContract?->payment_packet_id ?? 0);

                if (
                    $effectivePacketId > 0
                    && ! $validator->errors()->has('payment_packet_id')
                ) {
                    $targetPacket = PaymentPacket::query()
                        ->whereNull('deleted_at')
                        ->find($effectivePacketId);

                    if ($targetPacket !== null && (bool) $targetPacket->is_reorder) {
                        $validator->errors()->add(
                            'payment_packet_id',
                            'Transaksi reorder tidak memerlukan surat kontrak.'
                        );
                    } elseif (
                        WriteGuard::existsCaseInsensitive(
                            PaymentPacketContract::query(),
                            'payment_packet_id',
                            (string) $effectivePacketId,
                            [],
                            $routeContract?->getKey()
                        )
                    ) {
                        $validator->errors()->add(
                            'payment_packet_id',
                            'Paket pembayaran ini sudah memiliki kontrak aktif.'
                        );
                    }
                }

                $effectiveContractCode = $this->filled('contract_code')
                    ? (string) $this->input('contract_code')
                    : $routeContract?->contract_code;

                if (
                    $effectiveContractCode !== null
                    && $effectiveContractCode !== ''
                    && ! $validator->errors()->has('contract_code')
                    && WriteGuard::existsCaseInsensitive(
                        PaymentPacketContract::query(),
                        'contract_code',
                        $effectiveContractCode,
                        [],
                        $routeContract?->getKey()
                    )
                ) {
                    $validator->errors()->add(
                        'contract_code',
                        'Kode kontrak sudah digunakan oleh kontrak aktif lain.'
                    );
                }

                $hasExplicitPrimaryDoc = $this->exists('payment_packet_contract_document_id');
                $effectivePrimaryDocId = $hasExplicitPrimaryDoc
                    ? ($this->input('payment_packet_contract_document_id') !== null
                        ? (int) $this->input('payment_packet_contract_document_id')
                        : null)
                    : ($routeContract?->payment_packet_contract_document_id !== null
                        ? (int) $routeContract->payment_packet_contract_document_id
                        : null);

                if (
                    $this->filled('payment_packet_contract_document_id')
                    && ! $validator->errors()->has('payment_packet_contract_document_id')
                ) {
                    if (! ($routeContract instanceof PaymentPacketContract)) {
                        $validator->errors()->add(
                            'payment_packet_contract_document_id',
                            'Dokumen utama harus dimiliki oleh kontrak ini.'
                        );
                    } else {
                        $document = PaymentPacketContractDocument::query()
                            ->whereNull('deleted_at')
                            ->find((int) $this->input('payment_packet_contract_document_id'));

                        if (
                            $document === null
                            || (int) $document->payment_packet_contract_id !== (int) $routeContract->getKey()
                        ) {
                            $validator->errors()->add(
                                'payment_packet_contract_document_id',
                                'Dokumen utama tidak sesuai dengan kontrak ini.'
                            );
                        }
                    }
                }

                $effectiveIsSigned = $this->has('is_signed') && ! $validator->errors()->has('is_signed')
                    ? filter_var($this->input('is_signed'), FILTER_VALIDATE_BOOLEAN)
                    : (bool) ($routeContract?->is_signed ?? false);

                if (! $validator->errors()->has('is_signed') && $effectiveIsSigned) {
                    $hasPrimaryDoc = $effectivePrimaryDocId !== null
                        && ! $validator->errors()->has('payment_packet_contract_document_id');
                    $hasAnyActiveDoc = $routeContract instanceof PaymentPacketContract
                        && $routeContract->documents()->whereNull('deleted_at')->exists();

                    if (! $hasPrimaryDoc && ! $hasAnyActiveDoc) {
                        $validator->errors()->add(
                            'is_signed',
                            'Kontrak tidak dapat ditandatangani sebelum memiliki minimal satu dokumen kontrak aktif.'
                        );
                    }

                    if ($this->exists('signed_at') && $this->input('signed_at') === null) {
                        $validator->errors()->add(
                            'signed_at',
                            'Tanggal tanda tangan wajib diisi ketika kontrak ditandatangani.'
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
        /** @var PaymentPacketContract|null $routeContract */
        $routeContract = $this->route('paymentPacketContract');

        if (array_key_exists('payment_packet_id', $validated)) {
            $validated['payment_packet_id'] = (int) $validated['payment_packet_id'];
        }

        if (array_key_exists('contract_code', $validated)) {
            $validated['contract_code'] = strtoupper(InputNormalizer::text((string) $validated['contract_code']) ?? '');
        }

        if (array_key_exists('payment_packet_contract_document_id', $validated)) {
            $validated['payment_packet_contract_document_id'] = $validated['payment_packet_contract_document_id'] !== null
                ? (int) $validated['payment_packet_contract_document_id']
                : null;
        }

        if (array_key_exists('is_signed', $validated)) {
            $validated['is_signed'] = filter_var($validated['is_signed'], FILTER_VALIDATE_BOOLEAN);
        } elseif (! $isPatch && ! ($routeContract instanceof PaymentPacketContract)) {
            $validated['is_signed'] = false;
        }

        if (array_key_exists('signed_at', $validated)) {
            $validated['signed_at'] = $validated['signed_at'] !== null
                ? InputNormalizer::nullableText((string) $validated['signed_at'])
                : null;
        }

        return $validated;
    }
}
