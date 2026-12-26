<?php

namespace App\Modules\CFO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\CapitalCompanyTransferResource;
use App\Models\CapitalCompanyTransfer;
use App\Modules\CFO\Requests\SaveCapitalCompanyTransferRequest;
use App\Modules\CFO\Services\CapitalCompanyTransferService;
use App\Support\CompanyAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class CapitalCompanyTransferController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.MenuPermission::CFO_DAFTAR_KAPITAL_PERUSAHAAN->value.'|'.MenuPermission::CFO_PERUSAHAAN->value
            ),
        ];
    }

    public function __construct(
        protected CapitalCompanyTransferService $capitalCompanyTransferService
    ) {}

    public function index(Request $request): JsonResponse
    {
        $result = $this->capitalCompanyTransferService->listWithTotal($request);

        return $this->respondWithList(
            CapitalCompanyTransferResource::class,
            $result['items'],
            [
                'total_transferred' => $result['total_transferred'],
                'cache_key' => CapitalCompanyTransferService::CACHE_KEY_LIST,
            ]
        );
    }

    public function store(SaveCapitalCompanyTransferRequest $request): JsonResponse
    {
        $transfer = $this->capitalCompanyTransferService->createTransfer($request->payload());

        return (new CapitalCompanyTransferResource($transfer))
            ->response()
            ->setStatusCode(201);
    }

    public function show(CapitalCompanyTransfer $capitalCompanyTransfer): JsonResponse
    {
        $capitalCompanyTransfer->loadMissing('capitalCompany');
        CompanyAccessGuard::assertCanAccess(
            $capitalCompanyTransfer->capitalCompany?->company_id !== null
                ? (int) $capitalCompanyTransfer->capitalCompany->company_id
                : null
        );

        return (new CapitalCompanyTransferResource(
            $capitalCompanyTransfer->load(['capitalCompany', 'companyBankAccount'])
        ))->response();
    }

    public function update(
        SaveCapitalCompanyTransferRequest $request,
        CapitalCompanyTransfer $capitalCompanyTransfer
    ): JsonResponse {
        $updated = $this->capitalCompanyTransferService->updateTransfer($capitalCompanyTransfer, $request->payload());

        return (new CapitalCompanyTransferResource($updated))->response();
    }

    public function destroy(CapitalCompanyTransfer $capitalCompanyTransfer): JsonResponse
    {
        $this->capitalCompanyTransferService->deleteTransfer($capitalCompanyTransfer);

        return response()->json([
            'message' => 'Capital transfer note deleted successfully.',
        ]);
    }
}
