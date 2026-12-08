<?php

namespace App\Modules\CHO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\ProvinsiResource;
use App\Models\Provinsi;
use App\Modules\CHO\Requests\SaveProvinsiRequest;
use App\Modules\CHO\Services\ProvinsiService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class ProvinsiController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware('permission:'.MenuPermission::CHO_MANAJEMEN_WILAYAH->value),
        ];
    }

    public function __construct(
        protected ProvinsiService $provinsiService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            ProvinsiResource::class,
            $this->provinsiService->list($request),
            ['cache_key' => ProvinsiService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveProvinsiRequest $request): JsonResponse
    {
        $provinsi = $this->provinsiService->createProvinsi($request->payload());

        return (new ProvinsiResource($provinsi))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Provinsi $provinsi): JsonResponse
    {
        return (new ProvinsiResource($provinsi))->response();
    }

    public function update(SaveProvinsiRequest $request, Provinsi $provinsi): JsonResponse
    {
        $updated = $this->provinsiService->updateProvinsi($provinsi, $request->payload());

        return (new ProvinsiResource($updated))->response();
    }

    public function destroy(Provinsi $provinsi): JsonResponse
    {
        $this->provinsiService->deleteProvinsi($provinsi);

        return response()->json([
            'message' => 'Provinsi deleted successfully.',
        ]);
    }
}
