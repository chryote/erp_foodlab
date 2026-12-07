<?php

namespace Database\Factories;

use App\Enums\PaymentInvoiceStatus;
use App\Models\Company;
use App\Models\DefaultPackage;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketInvoice;
use App\Modules\CMO\Support\PacketDocumentCodeGenerator;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PaymentPacketInvoice>
 */
class PaymentPacketInvoiceFactory extends Factory
{
    protected $model = PaymentPacketInvoice::class;

    public function definition(): array
    {
        $packagePrice = round($this->faker->randomFloat(2, 100000, 1000000), 2);
        $deliveryFee = round($this->faker->randomFloat(2, 10000, 50000), 2);

        return [
            'order_id' => null,
            'company_owner_id' => null,
            'payment_packet_id' => null,
            'default_package_id' => null,
            'default_package_name' => 'Paket '.$this->faker->words(2, true),
            'default_package_price' => $packagePrice,
            'additional_items_total' => 0.00,
            'expedition_delivery_fee' => $deliveryFee,
            'payment_status' => PaymentInvoiceStatus::Pending,
            'gross_amount' => round($packagePrice + $deliveryFee, 2),
            'bank' => $this->faker->randomElement(['BCA', 'BNI', 'BRI', 'Mandiri']),
            'va_number' => $this->faker->numerify('8800##########'),
            'expires_at' => now()->addDay(),
            'paid_at' => null,
        ];
    }

    public function configure(): static
    {
        return $this->afterMaking(function (PaymentPacketInvoice $invoice): void {
            $packet = $invoice->payment_packet_id !== null
                ? PaymentPacket::query()->find($invoice->payment_packet_id)
                : null;

            if ($invoice->company_owner_id === null) {
                $invoice->company_owner_id = $packet !== null
                    ? (int) $packet->company_owner_id
                    : Company::factory()->create()->id;
            }

            if ($invoice->default_package_id === null) {
                $invoice->default_package_id = $packet !== null
                    ? (int) $packet->default_package_id
                    : DefaultPackage::factory()->create([
                        'company_owner_id' => $invoice->company_owner_id,
                    ])->id;
            }

            if ($invoice->payment_packet_id === null) {
                $packet = PaymentPacket::factory()->create([
                    'company_owner_id' => $invoice->company_owner_id,
                    'default_package_id' => $invoice->default_package_id,
                ]);
                $invoice->payment_packet_id = $packet->id;
            }

            if ($invoice->order_id === null || trim((string) $invoice->order_id) === '') {
                $invoice->order_id = $packet !== null
                    ? app(PacketDocumentCodeGenerator::class)->generateInvoiceOrderId($packet)
                    : app(PacketDocumentCodeGenerator::class)->formatCode(PacketDocumentCodeGenerator::PREFIX_INVOICE, null, null);
            }
        });
    }
}
