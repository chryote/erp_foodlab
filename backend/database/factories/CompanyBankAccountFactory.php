<?php

namespace Database\Factories;

use App\Enums\BankProvider;
use App\Models\Company;
use App\Models\CompanyBankAccount;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<CompanyBankAccount>
 */
class CompanyBankAccountFactory extends Factory
{
    protected $model = CompanyBankAccount::class;

    private static int $sequence = 1;

    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'bank_provider' => $this->faker->randomElement(BankProvider::values()),
            'account_number' => sprintf('1380%08d', self::$sequence++),
        ];
    }
}
