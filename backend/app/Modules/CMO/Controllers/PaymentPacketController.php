<?php

namespace App\Modules\CMO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\PaymentPacketInvoiceResource;
use App\Http\Resources\PaymentPacketResource;
use App\Models\PaymentPacket;
use App\Modules\CMO\Requests\SavePaymentPacketRequest;
use App\Modules\CMO\Requests\SyncPaymentPacketItemsRequest;
use App\Modules\CMO\Services\ExpeditionDeliveryFeeService;
use App\Modules\CMO\Services\PaymentPacketService;
use App\Support\CompanyAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class PaymentPacketController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware('permission:'.MenuPermission::CMO_PAKET_USAHA->value),
        ];
    }

    public function __construct(
        protected PaymentPacketService $paymentPacketService,
        protected ExpeditionDeliveryFeeService $deliveryFeeService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            PaymentPacketResource::class,
            $this->paymentPacketService->list($request),
            ['cache_key' => PaymentPacketService::CACHE_KEY_LIST]
        );
    }

    public function store(SavePaymentPacketRequest $request): JsonResponse
    {
        $paymentPacket = $this->paymentPacketService->createPaymentPacket($request->payload());

        return (new PaymentPacketResource($paymentPacket))
            ->response()
            ->setStatusCode(201);
    }

    public function show(PaymentPacket $paymentPacket): JsonResponse
    {
        CompanyAccessGuard::assertCanAccess((int) $paymentPacket->company_owner_id);

        $loaded = $paymentPacket->load([
            'companyOwner',
            'defaultPackage.company',
            'defaultPackage.packetVendor',
            'defaultPackage.packetCategory',
            'defaultPackage.packet',
            'defaultPackage.ingredients.item',
            'expedition',
            'provinsi',
            'kabupatenKota',
            'kecamatan',
            'kelurahan',
            'items.item',
            'invoices',
        ]);

        if ($loaded->expedition_id !== null) {
            $resolved = $this->deliveryFeeService->resolveDeliveryFeeForPacket($loaded);
            $loaded->setAttribute('resolved_delivery_fee', $resolved['delivery_fee']);
            $loaded->setAttribute('resolved_delivery_estimasi', $resolved['estimasi']);
        } else {
            $loaded->setAttribute('resolved_delivery_fee', null);
            $loaded->setAttribute('resolved_delivery_estimasi', null);
        }

        return (new PaymentPacketResource($loaded))->response();
    }

    public function syncItems(SyncPaymentPacketItemsRequest $request, PaymentPacket $paymentPacket): JsonResponse
    {
        CompanyAccessGuard::assertCanAccess((int) $paymentPacket->company_owner_id);

        $updated = $this->paymentPacketService->syncItems($paymentPacket, $request->payload());

        return (new PaymentPacketResource($updated))->response();
    }

    public function generateInvoice(Request $request, PaymentPacket $paymentPacket): JsonResponse
    {
        CompanyAccessGuard::assertCanAccess((int) $paymentPacket->company_owner_id);

        $validated = $request->validate([
            'bank' => ['sometimes', 'nullable', 'string', 'max:50'],
            'va_number' => ['sometimes', 'nullable', 'string', 'max:100'],
            'use_midtrans' => ['sometimes', 'boolean'],
            'force_regenerate' => ['sometimes', 'boolean'],
        ]);

        $invoice = $this->paymentPacketService->generateInvoice($paymentPacket, $validated);

        return (new PaymentPacketInvoiceResource($invoice))->response();
    }

    public function update(SavePaymentPacketRequest $request, PaymentPacket $paymentPacket): JsonResponse
    {
        $updated = $this->paymentPacketService->updatePaymentPacket($paymentPacket, $request->payload());

        return (new PaymentPacketResource($updated))->response();
    }

    public function destroy(PaymentPacket $paymentPacket): JsonResponse
    {
        $this->paymentPacketService->deletePaymentPacket($paymentPacket);

        return response()->json([
            'message' => 'Payment packet deleted successfully.',
        ]);
    }
}
