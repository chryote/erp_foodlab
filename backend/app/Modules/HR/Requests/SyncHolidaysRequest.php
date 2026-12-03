<?php

namespace App\Modules\HR\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SyncHolidaysRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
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
