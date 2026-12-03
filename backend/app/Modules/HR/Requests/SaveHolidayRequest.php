<?php

namespace App\Modules\HR\Requests;

use App\Enums\HolidaySource;
use App\Models\Holiday;
use App\Support\InputNormalizer;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveHolidayRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $normalized = [];

        if ($this->has('holiday_date') && is_string($this->input('holiday_date'))) {
            $normalized['holiday_date'] = trim($this->input('holiday_date'));
        }

        if ($this->has('name') && is_string($this->input('name'))) {
            $normalized['name'] = InputNormalizer::text($this->input('name'));
        }

        if ($this->has('notes') && is_string($this->input('notes'))) {
            $normalized['notes'] = InputNormalizer::nullableText($this->input('notes'));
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
            'holiday_date' => [...$presence, 'date_format:Y-m-d'],
            'name' => [...$presence, 'string', 'max:150'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:500'],
            'source' => ['sometimes', Rule::enum(HolidaySource::class)],
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->has('holiday_date')) {
                    return;
                }

                /** @var Holiday|null $routeHoliday */
                $routeHoliday = $this->route('holiday');

                $effectiveDate = $this->has('holiday_date')
                    ? (string) $this->input('holiday_date')
                    : $routeHoliday?->holiday_date?->format('Y-m-d');

                if ($effectiveDate === null || $effectiveDate === '') {
                    return;
                }

                $duplicateExists = Holiday::query()
                    ->whereNull('deleted_at')
                    ->whereDate('holiday_date', $effectiveDate)
                    ->when(
                        $routeHoliday !== null,
                        fn ($query) => $query->whereKeyNot($routeHoliday->getKey())
                    )
                    ->exists();

                if ($duplicateExists) {
                    $validator->errors()->add('holiday_date', 'Tanggal libur ini sudah terdaftar.');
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

        if (array_key_exists('holiday_date', $validated)) {
            $date = CarbonImmutable::createFromFormat('!Y-m-d', (string) $validated['holiday_date']);
            if ($date !== false) {
                $validated['holiday_date'] = $date->format('Y-m-d');
                $validated['year'] = $date->year;
                $validated['month'] = $date->month;
            }
        }

        if (array_key_exists('name', $validated)) {
            $validated['name'] = InputNormalizer::text((string) $validated['name']);
        }

        if (array_key_exists('notes', $validated)) {
            $validated['notes'] = $validated['notes'] !== null
                ? InputNormalizer::nullableText((string) $validated['notes'])
                : null;
        }

        return $validated;
    }
}
