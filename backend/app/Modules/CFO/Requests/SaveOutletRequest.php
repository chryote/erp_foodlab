<?php

namespace App\Modules\CFO\Requests;

use App\Models\Outlet;
use App\Support\InputNormalizer;
use App\Support\WriteGuard;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveOutletRequest extends FormRequest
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

        if ($this->has('code') && is_string($this->input('code'))) {
            $code = InputNormalizer::nullableText($this->input('code'));
            $normalized['code'] = $code !== null ? strtoupper($code) : null;
        }

        if ($this->has('address') && is_string($this->input('address'))) {
            $normalized['address'] = InputNormalizer::nullableText($this->input('address'));
        }

        if ($this->has('area') && is_string($this->input('area'))) {
            $normalized['area'] = InputNormalizer::nullableText($this->input('area'));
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
        $requiredRule = $this->isMethod('PATCH') ? ['sometimes', 'required'] : ['required'];

        return [
            'company_id' => [
                ...$requiredRule,
                'integer',
                Rule::exists('companies', 'id')->whereNull('deleted_at'),
            ],
            'brand_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('brands', 'id')->whereNull('deleted_at'),
            ],
            'code' => ['sometimes', 'nullable', 'string', 'max:50'],
            'name' => [...$requiredRule, 'string', 'max:150'],
            'address' => ['sometimes', 'nullable', 'string', 'max:255'],
            'area' => ['sometimes', 'nullable', 'string', 'max:100'],
            'city_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('kabupaten_kotas', 'id')->whereNull('deleted_at'),
            ],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->hasAny(['name', 'code'])) {
                    return;
                }

                /** @var Outlet|null $routeOutlet */
                $routeOutlet = $this->route('outlet');
                $effectiveName = $this->has('name')
                    ? InputNormalizer::text((string) $this->input('name'))
                    : $routeOutlet?->name;

                if ($effectiveName !== null && $effectiveName !== '') {
                    if (WriteGuard::existsCaseInsensitive(
                        Outlet::query(),
                        'name',
                        $effectiveName,
                        [],
                        $routeOutlet?->getKey()
                    )) {
                        $validator->errors()->add(
                            'name',
                            'Outlet dengan nama yang sama sudah terdaftar.'
                        );
                    }
                }

                $effectiveCode = $this->has('code')
                    ? InputNormalizer::nullableText((string) $this->input('code'))
                    : $routeOutlet?->code;

                if ($effectiveCode !== null && $effectiveCode !== '') {
                    if (WriteGuard::existsCaseInsensitive(
                        Outlet::query(),
                        'code',
                        strtoupper($effectiveCode),
                        [],
                        $routeOutlet?->getKey()
                    )) {
                        $validator->errors()->add(
                            'code',
                            'Kode outlet sudah digunakan oleh outlet lain.'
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
        /** @var Outlet|null $routeOutlet */
        $routeOutlet = $this->route('outlet');

        if (array_key_exists('company_id', $validated)) {
            $validated['company_id'] = (int) $validated['company_id'];
        }

        if (array_key_exists('brand_id', $validated)) {
            $validated['brand_id'] = $validated['brand_id'] !== null
                ? (int) $validated['brand_id']
                : null;
        }

        if (array_key_exists('name', $validated)) {
            $validated['name'] = InputNormalizer::text((string) $validated['name']);
        }

        if (array_key_exists('code', $validated)) {
            $code = $validated['code'] !== null
                ? InputNormalizer::nullableText((string) $validated['code'])
                : null;
            $validated['code'] = $code !== null ? strtoupper($code) : null;
        }

        if (array_key_exists('address', $validated)) {
            $validated['address'] = $validated['address'] !== null
                ? InputNormalizer::nullableText((string) $validated['address'])
                : null;
        }

        if (array_key_exists('area', $validated)) {
            $validated['area'] = $validated['area'] !== null
                ? InputNormalizer::nullableText((string) $validated['area'])
                : null;
        }

        if (array_key_exists('city_id', $validated)) {
            $validated['city_id'] = $validated['city_id'] !== null
                ? (int) $validated['city_id']
                : null;
        }

        if (array_key_exists('is_active', $validated)) {
            $validated['is_active'] = (bool) $validated['is_active'];
        } elseif (! $isPatch && ! ($routeOutlet instanceof Outlet)) {
            $validated['is_active'] = true;
        }

        return $validated;
    }
}
