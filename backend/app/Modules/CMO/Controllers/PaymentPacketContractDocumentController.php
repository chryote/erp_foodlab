<?php

namespace App\Modules\CMO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\PaymentPacketContractDocumentResource;
use App\Models\PaymentPacketContractDocument;
use App\Modules\CMO\Requests\SavePaymentPacketContractDocumentRequest;
use App\Modules\CMO\Services\PaymentPacketContractDocumentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class PaymentPacketContractDocumentController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware('permission:'.MenuPermission::CMO_PAKET_USAHA->value),
        ];
    }

    public function __construct(
        protected PaymentPacketContractDocumentService $paymentPacketContractDocumentService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            PaymentPacketContractDocumentResource::class,
            $this->paymentPacketContractDocumentService->list($request),
            ['cache_key' => PaymentPacketContractDocumentService::CACHE_KEY_LIST]
        );
    }

    public function store(SavePaymentPacketContractDocumentRequest $request): JsonResponse
    {
        $document = $this->paymentPacketContractDocumentService->createPaymentPacketContractDocument(
            $request->payload()
        );

        return (new PaymentPacketContractDocumentResource($document))
            ->response()
            ->setStatusCode(201);
    }

    public function show(PaymentPacketContractDocument $paymentPacketContractDocument): JsonResponse
    {
        return (new PaymentPacketContractDocumentResource(
            $paymentPacketContractDocument->load(['contract'])
        ))->response();
    }

    public function update(
        SavePaymentPacketContractDocumentRequest $request,
        PaymentPacketContractDocument $paymentPacketContractDocument
    ): JsonResponse {
        $updated = $this->paymentPacketContractDocumentService->updatePaymentPacketContractDocument(
            $paymentPacketContractDocument,
            $request->payload()
        );

        return (new PaymentPacketContractDocumentResource($updated))->response();
    }

    public function destroy(PaymentPacketContractDocument $paymentPacketContractDocument): JsonResponse
    {
        $this->paymentPacketContractDocumentService->deletePaymentPacketContractDocument($paymentPacketContractDocument);

        return response()->json([
            'message' => 'Payment packet contract document deleted successfully.',
        ]);
    }
}
