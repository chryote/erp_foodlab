<?php

namespace App\Modules\CMO\Controllers;

use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\PaymentPacketInvoiceResource;
use App\Models\PaymentPacketInvoice;
use App\Modules\CMO\Requests\SavePaymentPacketInvoiceRequest;
use App\Modules\CMO\Services\PaymentPacketInvoiceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PaymentPacketInvoiceController extends Controller
{
    use RespondsWithApiList;

    public function __construct(
        protected PaymentPacketInvoiceService $paymentPacketInvoiceService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            PaymentPacketInvoiceResource::class,
            $this->paymentPacketInvoiceService->list($request),
            ['cache_key' => PaymentPacketInvoiceService::CACHE_KEY_LIST]
        );
    }

    public function store(SavePaymentPacketInvoiceRequest $request): JsonResponse
    {
        $invoice = $this->paymentPacketInvoiceService->createPaymentPacketInvoice($request->payload());

        return (new PaymentPacketInvoiceResource($invoice))
            ->response()
            ->setStatusCode(201);
    }

    public function show(PaymentPacketInvoice $paymentPacketInvoice): JsonResponse
    {
        return (new PaymentPacketInvoiceResource(
            $paymentPacketInvoice->load([
                'companyOwner',
                'paymentPacket',
                'defaultPackage',
            ])
        ))->response();
    }

    public function update(SavePaymentPacketInvoiceRequest $request, PaymentPacketInvoice $paymentPacketInvoice): JsonResponse
    {
        $updated = $this->paymentPacketInvoiceService->updatePaymentPacketInvoice($paymentPacketInvoice, $request->payload());

        return (new PaymentPacketInvoiceResource($updated))->response();
    }

    public function destroy(PaymentPacketInvoice $paymentPacketInvoice): JsonResponse
    {
        $this->paymentPacketInvoiceService->deletePaymentPacketInvoice($paymentPacketInvoice);

        return response()->json([
            'message' => 'Payment packet invoice deleted successfully.',
        ]);
    }
}
