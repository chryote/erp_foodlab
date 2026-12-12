<?php

namespace App\Modules\CHO\Requests;

use App\Enums\IslandGroup;
use App\Models\Provinsi;
use App\Support\InputNormalizer;
use App\Support\WriteGuard;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveProvinsiRequest extends FormRequest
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

        if ($this->has('island_group') && ($this->input('island_group') === null || is_string($this->input('island_group')))) {
            $rawIsland = $this->input('island_group');
            $trimmedIsland = $rawIsland !== null ? trim($rawIsland) : '';
            $normalized['island_group'] = $trimmedIsland === '' ? null : mb_strtolower($trimmedIsland);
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
            'name' => [...$presence, 'string', 'max:100'],
            'shorthand' => ['sometimes', 'nullable', 'string', 'max:50'],
            'island_group' => ['sometimes', 'nullable', Rule::enum(IslandGroup::class)],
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
                if ($validator->errors()->has('name')) {
                    return;
                }

                /** @var Provinsi|null $provinsi */
                $provinsi = $this->route('provinsi');
                $effectiveName = $this->has('name')
                    ? InputNormalizer::text((string) $this->input('name'))
                    : $provinsi?->name;

                if ($effectiveName === null || $effectiveName === '') {
                    return;
                }

                if (WriteGuard::existsCaseInsensitive(
                    Provinsi::query(),
                    'name',
                    $effectiveName,
                    [],
                    $provinsi?->getKey()
                )) {
                    $validator->errors()->add('name', 'Provinsi dengan nama yang sama sudah terdaftar.');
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

        if (array_key_exists('name', $validated)) {
            $validated['name'] = InputNormalizer::text((string) $validated['name']);
        }

        if (array_key_exists('shorthand', $validated)) {
            $validated['shorthand'] = $validated['shorthand'] !== null
                ? InputNormalizer::nullableText((string) $validated['shorthand'])
                : null;
        }

        if (array_key_exists('island_group', $validated)) {
            $validated['island_group'] = $validated['island_group'] !== null
                ? (string) $validated['island_group']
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
