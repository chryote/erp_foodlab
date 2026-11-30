<?php

namespace App\Modules\CMO\Controllers;

use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\PaymentPacketItemResource;
use App\Models\PaymentPacketItem;
use App\Modules\CMO\Requests\SavePaymentPacketItemRequest;
use App\Modules\CMO\Services\PaymentPacketItemService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PaymentPacketItemController extends Controller
{
    use RespondsWithApiList;

    public function __construct(
        protected PaymentPacketItemService $paymentPacketItemService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            PaymentPacketItemResource::class,
            $this->paymentPacketItemService->list($request),
            ['cache_key' => PaymentPacketItemService::CACHE_KEY_LIST]
        );
    }

    public function store(SavePaymentPacketItemRequest $request): JsonResponse
    {
        $item = $this->paymentPacketItemService->createPaymentPacketItem($request->payload());

        return (new PaymentPacketItemResource($item))
            ->response()
            ->setStatusCode(201);
    }

    public function show(PaymentPacketItem $paymentPacketItem): JsonResponse
    {
        return (new PaymentPacketItemResource(
            $paymentPacketItem->load(['paymentPacket', 'item'])
        ))->response();
    }

    public function update(SavePaymentPacketItemRequest $request, PaymentPacketItem $paymentPacketItem): JsonResponse
    {
        $updated = $this->paymentPacketItemService->updatePaymentPacketItem($paymentPacketItem, $request->payload());

        return (new PaymentPacketItemResource($updated))->response();
    }

    public function destroy(PaymentPacketItem $paymentPacketItem): JsonResponse
    {
        $this->paymentPacketItemService->deletePaymentPacketItem($paymentPacketItem);

        return response()->json([
            'message' => 'Payment packet item deleted successfully.',
        ]);
    }
}
