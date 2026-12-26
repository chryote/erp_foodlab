<?php

namespace App\Modules\CMO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\PaymentPacketContractResource;
use App\Models\PaymentPacketContract;
use App\Modules\CMO\Requests\SavePaymentPacketContractRequest;
use App\Modules\CMO\Services\PaymentPacketContractService;
use App\Support\CompanyAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class PaymentPacketContractController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware('permission:'.MenuPermission::CMO_PAKET_USAHA->value),
        ];
    }

    public function __construct(
        protected PaymentPacketContractService $paymentPacketContractService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            PaymentPacketContractResource::class,
            $this->paymentPacketContractService->list($request),
            ['cache_key' => PaymentPacketContractService::CACHE_KEY_LIST]
        );
    }

    public function store(SavePaymentPacketContractRequest $request): JsonResponse
    {
        $contract = $this->paymentPacketContractService->createPaymentPacketContract($request->payload());

        return (new PaymentPacketContractResource($contract))
            ->response()
            ->setStatusCode(201);
    }

    public function show(PaymentPacketContract $paymentPacketContract): JsonResponse
    {
        $paymentPacketContract->loadMissing('paymentPacket');
        CompanyAccessGuard::assertCanAccess(
            $paymentPacketContract->paymentPacket?->company_owner_id !== null
                ? (int) $paymentPacketContract->paymentPacket->company_owner_id
                : null
        );

        return (new PaymentPacketContractResource(
            $paymentPacketContract->load(['paymentPacket', 'primaryDocument', 'documents'])
        ))->response();
    }

    public function update(SavePaymentPacketContractRequest $request, PaymentPacketContract $paymentPacketContract): JsonResponse
    {
        $updated = $this->paymentPacketContractService->updatePaymentPacketContract(
            $paymentPacketContract,
            $request->payload()
        );

        return (new PaymentPacketContractResource($updated))->response();
    }

    public function destroy(PaymentPacketContract $paymentPacketContract): JsonResponse
    {
        $this->paymentPacketContractService->deletePaymentPacketContract($paymentPacketContract);

        return response()->json([
            'message' => 'Payment packet contract deleted successfully.',
        ]);
    }
}
