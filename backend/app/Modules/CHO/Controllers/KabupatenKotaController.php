<?php

namespace App\Modules\CHO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\KabupatenKotaResource;
use App\Models\KabupatenKota;
use App\Modules\CHO\Requests\SaveKabupatenKotaRequest;
use App\Modules\CHO\Services\KabupatenKotaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class KabupatenKotaController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware('permission:'.MenuPermission::CHO_MANAJEMEN_WILAYAH->value),
        ];
    }

    public function __construct(
        protected KabupatenKotaService $kabupatenKotaService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            KabupatenKotaResource::class,
            $this->kabupatenKotaService->list($request),
            ['cache_key' => KabupatenKotaService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveKabupatenKotaRequest $request): JsonResponse
    {
        $kabupatenKota = $this->kabupatenKotaService->createKabupatenKota($request->payload());

        return (new KabupatenKotaResource($kabupatenKota))
            ->response()
            ->setStatusCode(201);
    }

    public function show(KabupatenKota $kabupatenKota): JsonResponse
    {
        return (new KabupatenKotaResource($kabupatenKota->load('provinsi')))->response();
    }

    public function update(SaveKabupatenKotaRequest $request, KabupatenKota $kabupatenKota): JsonResponse
    {
        $updated = $this->kabupatenKotaService->updateKabupatenKota($kabupatenKota, $request->payload());

        return (new KabupatenKotaResource($updated))->response();
    }

    public function destroy(KabupatenKota $kabupatenKota): JsonResponse
    {
        $this->kabupatenKotaService->deleteKabupatenKota($kabupatenKota);

        return response()->json([
            'message' => 'Kabupaten/Kota deleted successfully.',
        ]);
    }
}
