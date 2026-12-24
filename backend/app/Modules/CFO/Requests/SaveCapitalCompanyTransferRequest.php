<?php

namespace App\Modules\CFO\Requests;

use App\Enums\CapitalTransferMethod;
use App\Models\CapitalCompany;
use App\Models\CapitalCompanyTransfer;
use App\Models\CompanyBankAccount;
use App\Support\InputNormalizer;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveCapitalCompanyTransferRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $normalized = [];

        if ($this->has('payment_method') && is_string($this->input('payment_method'))) {
            $normalized['payment_method'] = InputNormalizer::text($this->input('payment_method'));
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
        $requiredRule = $this->isMethod('PATCH') ? ['sometimes', 'required'] : ['required'];

        return [
            'capital_company_id' => [
                ...$requiredRule,
                'integer',
                Rule::exists('capital_companies', 'id')->whereNull('deleted_at'),
            ],
            'payment_method' => [
                ...$requiredRule,
                'string',
                Rule::enum(CapitalTransferMethod::class),
            ],
            'company_bank_account_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('company_bank_accounts', 'id')->whereNull('deleted_at'),
            ],
            'amount' => [
                ...$requiredRule,
                'numeric',
                'gt:0',
                'max:9999999999999999.99',
                'decimal:0,2',
            ],
            'notes' => ['sometimes', 'nullable', 'string', 'max:500'],
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->hasAny(['capital_company_id', 'payment_method', 'company_bank_account_id'])) {
                    return;
                }

                /** @var CapitalCompanyTransfer|null $routeTransfer */
                $routeTransfer = $this->route('capitalCompanyTransfer');

                $effectiveCapitalCompanyId = $this->filled('capital_company_id')
                    ? (int) $this->input('capital_company_id')
                    : (int) ($routeTransfer?->capital_company_id ?? 0);

                $routeMethod = $routeTransfer?->payment_method instanceof CapitalTransferMethod
                    ? $routeTransfer->payment_method->value
                    : $routeTransfer?->payment_method;
                $effectiveMethod = $this->has('payment_method')
                    ? (string) $this->input('payment_method')
                    : (string) ($routeMethod ?? '');

                $effectiveBankAccountId = $this->has('company_bank_account_id')
                    ? ($this->filled('company_bank_account_id') ? (int) $this->input('company_bank_account_id') : null)
                    : $routeTransfer?->company_bank_account_id;

                if ($effectiveMethod === CapitalTransferMethod::Transfer->value) {
                    if ($effectiveBankAccountId === null || $effectiveBankAccountId <= 0) {
                        $validator->errors()->add(
                            'company_bank_account_id',
                            'Rekening perusahaan wajib dipilih untuk metode Transfer.'
                        );

                        return;
                    }

                    $capitalCompany = CapitalCompany::query()->whereNull('deleted_at')->find($effectiveCapitalCompanyId);
                    $bankAccount = CompanyBankAccount::query()->whereNull('deleted_at')->find($effectiveBankAccountId);

                    if (
                        $capitalCompany !== null
                        && $bankAccount !== null
                        && (int) $bankAccount->company_id !== (int) $capitalCompany->company_id
                    ) {
                        $validator->errors()->add(
                            'company_bank_account_id',
                            'Rekening perusahaan harus milik perusahaan yang sama dengan pemegang saham.'
                        );
                    }
                } elseif (
                    $effectiveMethod === CapitalTransferMethod::Tunai->value
                    && $this->has('company_bank_account_id')
                    && $this->filled('company_bank_account_id')
                ) {
                    $validator->errors()->add(
                        'company_bank_account_id',
                        'Rekening perusahaan tidak boleh diisi untuk metode Tunai.'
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

        if (array_key_exists('capital_company_id', $validated)) {
            $validated['capital_company_id'] = (int) $validated['capital_company_id'];
        }

        if (array_key_exists('company_bank_account_id', $validated)) {
            $validated['company_bank_account_id'] = $validated['company_bank_account_id'] !== null
                ? (int) $validated['company_bank_account_id']
                : null;
        }

        if (
            array_key_exists('payment_method', $validated)
            && $validated['payment_method'] === CapitalTransferMethod::Tunai->value
        ) {
            $validated['company_bank_account_id'] = null;
        }

        if (array_key_exists('amount', $validated)) {
            $validated['amount'] = round((float) $validated['amount'], 2);
        }

        if (array_key_exists('notes', $validated)) {
            $validated['notes'] = $validated['notes'] !== null
                ? InputNormalizer::nullableText((string) $validated['notes'])
                : null;
        }

        return $validated;
    }
}
