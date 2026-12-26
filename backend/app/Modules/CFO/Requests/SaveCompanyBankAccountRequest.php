<?php

namespace App\Modules\CFO\Requests;

use App\Enums\BankProvider;
use App\Models\CompanyBankAccount;
use App\Support\InputNormalizer;
use App\Support\WriteGuard;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveCompanyBankAccountRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $normalized = [];

        if ($this->has('bank_provider') && is_string($this->input('bank_provider'))) {
            $normalized['bank_provider'] = InputNormalizer::text($this->input('bank_provider'));
        }

        if ($this->has('account_number') && is_string($this->input('account_number'))) {
            $normalized['account_number'] = InputNormalizer::text($this->input('account_number'));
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
        $requiredRule = $this->isMethod('PATCH') ? ['sometimes', 'required'] : ['required'];

        return [
            'company_id' => [
                ...$requiredRule,
                'integer',
                Rule::exists('companies', 'id')->whereNull('deleted_at'),
            ],
            'bank_provider' => [
                ...$requiredRule,
                'string',
                'max:100',
                Rule::enum(BankProvider::class),
            ],
            'account_number' => [
                ...$requiredRule,
                'string',
                'max:50',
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
                if ($validator->errors()->hasAny(['company_id', 'bank_provider', 'account_number'])) {
                    return;
                }

                /** @var CompanyBankAccount|null $routeAccount */
                $routeAccount = $this->route('companyBankAccount');
                $effectiveCompanyId = $this->filled('company_id')
                    ? (int) $this->input('company_id')
                    : (int) ($routeAccount?->company_id ?? 0);

                $routeProvider = $routeAccount?->bank_provider instanceof BankProvider
                    ? $routeAccount->bank_provider->value
                    : $routeAccount?->bank_provider;
                $effectiveProvider = $this->has('bank_provider')
                    ? InputNormalizer::text((string) $this->input('bank_provider'))
                    : $routeProvider;

                $effectiveAccountNumber = $this->has('account_number')
                    ? InputNormalizer::text((string) $this->input('account_number'))
                    : $routeAccount?->account_number;

                if (
                    $effectiveCompanyId <= 0
                    || $effectiveProvider === null
                    || $effectiveProvider === ''
                    || $effectiveAccountNumber === null
                    || $effectiveAccountNumber === ''
                ) {
                    return;
                }

                if (WriteGuard::existsCaseInsensitive(
                    CompanyBankAccount::query(),
                    'account_number',
                    $effectiveAccountNumber,
                    [
                        'company_id' => $effectiveCompanyId,
                        'bank_provider' => $effectiveProvider,
                    ],
                    $routeAccount?->getKey()
                )) {
                    $validator->errors()->add(
                        'account_number',
                        'Rekening dengan bank dan nomor rekening yang sama sudah terdaftar pada perusahaan ini.'
                    );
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

        if (array_key_exists('company_id', $validated)) {
            $validated['company_id'] = (int) $validated['company_id'];
        }

        if (array_key_exists('bank_provider', $validated)) {
            $validated['bank_provider'] = InputNormalizer::text((string) $validated['bank_provider']);
        }

        if (array_key_exists('account_number', $validated)) {
            $validated['account_number'] = InputNormalizer::text((string) $validated['account_number']);
        }

        return $validated;
    }
}
