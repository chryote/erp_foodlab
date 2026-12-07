<?php

namespace App\Modules\CMO\Controllers;

use App\Http\Controllers\Controller;
use App\Models\PaymentPacketContract;
use App\Modules\CMO\Services\PaymentPacketContractService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PublicContractController extends Controller
{
    public function __construct(
        protected PaymentPacketContractService $paymentPacketContractService,
    ) {}
    private const RELATIONS = [
        'primaryDocument',
        'paymentPacket.companyOwner',
        'paymentPacket.defaultPackage.company',
        'paymentPacket.defaultPackage.packetVendor',
        'paymentPacket.defaultPackage.packet',
        'paymentPacket.expedition',
        'paymentPacket.provinsi',
        'paymentPacket.kabupatenKota',
        'paymentPacket.kecamatan',
        'paymentPacket.kelurahan',
        'paymentPacket.invoices',
    ];

    public function show(Request $request, PaymentPacketContract $paymentPacketContract): JsonResponse
    {
        $token = is_string($request->query('token')) ? $request->query('token') : null;
        if (! $paymentPacketContract->isValidSigningToken($token)) {
            return response()->json([
                'message' => 'Tautan kontrak tidak valid atau tidak memiliki akses.',
            ], 403);
        }

        $paymentPacketContract->loadMissing(self::RELATIONS);

        if ($paymentPacketContract->paymentPacket === null || $paymentPacketContract->paymentPacket->deleted_at !== null) {
            return response()->json([
                'message' => 'Data kontrak paket usaha tidak ditemukan.',
            ], 404);
        }

        return response()->json([
            'data' => $this->formatContract($paymentPacketContract),
        ]);
    }

    public function sign(
        Request $request,
        PaymentPacketContract $paymentPacketContract
    ): JsonResponse {
        $validated = $request->validate([
            'token' => ['required', 'string', 'max:128'],
            'signature_data_url' => ['required', 'string', 'max:3000000'],
        ]);

        if (! $paymentPacketContract->isValidSigningToken($validated['token'])) {
            return response()->json([
                'message' => 'Tautan tanda tangan kontrak tidak valid.',
            ], 403);
        }

        $signedContract = $this->paymentPacketContractService->signContract(
            $paymentPacketContract,
            $validated['signature_data_url']
        );

        return response()->json([
            'data' => $this->formatContract($signedContract),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function formatContract(PaymentPacketContract $contract): array
    {
        $packet = $contract->paymentPacket;
        $defaultPackage = $packet?->defaultPackage;
        $latestInvoice = $packet?->invoices?->sortByDesc('id')->first();

        $vendorName = $defaultPackage?->packetVendor?->name
            ?? $defaultPackage?->company?->name
            ?? $packet?->companyOwner?->name;

        $paymentType = $packet?->payment_type instanceof \BackedEnum
            ? $packet->payment_type->value
            : $packet?->payment_type;

        $invoiceStatus = $latestInvoice?->payment_status instanceof \BackedEnum
            ? $latestInvoice->payment_status->value
            : $latestInvoice?->payment_status;

        $contractCode = $contract->contract_code ?: sprintf('KTR-CMO-%05d', (int) $contract->id);

        return [
            'id' => (int) $contract->id,
            'contract_code' => $contractCode,
            'contract_number' => $contractCode,
            'payment_packet_id' => (int) $contract->payment_packet_id,
            'is_signed' => (bool) $contract->is_signed,
            'signed_at' => $contract->signed_at?->toISOString(),
            'signing_path' => $contract->signingPath(),
            'signature_url' => $contract->primaryDocument?->file_url,
            'company_name' => $packet?->companyOwner?->name ?? 'PT. Slaras Nusa Foodlab',
            'vendor_name' => $vendorName,
            'brand_name' => $defaultPackage?->brand_name,
            'packet_name' => $defaultPackage?->packet?->name ?? $defaultPackage?->brand_name,
            'payment_type' => $paymentType,
            'expedition_name' => $packet?->expedition?->name,
            'customer' => $packet !== null ? [
                'name' => $packet->name,
                'nik' => $packet->nik,
                'email' => $packet->email,
                'phone_number' => $packet->phone_number,
                'send_address' => $packet->send_address,
                'kelurahan' => $packet->kelurahan?->name,
                'kecamatan' => $packet->kecamatan?->name,
                'kabupaten_kota' => $packet->kabupatenKota?->name,
                'provinsi' => $packet->provinsi?->name,
            ] : null,
            'invoice' => $latestInvoice !== null ? [
                'order_id' => $latestInvoice->order_id,
                'gross_amount' => (float) $latestInvoice->gross_amount,
                'default_package_price' => (float) $latestInvoice->default_package_price,
                'additional_items_total' => (float) $latestInvoice->additional_items_total,
                'expedition_delivery_fee' => (float) $latestInvoice->expedition_delivery_fee,
                'payment_status' => $invoiceStatus,
                'paid_at' => $latestInvoice->paid_at?->toISOString(),
            ] : null,
        ];
    }
}
