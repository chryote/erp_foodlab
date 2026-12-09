<?php

namespace App\Modules\CMO\Requests;

use App\Models\Competitor;
use App\Support\InputNormalizer;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SyncCompetitorPlacesRequest extends FormRequest
{
    private ?Competitor $resolvedCompetitor = null;

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('competitor_name') && is_string($this->input('competitor_name'))) {
            $this->merge([
                'competitor_name' => InputNormalizer::text($this->input('competitor_name')),
            ]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'competitor_id' => [
                'required_without:competitor_name',
                'nullable',
                'integer',
                Rule::exists('competitors', 'id')->whereNull('deleted_at'),
            ],
            'competitor_name' => [
                'required_without:competitor_id',
                'nullable',
                'string',
                'max:150',
            ],
            'update_existing' => ['sometimes', 'boolean'],
            'places' => ['present', 'array'],
            'places.*.google_place_id' => ['required', 'string', 'max:255'],
            'places.*.name' => ['required', 'string', 'max:255'],
            'places.*.address' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'places.*.latitude' => ['sometimes', 'nullable', 'numeric', 'between:-90,90'],
            'places.*.longitude' => ['sometimes', 'nullable', 'numeric', 'between:-180,180'],
            'places.*.rating' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:5'],
            'places.*.user_ratings_total' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'places.*.business_status' => ['sometimes', 'nullable', 'string', 'max:64'],
            'places.*.price_level' => ['sometimes', 'nullable', 'string', 'max:64'],
            'places.*.open_now' => ['sometimes', 'nullable', 'boolean'],
            'places.*.weekday_hours' => ['sometimes', 'nullable', 'array'],
            'places.*.weekday_hours.*' => ['string', 'max:255'],
            'places.*.plus_code' => ['sometimes', 'nullable', 'string', 'max:100'],
            'places.*.types' => ['sometimes', 'nullable', 'array'],
            'places.*.types.*' => ['string', 'max:100'],
            'places.*.maps_url' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'places.*.provinsi_name' => ['sometimes', 'nullable', 'string', 'max:150'],
            'places.*.kabupaten_name' => ['sometimes', 'nullable', 'string', 'max:150'],
            'places.*.kecamatan_name' => ['sometimes', 'nullable', 'string', 'max:150'],
            'places.*.kelurahan_name' => ['sometimes', 'nullable', 'string', 'max:150'],
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->hasAny(['competitor_id', 'competitor_name'])) {
                    return;
                }

                if ($this->filled('competitor_id')) {
                    $this->resolvedCompetitor = Competitor::query()
                        ->whereNull('deleted_at')
                        ->find((int) $this->input('competitor_id'));

                    return;
                }

                $competitorName = InputNormalizer::text((string) ($this->input('competitor_name') ?? '')) ?? '';
                if ($competitorName === '') {
                    return;
                }

                $competitor = Competitor::query()
                    ->whereNull('deleted_at')
                    ->whereRaw('LOWER(name) = ?', [mb_strtolower($competitorName, 'UTF-8')])
                    ->first();

                if ($competitor === null) {
                    $validator->errors()->add('competitor_name', 'Kompetitor belum terdaftar di Master Kompetitor.');

                    return;
                }

                $this->resolvedCompetitor = $competitor;
            },
        ];
    }

    /**
     * @return array{competitor_id: int, update_existing: bool, places: array<int, array<string, mixed>>}
     */
    public function payload(): array
    {
        $validated = $this->validated();
        $competitorId = $this->resolvedCompetitor?->id ?? (int) ($validated['competitor_id'] ?? 0);

        $places = [];
        foreach ($validated['places'] ?? [] as $place) {
            $googlePlaceId = InputNormalizer::text((string) $place['google_place_id']) ?? '';
            $name = InputNormalizer::text((string) $place['name']) ?? '';
            if ($googlePlaceId === '' || $name === '') {
                continue;
            }

            $address = isset($place['address']) && is_string($place['address'])
                ? InputNormalizer::nullableText($place['address'])
                : null;
            $mapsUrl = isset($place['maps_url']) && is_string($place['maps_url'])
                ? InputNormalizer::nullableText($place['maps_url'])
                : null;

            $places[] = [
                'google_place_id' => mb_substr($googlePlaceId, 0, 255),
                'name' => mb_substr($name, 0, 255),
                'address' => $address !== null ? mb_substr($address, 0, 500) : null,
                'latitude' => array_key_exists('latitude', $place) && $place['latitude'] !== null ? round((float) $place['latitude'], 7) : null,
                'longitude' => array_key_exists('longitude', $place) && $place['longitude'] !== null ? round((float) $place['longitude'], 7) : null,
                'rating' => array_key_exists('rating', $place) && $place['rating'] !== null ? round((float) $place['rating'], 2) : null,
                'user_ratings_total' => array_key_exists('user_ratings_total', $place) && $place['user_ratings_total'] !== null ? (int) $place['user_ratings_total'] : null,
                'business_status' => isset($place['business_status']) && is_string($place['business_status']) ? InputNormalizer::nullableText($place['business_status']) : null,
                'price_level' => isset($place['price_level']) && is_string($place['price_level']) ? InputNormalizer::nullableText($place['price_level']) : null,
                'open_now' => array_key_exists('open_now', $place) && $place['open_now'] !== null ? (bool) $place['open_now'] : null,
                'weekday_hours' => array_values(array_filter(array_map('strval', $place['weekday_hours'] ?? []))),
                'plus_code' => isset($place['plus_code']) && is_string($place['plus_code']) ? InputNormalizer::nullableText($place['plus_code']) : null,
                'types' => array_values(array_filter(array_map('strval', $place['types'] ?? []))),
                'maps_url' => $mapsUrl !== null ? mb_substr($mapsUrl, 0, 500) : null,
                'provinsi_name' => InputNormalizer::nullableText((string) ($place['provinsi_name'] ?? '')) ?? 'Belum diketahui',
                'kabupaten_name' => InputNormalizer::nullableText((string) ($place['kabupaten_name'] ?? '')) ?? 'Belum diketahui',
                'kecamatan_name' => InputNormalizer::nullableText((string) ($place['kecamatan_name'] ?? '')) ?? 'Belum diketahui',
                'kelurahan_name' => InputNormalizer::nullableText((string) ($place['kelurahan_name'] ?? '')) ?? 'Belum diketahui',
            ];
        }

        return [
            'competitor_id' => $competitorId,
            'update_existing' => (bool) ($validated['update_existing'] ?? true),
            'places' => $places,
        ];
    }
}
