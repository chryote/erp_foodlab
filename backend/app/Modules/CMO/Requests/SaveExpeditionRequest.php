<?php

namespace App\Modules\CMO\Requests;

use App\Models\Expedition;
use App\Support\CompanyOwnerScope;
use App\Support\InputNormalizer;
use App\Support\WriteGuard;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveExpeditionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $normalized = [];

        if ($this->has('name') && is_string($this->input('name'))) {
            $normalized['name'] = InputNormalizer::text($this->input('name'));
        }

        foreach (['company_owner_id', 'delivery_fee'] as $field) {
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
            'company_owner_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('companies', 'id')->whereNull('deleted_at'),
            ],
            'name' => [...$presence, 'string', 'max:150'],
            'delivery_fee' => [
                'sometimes',
                'required',
                'numeric',
                'min:0',
                'max:9999999999999999.99',
                'decimal:0,2',
            ],
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->hasAny(['company_owner_id', 'name'])) {
                    return;
                }

                /** @var Expedition|null $expedition */
                $expedition = $this->route('expedition');
                $companyOwnerId = CompanyOwnerScope::resolveForRequest($this, $expedition);

                $effectiveName = $this->has('name')
                    ? InputNormalizer::text((string) $this->input('name'))
                    : $expedition?->name;

                if ($effectiveName !== null && $effectiveName !== '' && WriteGuard::existsCaseInsensitive(
                    Expedition::query(),
                    'name',
                    $effectiveName,
                    CompanyOwnerScope::scopeFilters($companyOwnerId),
                    $expedition?->getKey()
                )) {
                    $validator->errors()->add('name', 'Ekspedisi dengan nama yang sama sudah terdaftar.');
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
        $isPatch = $this->isMethod('PATCH');
        /** @var Expedition|null $expedition */
        $expedition = $this->route('expedition');

        $companyOwnerId = CompanyOwnerScope::resolveForRequest($this, $expedition);
        if ($companyOwnerId !== null && (! $isPatch || array_key_exists('company_owner_id', $validated))) {
            $validated['company_owner_id'] = $companyOwnerId;
        }

        if (array_key_exists('name', $validated)) {
            $validated['name'] = InputNormalizer::text((string) $validated['name']) ?? '';
        }

        if (array_key_exists('delivery_fee', $validated)) {
            $validated['delivery_fee'] = round((float) $validated['delivery_fee'], 2);
        } elseif (! $isPatch && ! ($expedition instanceof Expedition)) {
            $validated['delivery_fee'] = 0.0;
        }

        return $validated;
    }
}
