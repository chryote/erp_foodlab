<?php

namespace App\Modules\CMO\Requests;

use App\Enums\PaymentType;
use App\Models\DefaultPackage;
use App\Models\Expedition;
use App\Models\KabupatenKota;
use App\Models\Kecamatan;
use App\Models\Kelurahan;
use App\Models\PaymentPacket;
use App\Support\CompanyOwnerScope;
use App\Support\InputNormalizer;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SavePaymentPacketRequest extends FormRequest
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
        'expedition_id',
        'email',
        'wa_number',
        'outlet_address',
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
            'default_package_id' => [
                ...$presence,
                'integer',
                Rule::exists('default_packages', 'id')->whereNull('deleted_at'),
            ],
            'expedition_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('expeditions', 'id')->whereNull('deleted_at'),
            ],
            'payment_type' => [...$presence, Rule::enum(PaymentType::class)],
            'is_reorder' => ['sometimes', 'boolean'],
            'nik' => [...$presence, 'string', 'digits:16'],
            'name' => [...$presence, 'string', 'max:150'],
            'jenis_kelamin' => [...$presence, 'string', Rule::in(['Laki-laki', 'Perempuan'])],
            'email' => ['sometimes', 'nullable', 'email', 'max:150'],
            'phone_number' => [...$presence, 'string', 'max:30'],
            'wa_number' => ['sometimes', 'nullable', 'string', 'max:30'],
            'send_address' => [...$presence, 'string'],
            'outlet_address' => ['sometimes', 'nullable', 'string'],
            'provinsi_id' => [
                ...$presence,
                'integer',
                Rule::exists('provinsi', 'id')->whereNull('deleted_at'),
            ],
            'kabupaten_kota_id' => [
                ...$presence,
                'integer',
                Rule::exists('kabupaten_kotas', 'id')->whereNull('deleted_at'),
            ],
            'kecamatan_id' => [
                ...$presence,
                'integer',
                Rule::exists('kecamatans', 'id')->whereNull('deleted_at'),
            ],
            'kelurahan_id' => [
                ...$presence,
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
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                /** @var PaymentPacket|null $paymentPacket */
                $paymentPacket = $this->route('paymentPacket');

                if ($this->exists('company_owner_id') && $this->input('company_owner_id') === null) {
                    $validator->errors()->add('company_owner_id', 'Perusahaan pemilik wajib dipilih.');

                    return;
                }

                $companyOwnerId = CompanyOwnerScope::resolveForRequest($this, $paymentPacket);
                if ($companyOwnerId === null && ! $validator->errors()->has('company_owner_id')) {
                    $validator->errors()->add('company_owner_id', 'Perusahaan pemilik wajib dipilih.');
                }

                if ($companyOwnerId !== null && ! $validator->errors()->hasAny(['company_owner_id', 'default_package_id'])) {
                    $effectivePackageId = $this->filled('default_package_id')
                        ? (int) $this->input('default_package_id')
                        : ($paymentPacket?->default_package_id !== null ? (int) $paymentPacket->default_package_id : null);

                    if ($effectivePackageId !== null) {
                        $defaultPackage = DefaultPackage::query()
                            ->whereNull('deleted_at')
                            ->find($effectivePackageId);

                        if (
                            $defaultPackage !== null
                            && $defaultPackage->company_owner_id !== null
                            && (int) $defaultPackage->company_owner_id !== $companyOwnerId
                        ) {
                            $validator->errors()->add(
                                'default_package_id',
                                'Paket default tidak sesuai dengan perusahaan pemilik yang dipilih.'
                            );
                        }
                    }
                }

                if ($companyOwnerId !== null && ! $validator->errors()->hasAny(['company_owner_id', 'expedition_id'])) {
                    $effectiveExpeditionId = $this->exists('expedition_id')
                        ? ($this->input('expedition_id') !== null ? (int) $this->input('expedition_id') : null)
                        : ($paymentPacket?->expedition_id !== null ? (int) $paymentPacket->expedition_id : null);

                    if ($effectiveExpeditionId !== null) {
                        $expedition = Expedition::query()
                            ->whereNull('deleted_at')
                            ->find($effectiveExpeditionId);

                        if (
                            $expedition !== null
                            && $expedition->company_owner_id !== null
                            && (int) $expedition->company_owner_id !== $companyOwnerId
                        ) {
                            $validator->errors()->add(
                                'expedition_id',
                                'Ekspedisi tidak sesuai dengan perusahaan pemilik yang dipilih.'
                            );
                        }
                    }
                }

                $effectiveProvinsiId = $this->filled('provinsi_id')
                    ? (int) $this->input('provinsi_id')
                    : ($paymentPacket?->provinsi_id !== null ? (int) $paymentPacket->provinsi_id : null);

                $effectiveKabupatenId = $this->filled('kabupaten_kota_id')
                    ? (int) $this->input('kabupaten_kota_id')
                    : ($paymentPacket?->kabupaten_kota_id !== null ? (int) $paymentPacket->kabupaten_kota_id : null);

                $effectiveKecamatanId = $this->filled('kecamatan_id')
                    ? (int) $this->input('kecamatan_id')
                    : ($paymentPacket?->kecamatan_id !== null ? (int) $paymentPacket->kecamatan_id : null);

                $effectiveKelurahanId = $this->filled('kelurahan_id')
                    ? (int) $this->input('kelurahan_id')
                    : ($paymentPacket?->kelurahan_id !== null ? (int) $paymentPacket->kelurahan_id : null);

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
        $isPatch = $this->isMethod('PATCH');
        /** @var PaymentPacket|null $paymentPacket */
        $paymentPacket = $this->route('paymentPacket');

        $companyOwnerId = CompanyOwnerScope::resolveForRequest($this, $paymentPacket);
        if ($companyOwnerId !== null && (! $isPatch || array_key_exists('company_owner_id', $validated))) {
            $validated['company_owner_id'] = $companyOwnerId;
        }

        foreach (['company_owner_id', 'default_package_id', 'provinsi_id', 'kabupaten_kota_id', 'kecamatan_id', 'kelurahan_id'] as $intField) {
            if (array_key_exists($intField, $validated) && $validated[$intField] !== null) {
                $validated[$intField] = (int) $validated[$intField];
            }
        }

        if (array_key_exists('expedition_id', $validated)) {
            $validated['expedition_id'] = $validated['expedition_id'] !== null
                ? (int) $validated['expedition_id']
                : null;
        }

        if (array_key_exists('is_reorder', $validated)) {
            $validated['is_reorder'] = filter_var($validated['is_reorder'], FILTER_VALIDATE_BOOLEAN);
        } elseif ($this->isMethod('POST')) {
            $validated['is_reorder'] = false;
        }

        foreach (['nik', 'name', 'jenis_kelamin', 'phone_number', 'send_address'] as $textField) {
            if (array_key_exists($textField, $validated)) {
                $validated[$textField] = InputNormalizer::text((string) $validated[$textField]) ?? '';
            }
        }

        foreach (['email', 'wa_number', 'outlet_address', 'latitude_longitude'] as $nullableTextField) {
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
