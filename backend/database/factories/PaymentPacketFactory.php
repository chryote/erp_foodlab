<?php

namespace Database\Factories;

use App\Enums\PaymentType;
use App\Models\Company;
use App\Models\DefaultPackage;
use App\Models\Expedition;
use App\Models\KabupatenKota;
use App\Models\Kecamatan;
use App\Models\Kelurahan;
use App\Models\PaymentPacket;
use App\Models\Provinsi;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PaymentPacket>
 */
class PaymentPacketFactory extends Factory
{
    protected $model = PaymentPacket::class;

    private static int $sequence = 1;

    public function definition(): array
    {
        $seq = self::$sequence++;

        return [
            'company_owner_id' => Company::factory(),
            'default_package_id' => fn (array $attributes): int => DefaultPackage::factory()->create([
                'company_owner_id' => $attributes['company_owner_id'],
            ])->id,
            'expedition_id' => fn (array $attributes): int => Expedition::factory()->create([
                'company_owner_id' => $attributes['company_owner_id'],
            ])->id,
            'payment_type' => $this->faker->randomElement(PaymentType::values()),
            'is_reorder' => false,
            'nik' => sprintf('3273%012d', $seq),
            'name' => $this->faker->name(),
            'jenis_kelamin' => $this->faker->randomElement(['Laki-laki', 'Perempuan']),
            'email' => $this->faker->safeEmail(),
            'phone_number' => $this->faker->numerify('08##########'),
            'wa_number' => $this->faker->numerify('08##########'),
            'send_address' => $this->faker->address(),
            'outlet_address' => $this->faker->address(),
            'provinsi_id' => null,
            'kabupaten_kota_id' => null,
            'kecamatan_id' => null,
            'kelurahan_id' => null,
            'latitude_longitude' => '-6.208800, 106.845600',
        ];
    }

    public function configure(): static
    {
        return $this->afterMaking(function (PaymentPacket $packet): void {
            if ($packet->kelurahan_id === null) {
                $kelurahan = Kelurahan::factory()->create();
                $packet->kelurahan_id = $kelurahan->id;
            }

            if ($packet->kecamatan_id === null) {
                $kelurahan = Kelurahan::query()->find($packet->kelurahan_id);
                $packet->kecamatan_id = $kelurahan?->kecamatan_id ?? Kecamatan::factory()->create()->id;
            }

            if ($packet->kabupaten_kota_id === null) {
                $kecamatan = Kecamatan::query()->find($packet->kecamatan_id);
                $packet->kabupaten_kota_id = $kecamatan?->kabupaten_kota_id ?? KabupatenKota::factory()->create()->id;
            }

            if ($packet->provinsi_id === null) {
                $kabupaten = KabupatenKota::query()->find($packet->kabupaten_kota_id);
                $packet->provinsi_id = $kabupaten?->provinsi_id ?? Provinsi::factory()->create()->id;
            }
        });
    }
}
