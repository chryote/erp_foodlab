<?php

namespace Database\Factories;

use App\Enums\CapitalTransferMethod;
use App\Models\CapitalCompany;
use App\Models\CapitalCompanyTransfer;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<CapitalCompanyTransfer>
 */
class CapitalCompanyTransferFactory extends Factory
{
    protected $model = CapitalCompanyTransfer::class;

    public function definition(): array
    {
        return [
            'capital_company_id' => CapitalCompany::factory(),
            'company_bank_account_id' => null,
            'payment_method' => CapitalTransferMethod::Tunai->value,
            'amount' => $this->faker->randomFloat(2, 100000, 10000000),
            'notes' => null,
        ];
    }
}
