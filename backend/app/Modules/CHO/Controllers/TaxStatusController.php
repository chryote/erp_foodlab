<?php

namespace App\Modules\CHO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\TaxStatusResource;
use App\Models\TaxStatus;
use App\Modules\CHO\Requests\SaveTaxStatusRequest;
use App\Modules\CHO\Services\TaxStatusService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class TaxStatusController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.implode('|', [
                    MenuPermission::CHO_MASTER_KARYAWAN->value,
                    MenuPermission::CHO_INPUT_KARYAWAN->value,
                    MenuPermission::CHO_VIEW_KARYAWAN->value,
                    MenuPermission::CHO_INPUT_PAYROLL->value,
                ]),
                only: ['index', 'show']
            ),
            new Middleware(
                'permission:'.MenuPermission::CHO_MASTER_KARYAWAN->value,
                only: ['store', 'update', 'destroy']
            ),
        ];
    }

    public function __construct(
        protected TaxStatusService $taxStatusService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            TaxStatusResource::class,
            $this->taxStatusService->list($request),
            ['cache_key' => TaxStatusService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveTaxStatusRequest $request): JsonResponse
    {
        $taxStatus = $this->taxStatusService->createTaxStatus($request->payload());

        return (new TaxStatusResource($taxStatus))
            ->response()
            ->setStatusCode(201);
    }

    public function show(TaxStatus $taxStatus): JsonResponse
    {
        return (new TaxStatusResource($taxStatus))->response();
    }

    public function update(SaveTaxStatusRequest $request, TaxStatus $taxStatus): JsonResponse
    {
        $updated = $this->taxStatusService->updateTaxStatus($taxStatus, $request->payload());

        return (new TaxStatusResource($updated))->response();
    }

    public function destroy(TaxStatus $taxStatus): JsonResponse
    {
        $this->taxStatusService->deleteTaxStatus($taxStatus);

        return response()->json([
            'message' => 'Tax status deleted successfully.',
        ]);
    }
}
