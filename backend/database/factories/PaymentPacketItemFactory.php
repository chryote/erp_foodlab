<?php

namespace Database\Factories;

use App\Models\Item;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketItem;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PaymentPacketItem>
 */
class PaymentPacketItemFactory extends Factory
{
    protected $model = PaymentPacketItem::class;

    public function definition(): array
    {
        $quantity = $this->faker->numberBetween(1, 10);
        $price = round($this->faker->randomFloat(2, 1000, 100000), 2);

        return [
            'payment_packet_id' => PaymentPacket::factory(),
            'item_id' => function (array $attributes): int {
                $packet = PaymentPacket::query()->find($attributes['payment_packet_id']);

                return Item::factory()->create([
                    'company_owner_id' => $packet?->company_owner_id,
                    'company_id' => $packet?->company_owner_id,
                ])->id;
            },
            'is_addition' => false,
            'quantity' => $quantity,
            'price' => $price,
            'total' => round($quantity * $price, 2),
        ];
    }
}
