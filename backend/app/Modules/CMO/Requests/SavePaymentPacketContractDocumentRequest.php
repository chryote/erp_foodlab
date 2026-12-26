<?php

namespace App\Modules\CMO\Requests;

use App\Enums\ContractDocumentType;
use App\Models\PaymentPacketContractDocument;
use App\Support\InputNormalizer;
use App\Support\WriteGuard;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SavePaymentPacketContractDocumentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $normalized = [];

        foreach (['payment_packet_contract_id', 'document_type', 'file_url'] as $field) {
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
            'payment_packet_contract_id' => [
                ...$presence,
                'integer',
                Rule::exists('payment_packet_contracts', 'id')->whereNull('deleted_at'),
            ],
            'document_type' => [
                ...$presence,
                'string',
                'max:50',
                Rule::enum(ContractDocumentType::class),
            ],
            'file_url' => [
                ...$presence,
                'string',
                'max:255',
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
                /** @var PaymentPacketContractDocument|null $routeDocument */
                $routeDocument = $this->route('paymentPacketContractDocument');

                if (
                    $routeDocument instanceof PaymentPacketContractDocument
                    && $this->filled('payment_packet_contract_id')
                    && ! $validator->errors()->has('payment_packet_contract_id')
                    && (int) $this->input('payment_packet_contract_id') !== (int) $routeDocument->payment_packet_contract_id
                ) {
                    $validator->errors()->add(
                        'payment_packet_contract_id',
                        'Tidak dapat memindahkan dokumen ke kontrak lain.'
                    );

                    return;
                }

                if ($this->filled('file_url') && ! $validator->errors()->has('file_url')) {
                    $fileUrl = (string) $this->input('file_url');
                    if (! self::isValidFileUrlOrPath($fileUrl)) {
                        $validator->errors()->add(
                            'file_url',
                            'URL atau path file dokumen tidak valid.'
                        );
                    }
                }

                $effectiveContractId = $this->filled('payment_packet_contract_id')
                    ? (int) $this->input('payment_packet_contract_id')
                    : (int) ($routeDocument?->payment_packet_contract_id ?? 0);

                $effectiveDocumentType = $this->filled('document_type')
                    ? (string) $this->input('document_type')
                    : ($routeDocument?->document_type instanceof \BackedEnum
                        ? $routeDocument->document_type->value
                        : (string) ($routeDocument?->document_type ?? ''));

                if (
                    $effectiveContractId > 0
                    && $effectiveDocumentType !== ''
                    && ! $validator->errors()->hasAny(['payment_packet_contract_id', 'document_type'])
                    && WriteGuard::existsCaseInsensitive(
                        PaymentPacketContractDocument::query(),
                        'document_type',
                        $effectiveDocumentType,
                        ['payment_packet_contract_id' => $effectiveContractId],
                        $routeDocument?->getKey()
                    )
                ) {
                    $validator->errors()->add(
                        'document_type',
                        'Jenis dokumen ini sudah terdaftar pada kontrak tersebut.'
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

        if (array_key_exists('payment_packet_contract_id', $validated)) {
            $validated['payment_packet_contract_id'] = (int) $validated['payment_packet_contract_id'];
        }

        foreach (['document_type', 'file_url'] as $field) {
            if (array_key_exists($field, $validated)) {
                $validated[$field] = InputNormalizer::text((string) $validated[$field]) ?? '';
            }
        }

        return $validated;
    }

    public static function isValidFileUrlOrPath(string $value): bool
    {
        if ($value === '' || preg_match('/\s/', $value) === 1) {
            return false;
        }

        if (filter_var($value, FILTER_VALIDATE_URL) !== false) {
            $scheme = strtolower((string) parse_url($value, PHP_URL_SCHEME));

            return in_array($scheme, ['http', 'https'], true);
        }

        if (str_contains($value, ':') || str_contains($value, '..')) {
            return false;
        }

        return preg_match('#^/?[A-Za-z0-9._-]+(?:/[A-Za-z0-9._-]+)+$#', $value) === 1;
    }
}
