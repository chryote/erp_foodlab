<?php

namespace App\Modules\CMO\Requests;

use App\Models\CompetitorPlace;
use App\Support\InputNormalizer;
use App\Support\WriteGuard;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveCompetitorPlaceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $normalized = [];

        foreach ([
            'google_place_id',
            'name',
            'address',
            'business_status',
            'price_level',
            'plus_code',
            'maps_url',
            'provinsi_name',
            'kabupaten_name',
            'kecamatan_name',
            'kelurahan_name',
        ] as $field) {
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
            'competitor_id' => [
                ...$presence,
                'integer',
                Rule::exists('competitors', 'id')->whereNull('deleted_at'),
            ],
            'google_place_id' => [...$presence, 'string', 'max:255'],
            'name' => [...$presence, 'string', 'max:255'],
            'address' => ['sometimes', 'nullable', 'string', 'max:500'],
            'latitude' => ['sometimes', 'nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['sometimes', 'nullable', 'numeric', 'between:-180,180'],
            'rating' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:5'],
            'user_ratings_total' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'business_status' => ['sometimes', 'nullable', 'string', 'max:64'],
            'price_level' => ['sometimes', 'nullable', 'string', 'max:64'],
            'open_now' => ['sometimes', 'nullable', 'boolean'],
            'weekday_hours' => ['sometimes', 'nullable', 'array'],
            'weekday_hours.*' => ['string', 'max:255'],
            'plus_code' => ['sometimes', 'nullable', 'string', 'max:100'],
            'types' => ['sometimes', 'nullable', 'array'],
            'types.*' => ['string', 'max:100'],
            'maps_url' => ['sometimes', 'nullable', 'string', 'max:500'],
            'provinsi_name' => ['sometimes', 'nullable', 'string', 'max:150'],
            'kabupaten_name' => ['sometimes', 'nullable', 'string', 'max:150'],
            'kecamatan_name' => ['sometimes', 'nullable', 'string', 'max:150'],
            'kelurahan_name' => ['sometimes', 'nullable', 'string', 'max:150'],
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->hasAny(['competitor_id', 'google_place_id'])) {
                    return;
                }

                /** @var CompetitorPlace|null $place */
                $place = $this->route('competitorPlace');
                $effectiveCompetitorId = $this->filled('competitor_id')
                    ? (int) $this->input('competitor_id')
                    : (int) ($place?->competitor_id ?? 0);
                $effectiveGooglePlaceId = $this->has('google_place_id')
                    ? InputNormalizer::text((string) $this->input('google_place_id'))
                    : $place?->google_place_id;

                if ($effectiveCompetitorId <= 0 || $effectiveGooglePlaceId === null || $effectiveGooglePlaceId === '') {
                    return;
                }

                $exists = CompetitorPlace::query()
                    ->whereNull('deleted_at')
                    ->where('competitor_id', $effectiveCompetitorId)
                    ->where('google_place_id', $effectiveGooglePlaceId)
                    ->when($place !== null, fn ($q) => $q->whereKeyNot($place->getKey()))
                    ->exists();

                if ($exists) {
                    $validator->errors()->add('google_place_id', 'Lokasi Google Place tersebut sudah tersimpan untuk kompetitor ini.');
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

        if (array_key_exists('competitor_id', $validated)) {
            $validated['competitor_id'] = (int) $validated['competitor_id'];
        }

        foreach (['google_place_id', 'name'] as $requiredText) {
            if (array_key_exists($requiredText, $validated)) {
                $validated[$requiredText] = InputNormalizer::text((string) $validated[$requiredText]) ?? '';
            }
        }

        foreach (['provinsi_name', 'kabupaten_name', 'kecamatan_name', 'kelurahan_name'] as $regionField) {
            if (array_key_exists($regionField, $validated)) {
                $val = InputNormalizer::nullableText((string) ($validated[$regionField] ?? ''));
                $validated[$regionField] = $val ?? 'Belum diketahui';
            }
        }

        return $validated;
    }
}
