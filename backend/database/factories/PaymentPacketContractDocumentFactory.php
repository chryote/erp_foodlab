<?php

namespace Database\Factories;

use App\Enums\ContractDocumentType;
use App\Models\PaymentPacketContract;
use App\Models\PaymentPacketContractDocument;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PaymentPacketContractDocument>
 */
class PaymentPacketContractDocumentFactory extends Factory
{
    protected $model = PaymentPacketContractDocument::class;

    private static int $sequence = 1;

    public function definition(): array
    {
        $seq = self::$sequence++;

        return [
            'payment_packet_contract_id' => PaymentPacketContract::factory(),
            'document_type' => $this->faker->randomElement(ContractDocumentType::values()),
            'file_url' => sprintf('/storage/documents/contracts/contract-doc-%04d.pdf', $seq),
        ];
    }
}
