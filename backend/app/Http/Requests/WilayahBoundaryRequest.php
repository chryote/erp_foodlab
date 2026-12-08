<?php

namespace App\Http\Requests;

use App\Enums\WilayahLevel;
use App\Support\InputNormalizer;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class WilayahBoundaryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'level' => InputNormalizer::text($this->input('level')),
            'code' => InputNormalizer::nullableText($this->input('code')),
            'parent_code' => InputNormalizer::nullableText($this->input('parent_code')),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $isCollectionRoute = $this->routeIs('api.wilayah.boundaries');

        return [
            'level' => ['required', 'string', Rule::enum(WilayahLevel::class)],
            'code' => [
                $isCollectionRoute ? 'nullable' : 'required',
                'string',
                'max:24',
                'regex:/^[0-9]+(?:\.[0-9]+){0,3}$/',
            ],
            'parent_code' => [
                $isCollectionRoute && $this->input('level') !== WilayahLevel::Provinsi->value
                    ? 'required'
                    : 'nullable',
                'string',
                'max:24',
                'regex:/^[0-9]+(?:\.[0-9]+){0,2}$/',
            ],
        ];
    }

    public function level(): WilayahLevel
    {
        return WilayahLevel::from((string) $this->validated('level'));
    }

    public function regionCode(): ?string
    {
        $code = $this->validated('code');

        return is_string($code) && $code !== '' ? $code : null;
    }

    public function parentCode(): ?string
    {
        $parentCode = $this->validated('parent_code');

        return is_string($parentCode) && $parentCode !== '' ? $parentCode : null;
    }
}
