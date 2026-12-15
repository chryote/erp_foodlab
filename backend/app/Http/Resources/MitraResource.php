<?php

namespace App\Http\Resources;

use App\Models\Mitra;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Mitra */
class MitraResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'company_owner_id' => (int) $this->company_owner_id,
            'payment_packet_id' => (int) $this->payment_packet_id,
            'default_package_id' => (int) $this->default_package_id,
            'payment_packet_invoice_id' => $this->payment_packet_invoice_id !== null
                ? (int) $this->payment_packet_invoice_id
                : null,
            'payment_packet_contract_id' => $this->payment_packet_contract_id !== null
                ? (int) $this->payment_packet_contract_id
                : null,
            'mitra_code' => $this->mitra_code,
            'payment_type' => $this->payment_type instanceof \BackedEnum
                ? $this->payment_type->value
                : $this->payment_type,
            'is_reorder' => (bool) $this->is_reorder,
            'nik' => $this->nik,
            'name' => $this->name,
            'jenis_kelamin' => $this->jenis_kelamin,
            'email' => $this->email,
            'phone_number' => $this->phone_number,
            'wa_number' => $this->wa_number,
            'send_address' => $this->send_address,
            'provinsi_id' => (int) $this->provinsi_id,
            'kabupaten_kota_id' => (int) $this->kabupaten_kota_id,
            'kecamatan_id' => (int) $this->kecamatan_id,
            'kelurahan_id' => (int) $this->kelurahan_id,
            'latitude_longitude' => $this->latitude_longitude,
            'paid_at' => $this->paid_at?->toISOString(),
            'contract_signed_at' => $this->contract_signed_at?->toISOString(),
            'company_owner' => $this->whenLoaded('companyOwner', fn ($company) => $company !== null ? new CompanyResource($company) : null),
            'payment_packet' => $this->whenLoaded('paymentPacket', fn ($packet) => $packet !== null ? new PaymentPacketResource($packet) : null),
            'default_package' => $this->whenLoaded('defaultPackage', fn ($defaultPackage) => $defaultPackage !== null ? new DefaultPackageResource($defaultPackage) : null),
            'payment_packet_invoice' => $this->whenLoaded('paymentPacketInvoice', fn ($invoice) => $invoice !== null ? new PaymentPacketInvoiceResource($invoice) : null),
            'payment_packet_contract' => $this->whenLoaded('paymentPacketContract', fn ($contract) => $contract !== null ? new PaymentPacketContractResource($contract) : null),
            'provinsi' => $this->whenLoaded('provinsi', fn ($provinsi) => $provinsi !== null ? new ProvinsiResource($provinsi) : null),
            'kabupaten_kota' => $this->whenLoaded('kabupatenKota', fn ($kabupatenKota) => $kabupatenKota !== null ? new KabupatenKotaResource($kabupatenKota) : null),
            'kecamatan' => $this->whenLoaded('kecamatan', fn ($kecamatan) => $kecamatan !== null ? new KecamatanResource($kecamatan) : null),
            'kelurahan' => $this->whenLoaded('kelurahan', fn ($kelurahan) => $kelurahan !== null ? new KelurahanResource($kelurahan) : null),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
