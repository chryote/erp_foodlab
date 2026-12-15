<?php

namespace App\Modules\CMO\Requests;

use App\Enums\PaymentInvoiceStatus;
use App\Enums\PaymentType;
use App\Models\DefaultPackage;
use App\Models\KabupatenKota;
use App\Models\Kecamatan;
use App\Models\Kelurahan;
use App\Models\Mitra;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketContract;
use App\Models\PaymentPacketInvoice;
use App\Modules\CMO\Actions\SyncMitraFromPaymentPacketAction;
use App\Support\InputNormalizer;
use App\Support\WriteGuard;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveMitraRequest extends FormRequest
{
    /**
     * @var list<string>
     */
    private const TEXT_FIELDS = [
        'payment_type',
        'nik',
        'name',
        'jenis_kelamin',
        'phone_number',
        'send_address',
        'company_owner_id',
        'payment_packet_id',
        'default_package_id',
        'provinsi_id',
        'kabupaten_kota_id',
        'kecamatan_id',
        'kelurahan_id',
    ];

    /**
     * @var list<string>
     */
    private const NULLABLE_TEXT_FIELDS = [
        'mitra_code',
        'payment_packet_invoice_id',
        'payment_packet_contract_id',
        'email',
        'wa_number',
        'latitude_longitude',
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

        if (array_key_exists('mitra_code', $normalized) && $normalized['mitra_code'] !== null) {
            $normalized['mitra_code'] = strtoupper($normalized['mitra_code']);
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
                'sometimes',
                'required',
                'integer',
                Rule::exists('default_packages', 'id')->whereNull('deleted_at'),
            ],
            'payment_packet_invoice_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('payment_packet_invoices', 'id')->whereNull('deleted_at'),
            ],
            'payment_packet_contract_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('payment_packet_contracts', 'id')->whereNull('deleted_at'),
            ],
            'mitra_code' => ['sometimes', 'nullable', 'string', 'max:50'],
            'payment_type' => [
                'sometimes',
                'required',
                Rule::in(SyncMitraFromPaymentPacketAction::QUALIFIED_PAYMENT_TYPES),
            ],
            'is_reorder' => ['sometimes', 'boolean'],
            'nik' => ['sometimes', 'required', 'string', 'digits:16'],
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'jenis_kelamin' => ['sometimes', 'required', 'string', Rule::in(['Laki-laki', 'Perempuan'])],
            'email' => ['sometimes', 'nullable', 'email', 'max:150'],
            'phone_number' => ['sometimes', 'required', 'string', 'max:30'],
            'wa_number' => ['sometimes', 'nullable', 'string', 'max:30'],
            'send_address' => ['sometimes', 'required', 'string'],
            'provinsi_id' => [
                'sometimes',
                'required',
                'integer',
                Rule::exists('provinsi', 'id')->whereNull('deleted_at'),
            ],
            'kabupaten_kota_id' => [
                'sometimes',
                'required',
                'integer',
                Rule::exists('kabupaten_kotas', 'id')->whereNull('deleted_at'),
            ],
            'kecamatan_id' => [
                'sometimes',
                'required',
                'integer',
                Rule::exists('kecamatans', 'id')->whereNull('deleted_at'),
            ],
            'kelurahan_id' => [
                'sometimes',
                'required',
                'integer',
                Rule::exists('kelurahans', 'id')->whereNull('deleted_at'),
            ],
            'latitude_longitude' => [
                'sometimes',
                'nullable',
                'string',
                'max:100',
                'regex:/^-?\d{1,2}\.\d+,\s*-?\d{1,3}\.\d+$/',
            ],
            'paid_at' => ['sometimes', 'nullable', 'date'],
            'contract_signed_at' => ['sometimes', 'nullable', 'date'],
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                /** @var Mitra|null $mitra */
                $mitra = $this->route('mitra');
                $ignoreId = $mitra?->getKey();

                if ($this->exists('company_owner_id') && $this->input('company_owner_id') === null) {
                    $validator->errors()->add('company_owner_id', 'Perusahaan pemilik wajib dipilih.');

                    return;
                }

                $effectivePacketId = $this->filled('payment_packet_id')
                    ? (int) $this->input('payment_packet_id')
                    : ($mitra?->payment_packet_id !== null ? (int) $mitra->payment_packet_id : null);

                $packet = null;
                if ($effectivePacketId !== null && ! $validator->errors()->has('payment_packet_id')) {
                    if (WriteGuard::existsCaseInsensitive(
                        Mitra::query(),
                        'payment_packet_id',
                        (string) $effectivePacketId,
                        [],
                        $ignoreId
                    )) {
                        $validator->errors()->add(
                            'payment_packet_id',
                            'Paket pembayaran ini sudah terdaftar sebagai mitra aktif.'
                        );
                    }

                    $packet = PaymentPacket::query()
                        ->whereNull('deleted_at')
                        ->find($effectivePacketId);

                    if ($packet !== null) {
                        if ($packet->is_reorder) {
                            $validator->errors()->add(
                                'payment_packet_id',
                                'Mitra hanya dapat dibuat dari paket pembayaran baru (bukan reorder).'
                            );
                        }

                        $packetType = $packet->payment_type instanceof PaymentType
                            ? $packet->payment_type->value
                            : (string) $packet->payment_type;

                        if (! in_array($packetType, SyncMitraFromPaymentPacketAction::QUALIFIED_PAYMENT_TYPES, true)) {
                            $validator->errors()->add(
                                'payment_packet_id',
                                'Mitra hanya dapat dibuat dari paket pembayaran Pelunasan atau Langsung Lunas.'
                            );
                        }

                        $hasPaidInvoice = PaymentPacketInvoice::query()
                            ->where('payment_packet_id', $packet->getKey())
                            ->where('payment_status', PaymentInvoiceStatus::Paid->value)
                            ->whereNull('deleted_at')
                            ->exists();

                        if (! $hasPaidInvoice) {
                            $validator->errors()->add(
                                'payment_packet_id',
                                'Paket pembayaran belum memiliki invoice yang berstatus lunas.'
                            );
                        }

                        $hasSignedContract = PaymentPacketContract::query()
                            ->where('payment_packet_id', $packet->getKey())
                            ->where('is_signed', true)
                            ->whereNull('deleted_at')
                            ->exists();

                        if (! $hasSignedContract) {
                            $validator->errors()->add(
                                'payment_packet_id',
                                'Kontrak paket pembayaran belum ditandatangani.'
                            );
                        }
                    }
                }

                if ($this->has('is_reorder') && filter_var($this->input('is_reorder'), FILTER_VALIDATE_BOOLEAN)) {
                    $validator->errors()->add(
                        'is_reorder',
                        'Mitra hanya berlaku untuk transaksi baru (non-reorder).'
                    );
                }

                $effectiveMitraCode = $this->filled('mitra_code')
                    ? strtoupper(InputNormalizer::text((string) $this->input('mitra_code')) ?? '')
                    : null;

                if (
                    $effectiveMitraCode !== null
                    && ! $validator->errors()->has('mitra_code')
                    && WriteGuard::existsCaseInsensitive(
                        Mitra::query(),
                        'mitra_code',
                        $effectiveMitraCode,
                        [],
                        $ignoreId
                    )
                ) {
                    $validator->errors()->add('mitra_code', 'Kode mitra sudah digunakan oleh mitra aktif lain.');
                }

                $effectiveOwnerId = $packet !== null
                    ? (int) $packet->company_owner_id
                    : ($mitra?->company_owner_id !== null ? (int) $mitra->company_owner_id : null);

                if (
                    $this->filled('company_owner_id')
                    && $effectiveOwnerId !== null
                    && (int) $this->input('company_owner_id') !== $effectiveOwnerId
                ) {
                    $validator->errors()->add(
                        'company_owner_id',
                        'Perusahaan pemilik harus sesuai dengan paket pembayaran yang dipilih.'
                    );
                }

                $effectivePackageId = $this->filled('default_package_id')
                    ? (int) $this->input('default_package_id')
                    : ($mitra?->default_package_id !== null
                        ? (int) $mitra->default_package_id
                        : ($packet?->default_package_id !== null ? (int) $packet->default_package_id : null));

                if (
                    $effectiveOwnerId !== null
                    && $effectivePackageId !== null
                    && ! $validator->errors()->hasAny(['company_owner_id', 'default_package_id'])
                ) {
                    $defaultPackage = DefaultPackage::query()
                        ->whereNull('deleted_at')
                        ->find($effectivePackageId);

                    if (
                        $defaultPackage !== null
                        && $defaultPackage->company_owner_id !== null
                        && (int) $defaultPackage->company_owner_id !== $effectiveOwnerId
                    ) {
                        $validator->errors()->add(
                            'default_package_id',
                            'Paket default tidak sesuai dengan perusahaan pemilik yang dipilih.'
                        );
                    }
                }

                $effectiveProvinsiId = $this->filled('provinsi_id')
                    ? (int) $this->input('provinsi_id')
                    : ($mitra?->provinsi_id !== null
                        ? (int) $mitra->provinsi_id
                        : ($packet?->provinsi_id !== null ? (int) $packet->provinsi_id : null));

                $effectiveKabupatenId = $this->filled('kabupaten_kota_id')
                    ? (int) $this->input('kabupaten_kota_id')
                    : ($mitra?->kabupaten_kota_id !== null
                        ? (int) $mitra->kabupaten_kota_id
                        : ($packet?->kabupaten_kota_id !== null ? (int) $packet->kabupaten_kota_id : null));

                $effectiveKecamatanId = $this->filled('kecamatan_id')
                    ? (int) $this->input('kecamatan_id')
                    : ($mitra?->kecamatan_id !== null
                        ? (int) $mitra->kecamatan_id
                        : ($packet?->kecamatan_id !== null ? (int) $packet->kecamatan_id : null));

                $effectiveKelurahanId = $this->filled('kelurahan_id')
                    ? (int) $this->input('kelurahan_id')
                    : ($mitra?->kelurahan_id !== null
                        ? (int) $mitra->kelurahan_id
                        : ($packet?->kelurahan_id !== null ? (int) $packet->kelurahan_id : null));

                if (
                    $effectiveProvinsiId !== null
                    && $effectiveKabupatenId !== null
                    && ! $validator->errors()->hasAny(['provinsi_id', 'kabupaten_kota_id'])
                ) {
                    $kabupaten = KabupatenKota::query()
                        ->whereNull('deleted_at')
                        ->find($effectiveKabupatenId);

                    if ($kabupaten !== null && (int) $kabupaten->provinsi_id !== $effectiveProvinsiId) {
                        $validator->errors()->add(
                            'kabupaten_kota_id',
                            'Kabupaten/Kota yang dipilih tidak berada di bawah Provinsi tersebut.'
                        );
                    }
                }

                if (
                    $effectiveKabupatenId !== null
                    && $effectiveKecamatanId !== null
                    && ! $validator->errors()->hasAny(['kabupaten_kota_id', 'kecamatan_id'])
                ) {
                    $kecamatan = Kecamatan::query()
                        ->whereNull('deleted_at')
                        ->find($effectiveKecamatanId);

                    if ($kecamatan !== null && (int) $kecamatan->kabupaten_kota_id !== $effectiveKabupatenId) {
                        $validator->errors()->add(
                            'kecamatan_id',
                            'Kecamatan yang dipilih tidak berada di bawah Kabupaten/Kota tersebut.'
                        );
                    }
                }

                if (
                    $effectiveKecamatanId !== null
                    && $effectiveKelurahanId !== null
                    && ! $validator->errors()->hasAny(['kecamatan_id', 'kelurahan_id'])
                ) {
                    $kelurahan = Kelurahan::query()
                        ->whereNull('deleted_at')
                        ->find($effectiveKelurahanId);

                    if ($kelurahan !== null && (int) $kelurahan->kecamatan_id !== $effectiveKecamatanId) {
                        $validator->errors()->add(
                            'kelurahan_id',
                            'Kelurahan/Desa yang dipilih tidak berada di bawah Kecamatan tersebut.'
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

        foreach ([
            'company_owner_id',
            'payment_packet_id',
            'default_package_id',
            'payment_packet_invoice_id',
            'payment_packet_contract_id',
            'provinsi_id',
            'kabupaten_kota_id',
            'kecamatan_id',
            'kelurahan_id',
        ] as $intField) {
            if (array_key_exists($intField, $validated) && $validated[$intField] !== null) {
                $validated[$intField] = (int) $validated[$intField];
            }
        }

        if (array_key_exists('is_reorder', $validated)) {
            $validated['is_reorder'] = filter_var($validated['is_reorder'], FILTER_VALIDATE_BOOLEAN);
        }

        foreach (['nik', 'name', 'jenis_kelamin', 'phone_number', 'send_address'] as $textField) {
            if (array_key_exists($textField, $validated)) {
                $validated[$textField] = InputNormalizer::text((string) $validated[$textField]) ?? '';
            }
        }

        if (array_key_exists('mitra_code', $validated)) {
            $normalizedCode = $validated['mitra_code'] !== null
                ? InputNormalizer::nullableText((string) $validated['mitra_code'])
                : null;
            $validated['mitra_code'] = $normalizedCode !== null ? strtoupper($normalizedCode) : null;
        }

        foreach (['email', 'wa_number', 'latitude_longitude'] as $nullableTextField) {
            if (array_key_exists($nullableTextField, $validated)) {
                $normalizedValue = $validated[$nullableTextField] !== null
                    ? InputNormalizer::nullableText((string) $validated[$nullableTextField])
                    : null;

                $validated[$nullableTextField] = $nullableTextField === 'email' && $normalizedValue !== null
                    ? mb_strtolower($normalizedValue)
                    : $normalizedValue;
            }
        }

        return $validated;
    }
}
