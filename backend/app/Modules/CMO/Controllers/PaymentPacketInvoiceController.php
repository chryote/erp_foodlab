<?php

namespace App\Modules\CMO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\PaymentPacketInvoiceResource;
use App\Models\PaymentPacketInvoice;
use App\Modules\CMO\Requests\SavePaymentPacketInvoiceRequest;
use App\Modules\CMO\Services\MidtransService;
use App\Modules\CMO\Services\PaymentPacketInvoiceService;
use App\Support\CompanyAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class PaymentPacketInvoiceController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware('permission:'.MenuPermission::CMO_PAKET_USAHA->value),
        ];
    }

    public function __construct(
        protected PaymentPacketInvoiceService $paymentPacketInvoiceService,
        protected MidtransService $midtransClient,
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
        CompanyAccessGuard::assertCanAccess((int) $paymentPacketInvoice->company_owner_id);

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

    public function syncMidtrans(PaymentPacketInvoice $paymentPacketInvoice): JsonResponse
    {
        CompanyAccessGuard::assertCanAccess((int) $paymentPacketInvoice->company_owner_id);

        $statusResult = $this->midtransClient->getTransactionStatus($paymentPacketInvoice->order_id);
        $updated = $this->paymentPacketInvoiceService->applyMidtransPayload(
            $paymentPacketInvoice,
            $statusResult['raw']
        );

        return (new PaymentPacketInvoiceResource($updated))->response();
    }
}
