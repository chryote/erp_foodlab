<?php

namespace App\Modules\CHO\Requests;

use App\Models\KabupatenKota;
use App\Support\InputNormalizer;
use App\Support\WriteGuard;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveKabupatenKotaRequest extends FormRequest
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
            'provinsi_id' => [
                ...$presence,
                'integer',
                Rule::exists('provinsi', 'id')->whereNull('deleted_at'),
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
                if ($validator->errors()->hasAny(['provinsi_id', 'name'])) {
                    return;
                }

                /** @var KabupatenKota|null $kabupatenKota */
                $kabupatenKota = $this->route('kabupatenKota');
                $effectiveProvinsiId = $this->filled('provinsi_id')
                    ? (int) $this->input('provinsi_id')
                    : (int) ($kabupatenKota?->provinsi_id ?? 0);
                $effectiveName = $this->has('name')
                    ? InputNormalizer::text((string) $this->input('name'))
                    : $kabupatenKota?->name;

                if ($effectiveProvinsiId <= 0 || $effectiveName === null || $effectiveName === '') {
                    return;
                }

                if (WriteGuard::existsCaseInsensitive(
                    KabupatenKota::query(),
                    'name',
                    $effectiveName,
                    ['provinsi_id' => $effectiveProvinsiId],
                    $kabupatenKota?->getKey()
                )) {
                    $validator->errors()->add('name', 'Kabupaten/Kota dengan nama yang sama sudah terdaftar pada provinsi ini.');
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

        if (array_key_exists('provinsi_id', $validated)) {
            $validated['provinsi_id'] = (int) $validated['provinsi_id'];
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
