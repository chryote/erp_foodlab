<?php

namespace App\Modules\CHO\Requests;

use App\Models\Kecamatan;
use App\Support\InputNormalizer;
use App\Support\WriteGuard;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveKecamatanRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $normalized = [];

        if ($this->has('name') && is_string($this->input('name'))) {
            $normalized['name'] = InputNormalizer::text($this->input('name'));
        }

        if ($this->has('shorthand') && ($this->input('shorthand') === null || is_string($this->input('shorthand')))) {
            $normalized['shorthand'] = $this->input('shorthand') !== null
                ? InputNormalizer::nullableText((string) $this->input('shorthand'))
                : null;
        }

        if ($this->has('sum_population') && $this->input('sum_population') === '') {
            $normalized['sum_population'] = null;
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
            'kabupaten_kota_id' => [
                ...$presence,
                'integer',
                Rule::exists('kabupaten_kotas', 'id')->whereNull('deleted_at'),
            ],
            'name' => [...$presence, 'string', 'max:100'],
            'shorthand' => ['sometimes', 'nullable', 'string', 'max:50'],
            'sum_population' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:999999999999'],
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->hasAny(['kabupaten_kota_id', 'name'])) {
                    return;
                }

                /** @var Kecamatan|null $kecamatan */
                $kecamatan = $this->route('kecamatan');
                $effectiveKabupatenId = $this->filled('kabupaten_kota_id')
                    ? (int) $this->input('kabupaten_kota_id')
                    : (int) ($kecamatan?->kabupaten_kota_id ?? 0);
                $effectiveName = $this->has('name')
                    ? InputNormalizer::text((string) $this->input('name'))
                    : $kecamatan?->name;

                if ($effectiveKabupatenId <= 0 || $effectiveName === null || $effectiveName === '') {
                    return;
                }

                if (WriteGuard::existsCaseInsensitive(
                    Kecamatan::query(),
                    'name',
                    $effectiveName,
                    ['kabupaten_kota_id' => $effectiveKabupatenId],
                    $kecamatan?->getKey()
                )) {
                    $validator->errors()->add('name', 'Kecamatan dengan nama yang sama sudah terdaftar pada kabupaten/kota ini.');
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

        if (array_key_exists('kabupaten_kota_id', $validated)) {
            $validated['kabupaten_kota_id'] = (int) $validated['kabupaten_kota_id'];
        }

        if (array_key_exists('name', $validated)) {
            $validated['name'] = InputNormalizer::text((string) $validated['name']);
        }

        if (array_key_exists('shorthand', $validated)) {
            $validated['shorthand'] = $validated['shorthand'] !== null
                ? InputNormalizer::nullableText((string) $validated['shorthand'])
                : null;
        }

        if (array_key_exists('sum_population', $validated)) {
            $validated['sum_population'] = $validated['sum_population'] !== null
                ? (int) $validated['sum_population']
                : null;
        }

        return $validated;
    }
}
