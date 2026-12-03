<?php

namespace App\Http\Requests\WhatsApp;

use App\Support\InputNormalizer;
use Illuminate\Foundation\Http\FormRequest;

class SendWhatsAppTemplateRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $normalized = [];

        foreach (['to', 'template_name', 'language', 'contact_name', 'context_type', 'phone_number_id'] as $field) {
            if ($this->has($field) && is_string($this->input($field))) {
                $normalized[$field] = InputNormalizer::text($this->input($field));
            }
        }

        if ($this->has('body_text') && is_string($this->input('body_text'))) {
            $normalized['body_text'] = trim($this->input('body_text'));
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
            'template_name' => ['required', 'string', 'max:150'],
            'language' => ['sometimes', 'nullable', 'string', 'max:20'],
            'components' => ['sometimes', 'array'],
            'body_text' => ['sometimes', 'nullable', 'string', 'max:4096'],
            'contact_name' => ['sometimes', 'nullable', 'string', 'max:150'],
            'context_type' => ['sometimes', 'nullable', 'string', 'max:100'],
            'context_id' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'phone_number_id' => ['sometimes', 'nullable', 'string', 'max:64'],
            'queue' => ['sometimes', 'boolean'],
        ];
    }
}
