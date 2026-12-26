<?php

namespace App\Modules\CFO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\CompanyAssetResource;
use App\Models\CompanyAsset;
use App\Modules\CFO\Requests\SaveCompanyAssetRequest;
use App\Modules\CFO\Services\CompanyAssetService;
use App\Support\CompanyAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class CompanyAssetController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.MenuPermission::CFO_MASTER_ASET->value.'|'.MenuPermission::CFO_VIEW_ASET->value,
                only: ['index', 'show']
            ),
            new Middleware(
                'permission:'.MenuPermission::CFO_MASTER_ASET->value,
                only: ['store', 'update', 'destroy']
            ),
        ];
    }

    public function __construct(
        protected CompanyAssetService $companyAssetService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            CompanyAssetResource::class,
            $this->companyAssetService->list($request),
            ['cache_key' => CompanyAssetService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveCompanyAssetRequest $request): JsonResponse
    {
        $companyAsset = $this->companyAssetService->createCompanyAsset($request->payload());

        return (new CompanyAssetResource($companyAsset))
            ->response()
            ->setStatusCode(201);
    }

    public function show(CompanyAsset $companyAsset): JsonResponse
    {
        CompanyAccessGuard::assertCanAccess((int) $companyAsset->company_id);

        return (new CompanyAssetResource($companyAsset->load('company')))->response();
    }

    public function update(SaveCompanyAssetRequest $request, CompanyAsset $companyAsset): JsonResponse
    {
        $updated = $this->companyAssetService->updateCompanyAsset($companyAsset, $request->payload());

        return (new CompanyAssetResource($updated))->response();
    }

    public function destroy(CompanyAsset $companyAsset): JsonResponse
    {
        $this->companyAssetService->deleteCompanyAsset($companyAsset);

        return response()->json([
            'message' => 'Company asset deleted successfully.',
        ]);
    }
}
