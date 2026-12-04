<?php

namespace App\Modules\HR\Requests;

use App\Support\InputNormalizer;
use Illuminate\Foundation\Http\FormRequest;

class SyncHolidaysRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('year') && is_string($this->input('year'))) {
            $this->merge([
                'year' => InputNormalizer::text($this->input('year')),
            ]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'year' => ['required', 'integer', 'min:2000', 'max:2100'],
        ];
    }

    /**
     * @return array{year: int}
     */
    public function payload(): array
    {
        $validated = $this->validated();

        return [
            'year' => (int) $validated['year'],
        ];
    }
}
