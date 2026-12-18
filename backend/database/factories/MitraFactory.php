<?php

namespace Database\Factories;

use App\Enums\PaymentInvoiceStatus;
use App\Enums\PaymentType;
use App\Models\Company;
use App\Models\Mitra;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketContract;
use App\Models\PaymentPacketInvoice;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Mitra>
 */
class MitraFactory extends Factory
{
    protected $model = Mitra::class;

    public function definition(): array
    {
        return [
            'company_owner_id' => Company::factory(),
            'payment_packet_id' => null,
            'default_package_id' => null,
            'payment_packet_invoice_id' => null,
            'payment_packet_contract_id' => null,
            'mitra_code' => null,
            'payment_type' => $this->faker->randomElement([
                PaymentType::Pelunasan->value,
                PaymentType::LangsungLunas->value,
            ]),
            'is_reorder' => false,
            'nik' => null,
            'name' => null,
            'jenis_kelamin' => null,
            'email' => null,
            'phone_number' => null,
            'wa_number' => null,
            'send_address' => null,
            'provinsi_id' => null,
            'kabupaten_kota_id' => null,
            'kecamatan_id' => null,
            'kelurahan_id' => null,
            'latitude_longitude' => null,
            'paid_at' => now(),
            'contract_signed_at' => now(),
        ];
    }

    public function configure(): static
    {
        return $this->afterMaking(function (Mitra $mitra): void {
            $packet = $mitra->payment_packet_id !== null
                ? PaymentPacket::query()->find($mitra->payment_packet_id)
                : null;

            if ($packet === null) {
                $paymentType = $mitra->payment_type instanceof PaymentType
                    ? $mitra->payment_type
                    : (PaymentType::tryFrom((string) $mitra->payment_type) ?? PaymentType::Pelunasan);

                $packet = PaymentPacket::factory()->create([
                    'company_owner_id' => $mitra->company_owner_id ?? Company::factory()->create()->id,
                    'payment_type' => $paymentType->value,
                    'is_reorder' => false,
                ]);
                $mitra->payment_packet_id = $packet->id;
            }

            if ($mitra->payment_packet_invoice_id === null) {
                $invoice = PaymentPacketInvoice::query()
                    ->where('payment_packet_id', $packet->id)
                    ->where('payment_status', PaymentInvoiceStatus::Paid->value)
                    ->whereNull('deleted_at')
                    ->latest('id')
                    ->first()
                    ?? PaymentPacketInvoice::factory()->create([
                        'company_owner_id' => $packet->company_owner_id,
                        'payment_packet_id' => $packet->id,
                        'default_package_id' => $packet->default_package_id,
                        'payment_status' => PaymentInvoiceStatus::Paid->value,
                        'paid_at' => now(),
                    ]);

                $mitra->payment_packet_invoice_id = $invoice->id;
                $mitra->paid_at = $mitra->paid_at ?? $invoice->paid_at ?? now();
            }

            if ($mitra->payment_packet_contract_id === null) {
                $contract = PaymentPacketContract::query()
                    ->where('payment_packet_id', $packet->id)
                    ->whereNull('deleted_at')
                    ->first();

                if ($contract === null) {
                    $contract = PaymentPacketContract::factory()->create([
                        'payment_packet_id' => $packet->id,
                        'is_signed' => true,
                        'signed_at' => now(),
                    ]);
                } elseif (! $contract->is_signed) {
                    $contract->update([
                        'is_signed' => true,
                        'signed_at' => $contract->signed_at ?? now(),
                    ]);
                }

                $mitra->payment_packet_contract_id = $contract->id;
                $mitra->contract_signed_at = $mitra->contract_signed_at ?? $contract->signed_at ?? now();
            }

            $mitra->company_owner_id = $packet->company_owner_id;
            $mitra->default_package_id = $mitra->default_package_id ?? $packet->default_package_id;
            $mitra->payment_type = $packet->payment_type instanceof PaymentType
                ? $packet->payment_type->value
                : (string) $packet->payment_type;
            $mitra->is_reorder = false;
            $mitra->nik = $mitra->nik ?? $packet->nik;
            $mitra->name = $mitra->name ?? $packet->name;
            $mitra->jenis_kelamin = $mitra->jenis_kelamin ?? $packet->jenis_kelamin;
            $mitra->email = $mitra->email ?? $packet->email;
            $mitra->phone_number = $mitra->phone_number ?? $packet->phone_number;
            $mitra->wa_number = $mitra->wa_number ?? $packet->wa_number;
            $mitra->send_address = $mitra->send_address ?? $packet->send_address;
            $mitra->provinsi_id = $mitra->provinsi_id ?? $packet->provinsi_id;
            $mitra->kabupaten_kota_id = $mitra->kabupaten_kota_id ?? $packet->kabupaten_kota_id;
            $mitra->kecamatan_id = $mitra->kecamatan_id ?? $packet->kecamatan_id;
            $mitra->kelurahan_id = $mitra->kelurahan_id ?? $packet->kelurahan_id;
            $mitra->latitude_longitude = $mitra->latitude_longitude ?? $packet->latitude_longitude;
        });
    }
}
