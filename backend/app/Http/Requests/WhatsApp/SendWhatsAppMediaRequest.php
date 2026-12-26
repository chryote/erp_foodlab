<?php

namespace App\Http\Requests\WhatsApp;

use App\Enums\WhatsAppMessageType;
use App\Support\InputNormalizer;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SendWhatsAppMediaRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $normalized = [];

        foreach (['to', 'type', 'filename', 'contact_name', 'context_type', 'phone_number_id'] as $field) {
            if ($this->has($field) && is_string($this->input($field))) {
                $normalized[$field] = InputNormalizer::text($this->input($field));
            }
        }

        if ($this->has('media_url') && is_string($this->input('media_url'))) {
            $normalized['media_url'] = trim($this->input('media_url'));
        }

        if ($this->has('caption') && is_string($this->input('caption'))) {
            $normalized['caption'] = trim($this->input('caption'));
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
            'type' => [
                'required',
                'string',
                Rule::in([
                    WhatsAppMessageType::Document->value,
                    WhatsAppMessageType::Image->value,
                ]),
            ],
            'media_url' => ['required', 'url:http,https', 'max:2048'],
            'filename' => ['sometimes', 'nullable', 'string', 'max:255'],
            'caption' => ['sometimes', 'nullable', 'string', 'max:1024'],
            'contact_name' => ['sometimes', 'nullable', 'string', 'max:150'],
            'context_type' => ['sometimes', 'nullable', 'string', 'max:100'],
            'context_id' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'phone_number_id' => ['sometimes', 'nullable', 'string', 'max:64'],
            'queue' => ['sometimes', 'boolean'],
        ];
    }
}
