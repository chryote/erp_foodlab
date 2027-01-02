<?php

namespace App\Modules\CFO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\OutletResource;
use App\Models\Outlet;
use App\Modules\CFO\Requests\SaveOutletRequest;
use App\Modules\CFO\Services\OutletService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class OutletController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.implode('|', [
                    MenuPermission::CFO_OUTLET->value,
                    MenuPermission::CFO_PERUSAHAAN->value,
                ]),
                only: ['index', 'show']
            ),
            new Middleware(
                'permission:'.MenuPermission::CFO_OUTLET->value,
                only: ['store', 'update', 'destroy']
            ),
        ];
    }

    public function __construct(
        protected OutletService $outletService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            OutletResource::class,
            $this->outletService->list($request),
            ['cache_key' => OutletService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveOutletRequest $request): JsonResponse
    {
        $outlet = $this->outletService->createOutlet($request->payload());

        return (new OutletResource($outlet))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Outlet $outlet): JsonResponse
    {
        return (new OutletResource($this->outletService->getOutlet($outlet)))->response();
    }

    public function update(SaveOutletRequest $request, Outlet $outlet): JsonResponse
    {
        $updated = $this->outletService->updateOutlet($outlet, $request->payload());

        return (new OutletResource($updated))->response();
    }

    public function destroy(Outlet $outlet): JsonResponse
    {
        $this->outletService->deleteOutlet($outlet);

        return response()->json([
            'message' => 'Outlet deleted successfully.',
        ]);
    }
}
