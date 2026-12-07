<?php

namespace Database\Factories;

use App\Models\PaymentPacket;
use App\Models\PaymentPacketContract;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PaymentPacketContract>
 */
class PaymentPacketContractFactory extends Factory
{
    protected $model = PaymentPacketContract::class;

    public function definition(): array
    {
        return [
            'payment_packet_id' => PaymentPacket::factory(),
            'contract_code' => null,
            'payment_packet_contract_document_id' => null,
            'is_signed' => false,
            'signed_at' => null,
        ];
    }
}
