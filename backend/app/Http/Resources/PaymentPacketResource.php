<?php

namespace App\Http\Resources;

use App\Models\PaymentPacket;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin PaymentPacket */
class PaymentPacketResource extends JsonResource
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
            'default_package_id' => (int) $this->default_package_id,
            'expedition_id' => $this->expedition_id !== null ? (int) $this->expedition_id : null,
            'payment_type' => $this->payment_type instanceof \BackedEnum ? $this->payment_type->value : $this->payment_type,
            'is_reorder' => (bool) $this->is_reorder,
            'nik' => $this->nik,
            'name' => $this->name,
            'jenis_kelamin' => $this->jenis_kelamin,
            'email' => $this->email,
            'phone_number' => $this->phone_number,
            'wa_number' => $this->wa_number,
            'send_address' => $this->send_address,
            'outlet_address' => $this->outlet_address,
            'provinsi_id' => (int) $this->provinsi_id,
            'kabupaten_kota_id' => (int) $this->kabupaten_kota_id,
            'kecamatan_id' => (int) $this->kecamatan_id,
            'kelurahan_id' => (int) $this->kelurahan_id,
            'latitude_longitude' => $this->latitude_longitude,
            'resolved_delivery_fee' => $this->when(
                array_key_exists('resolved_delivery_fee', $this->resource->getAttributes()),
                fn () => $this->resource->getAttribute('resolved_delivery_fee') !== null
                    ? (float) $this->resource->getAttribute('resolved_delivery_fee')
                    : null
            ),
            'resolved_delivery_estimasi' => $this->when(
                array_key_exists('resolved_delivery_estimasi', $this->resource->getAttributes()),
                fn () => $this->resource->getAttribute('resolved_delivery_estimasi')
            ),
            'company_owner' => $this->whenLoaded('companyOwner', fn ($company) => $company !== null ? new CompanyResource($company) : null),
            'default_package' => $this->whenLoaded('defaultPackage', fn ($defaultPackage) => $defaultPackage !== null ? new DefaultPackageResource($defaultPackage) : null),
            'expedition' => $this->whenLoaded('expedition', fn ($expedition) => $expedition !== null ? new ExpeditionResource($expedition) : null),
            'provinsi' => $this->whenLoaded('provinsi', fn ($provinsi) => $provinsi !== null ? new ProvinsiResource($provinsi) : null),
            'kabupaten_kota' => $this->whenLoaded('kabupatenKota', fn ($kabupatenKota) => $kabupatenKota !== null ? new KabupatenKotaResource($kabupatenKota) : null),
            'kecamatan' => $this->whenLoaded('kecamatan', fn ($kecamatan) => $kecamatan !== null ? new KecamatanResource($kecamatan) : null),
            'kelurahan' => $this->whenLoaded('kelurahan', fn ($kelurahan) => $kelurahan !== null ? new KelurahanResource($kelurahan) : null),
            'items' => $this->whenLoaded('items', function () {
                $resourceClass = 'App\\Http\\Resources\\PaymentPacketItemResource';

                return class_exists($resourceClass)
                    ? $resourceClass::collection($this->items)
                    : $this->items;
            }),
            'invoices' => $this->whenLoaded('invoices', function () {
                $resourceClass = 'App\\Http\\Resources\\PaymentPacketInvoiceResource';

                return class_exists($resourceClass)
                    ? $resourceClass::collection($this->invoices)
                    : $this->invoices;
            }),
            'contract' => $this->whenLoaded('contract', function () {
                if ($this->contract === null) {
                    return null;
                }

                $resourceClass = 'App\\Http\\Resources\\PaymentPacketContractResource';

                return class_exists($resourceClass)
                    ? new $resourceClass($this->contract)
                    : $this->contract;
            }),
            'mitra' => $this->whenLoaded('mitra', function () {
                if ($this->mitra === null) {
                    return null;
                }

                $resourceClass = 'App\\Http\\Resources\\MitraResource';

                return class_exists($resourceClass)
                    ? new $resourceClass($this->mitra)
                    : $this->mitra;
            }),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
