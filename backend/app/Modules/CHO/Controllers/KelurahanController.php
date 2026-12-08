<?php

namespace App\Modules\CHO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\KelurahanResource;
use App\Models\Kelurahan;
use App\Modules\CHO\Requests\SaveKelurahanRequest;
use App\Modules\CHO\Services\KelurahanService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class KelurahanController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware('permission:'.MenuPermission::CHO_MANAJEMEN_WILAYAH->value),
        ];
    }

    public function __construct(
        protected KelurahanService $kelurahanService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            KelurahanResource::class,
            $this->kelurahanService->list($request),
            ['cache_key' => KelurahanService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveKelurahanRequest $request): JsonResponse
    {
        $kelurahan = $this->kelurahanService->createKelurahan($request->payload());

        return (new KelurahanResource($kelurahan))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Kelurahan $kelurahan): JsonResponse
    {
        return (new KelurahanResource($kelurahan->load('kecamatan')))->response();
    }

    public function update(SaveKelurahanRequest $request, Kelurahan $kelurahan): JsonResponse
    {
        $updated = $this->kelurahanService->updateKelurahan($kelurahan, $request->payload());

        return (new KelurahanResource($updated))->response();
    }

    public function destroy(Kelurahan $kelurahan): JsonResponse
    {
        $this->kelurahanService->deleteKelurahan($kelurahan);

        return response()->json([
            'message' => 'Kelurahan deleted successfully.',
        ]);
    }
}
