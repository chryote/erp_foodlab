<?php

namespace App\Http\Requests\WhatsApp;

use App\Support\InputNormalizer;
use Illuminate\Foundation\Http\FormRequest;

class SendWhatsAppTextRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $normalized = [];

        foreach (['to', 'contact_name', 'context_type', 'phone_number_id'] as $field) {
            if ($this->has($field) && is_string($this->input($field))) {
                $normalized[$field] = InputNormalizer::text($this->input($field));
            }
        }

        if ($this->has('body') && is_string($this->input('body'))) {
            $normalized['body'] = trim($this->input('body'));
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
        return [
            'company_id' => ['sometimes', 'nullable', 'integer', 'exists:companies,id'],
            'to' => ['required', 'string', 'max:32'],
            'body' => ['required', 'string', 'max:4096'],
            'preview_url' => ['sometimes', 'boolean'],
            'contact_name' => ['sometimes', 'nullable', 'string', 'max:150'],
            'context_type' => ['sometimes', 'nullable', 'string', 'max:100'],
            'context_id' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'phone_number_id' => ['sometimes', 'nullable', 'string', 'max:64'],
            'queue' => ['sometimes', 'boolean'],
        ];
    }
}
