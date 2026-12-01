<?php

namespace App\Modules\CMO\Controllers;

use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\PaymentPacketResource;
use App\Models\PaymentPacket;
use App\Modules\CMO\Requests\SavePaymentPacketRequest;
use App\Modules\CMO\Services\PaymentPacketService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PaymentPacketController extends Controller
{
    use RespondsWithApiList;

    public function __construct(
        protected PaymentPacketService $paymentPacketService,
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
        return (new PaymentPacketResource(
            $paymentPacket->load([
                'companyOwner',
                'defaultPackage',
                'expedition',
                'provinsi',
                'kabupatenKota',
                'kecamatan',
                'kelurahan',
            ])
        ))->response();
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
