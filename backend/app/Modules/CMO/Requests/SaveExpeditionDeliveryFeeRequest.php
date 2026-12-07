<?php

namespace App\Modules\CMO\Requests;

use App\Models\ExpeditionDeliveryFee;
use App\Models\KabupatenKota;
use App\Support\InputNormalizer;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveExpeditionDeliveryFeeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $normalized = [];

        foreach (['expedition_id', 'provinsi_id', 'min_weight', 'delivery_fee'] as $field) {
            if ($this->has($field) && is_string($this->input($field))) {
                $normalized[$field] = InputNormalizer::text($this->input($field));
            }
        }

        foreach (['kabupaten_kota_id', 'max_weight', 'estimasi'] as $nullableField) {
            if ($this->has($nullableField) && is_string($this->input($nullableField))) {
                $normalized[$nullableField] = InputNormalizer::nullableText($this->input($nullableField));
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
            'expedition_id' => [
                ...$presence,
                'integer',
                Rule::exists('expeditions', 'id')->whereNull('deleted_at'),
            ],
            'provinsi_id' => [
                ...$presence,
                'integer',
                Rule::exists('provinsi', 'id')->whereNull('deleted_at'),
            ],
            'kabupaten_kota_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('kabupaten_kotas', 'id')->whereNull('deleted_at'),
            ],
            'min_weight' => [
                ...$presence,
                'numeric',
                'min:0',
                'max:99999999.99',
                'decimal:0,2',
            ],
            'max_weight' => [
                'sometimes',
                'nullable',
                'numeric',
                'min:0',
                'max:99999999.99',
                'decimal:0,2',
            ],
            'delivery_fee' => [
                ...$presence,
                'numeric',
                'min:0',
                'max:9999999999999999.99',
                'decimal:0,2',
            ],
            'estimasi' => [
                'sometimes',
                'nullable',
                'string',
                'max:50',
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
                if ($validator->errors()->hasAny([
                    'expedition_id',
                    'provinsi_id',
                    'kabupaten_kota_id',
                    'min_weight',
                    'max_weight',
                ])) {
                    return;
                }

                /** @var ExpeditionDeliveryFee|null $routeFee */
                $routeFee = $this->route('expeditionDeliveryFee');

                $effectiveExpeditionId = $this->has('expedition_id')
                    ? (int) $this->input('expedition_id')
                    : (int) ($routeFee?->expedition_id ?? 0);

                $effectiveProvinsiId = $this->has('provinsi_id')
                    ? (int) $this->input('provinsi_id')
                    : (int) ($routeFee?->provinsi_id ?? 0);

                $effectiveKabupatenId = $this->has('kabupaten_kota_id')
                    ? ($this->input('kabupaten_kota_id') !== null ? (int) $this->input('kabupaten_kota_id') : null)
                    : ($routeFee?->kabupaten_kota_id !== null ? (int) $routeFee->kabupaten_kota_id : null);

                $effectiveMinWeight = $this->has('min_weight')
                    ? round((float) $this->input('min_weight'), 2)
                    : round((float) ($routeFee?->min_weight ?? 0), 2);

                $effectiveMaxWeight = $this->has('max_weight')
                    ? ($this->input('max_weight') !== null ? round((float) $this->input('max_weight'), 2) : null)
                    : ($routeFee?->max_weight !== null ? round((float) $routeFee->max_weight, 2) : null);

                if ($effectiveMaxWeight !== null && $effectiveMaxWeight <= $effectiveMinWeight) {
                    $validator->errors()->add('max_weight', 'Berat maksimal harus lebih besar dari berat minimal.');

                    return;
                }

                if ($effectiveKabupatenId !== null) {
                    $kabupaten = KabupatenKota::query()
                        ->whereNull('deleted_at')
                        ->find($effectiveKabupatenId);

                    if ($kabupaten === null || (int) $kabupaten->provinsi_id !== $effectiveProvinsiId) {
                        $validator->errors()->add(
                            'kabupaten_kota_id',
                            'Kabupaten/Kota yang dipilih tidak berada di bawah Provinsi tersebut.'
                        );

                        return;
                    }
                }

                if ($effectiveExpeditionId > 0 && $effectiveProvinsiId > 0) {
                    $duplicateQuery = ExpeditionDeliveryFee::query()
                        ->whereNull('deleted_at')
                        ->where('expedition_id', $effectiveExpeditionId)
                        ->where('provinsi_id', $effectiveProvinsiId)
                        ->where('min_weight', $effectiveMinWeight);

                    if ($effectiveKabupatenId === null) {
                        $duplicateQuery->whereNull('kabupaten_kota_id');
                    } else {
                        $duplicateQuery->where('kabupaten_kota_id', $effectiveKabupatenId);
                    }

                    if ($effectiveMaxWeight === null) {
                        $duplicateQuery->whereNull('max_weight');
                    } else {
                        $duplicateQuery->where('max_weight', $effectiveMaxWeight);
                    }

                    if ($routeFee instanceof ExpeditionDeliveryFee) {
                        $duplicateQuery->whereKeyNot($routeFee->getKey());
                    }

                    if ($duplicateQuery->exists()) {
                        $validator->errors()->add(
                            'min_weight',
                            'Tarif ongkir untuk ekspedisi, wilayah, dan rentang berat tersebut sudah terdaftar.'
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

        foreach (['expedition_id', 'provinsi_id'] as $intField) {
            if (array_key_exists($intField, $validated)) {
                $validated[$intField] = (int) $validated[$intField];
            }
        }

        if (array_key_exists('kabupaten_kota_id', $validated)) {
            $validated['kabupaten_kota_id'] = $validated['kabupaten_kota_id'] !== null
                ? (int) $validated['kabupaten_kota_id']
                : null;
        }

        if (array_key_exists('min_weight', $validated)) {
            $validated['min_weight'] = round((float) $validated['min_weight'], 2);
        }

        if (array_key_exists('max_weight', $validated)) {
            $validated['max_weight'] = $validated['max_weight'] !== null
                ? round((float) $validated['max_weight'], 2)
                : null;
        }

        if (array_key_exists('delivery_fee', $validated)) {
            $validated['delivery_fee'] = round((float) $validated['delivery_fee'], 2);
        }

        if (array_key_exists('estimasi', $validated)) {
            $validated['estimasi'] = $validated['estimasi'] !== null
                ? InputNormalizer::nullableText((string) $validated['estimasi'])
                : null;
        }

        return $validated;
    }
}
