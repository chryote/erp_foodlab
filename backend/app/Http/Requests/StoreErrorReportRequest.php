<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreErrorReportRequest extends FormRequest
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
            'kind' => [
                'required',
                'string',
                Rule::in([
                    'react_error_boundary',
                    'window_error',
                    'unhandled_rejection',
                    'api_gateway_error',
                    'manual',
                ]),
            ],
            'name' => ['required', 'string', 'max:120'],
            'message' => ['required', 'string', 'max:2000'],
            'route' => ['nullable', 'string', 'max:500'],
            'file' => ['nullable', 'string', 'max:500'],
            'line' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'column' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'stack_frames' => ['nullable', 'array', 'max:10'],
            'stack_frames.*' => ['string', 'max:300'],
            'component_stack' => ['nullable', 'array', 'max:10'],
            'component_stack.*' => ['string', 'max:200'],
            'viewport' => ['nullable', 'string', 'max:40'],
            'company_id' => ['nullable', 'integer', 'min:1'],
            'user_id' => ['nullable', 'integer', 'min:1'],
            'http_status' => ['nullable', 'integer', 'min:100', 'max:599'],
            'endpoint' => ['nullable', 'string', 'max:300'],
        ];
    }
}
