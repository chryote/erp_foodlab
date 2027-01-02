<?php

namespace App\Modules\CMO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\BrandResource;
use App\Models\Brand;
use App\Modules\CMO\Requests\SaveBrandRequest;
use App\Modules\CMO\Services\BrandService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class BrandController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.implode('|', [
                    MenuPermission::CMO_MASTER_BRAND->value,
                    MenuPermission::CMO_PAKET_USAHA->value,
                    MenuPermission::CFO_OUTLET->value,
                    MenuPermission::CFO_PERUSAHAAN->value,
                ]),
                only: ['index', 'show']
            ),
            new Middleware(
                'permission:'.MenuPermission::CMO_MASTER_BRAND->value,
                only: ['store', 'update', 'destroy']
            ),
        ];
    }

    public function __construct(
        protected BrandService $brandService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            BrandResource::class,
            $this->brandService->list($request),
            ['cache_key' => BrandService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveBrandRequest $request): JsonResponse
    {
        $brand = $this->brandService->createBrand($request->payload());

        return (new BrandResource($brand))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Brand $brand): JsonResponse
    {
        return (new BrandResource(
            $brand->loadCount('outlets')
        ))->response();
    }

    public function update(SaveBrandRequest $request, Brand $brand): JsonResponse
    {
        $updated = $this->brandService->updateBrand($brand, $request->payload());

        return (new BrandResource($updated))->response();
    }

    public function destroy(Brand $brand): JsonResponse
    {
        $this->brandService->deleteBrand($brand);

        return response()->json([
            'message' => 'Brand deleted successfully.',
        ]);
    }
}
