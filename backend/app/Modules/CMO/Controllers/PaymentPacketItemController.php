<?php

namespace App\Modules\CMO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\PaymentPacketItemResource;
use App\Models\PaymentPacketItem;
use App\Modules\CMO\Requests\SavePaymentPacketItemRequest;
use App\Modules\CMO\Services\PaymentPacketItemService;
use App\Support\CompanyAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class PaymentPacketItemController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware('permission:'.MenuPermission::CMO_PAKET_USAHA->value),
        ];
    }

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
        $paymentPacketItem->loadMissing('paymentPacket');
        CompanyAccessGuard::assertCanAccess(
            $paymentPacketItem->paymentPacket?->company_owner_id !== null
                ? (int) $paymentPacketItem->paymentPacket->company_owner_id
                : null
        );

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
