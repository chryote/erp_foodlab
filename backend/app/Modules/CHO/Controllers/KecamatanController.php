<?php

namespace App\Modules\CHO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\KecamatanResource;
use App\Models\Kecamatan;
use App\Modules\CHO\Requests\SaveKecamatanRequest;
use App\Modules\CHO\Services\KecamatanService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class KecamatanController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware('permission:'.MenuPermission::CHO_MANAJEMEN_WILAYAH->value),
        ];
    }

    public function __construct(
        protected KecamatanService $kecamatanService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            KecamatanResource::class,
            $this->kecamatanService->list($request),
            ['cache_key' => KecamatanService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveKecamatanRequest $request): JsonResponse
    {
        $kecamatan = $this->kecamatanService->createKecamatan($request->payload());

        return (new KecamatanResource($kecamatan))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Kecamatan $kecamatan): JsonResponse
    {
        return (new KecamatanResource($kecamatan->load('kabupatenKota')))->response();
    }

    public function update(SaveKecamatanRequest $request, Kecamatan $kecamatan): JsonResponse
    {
        $updated = $this->kecamatanService->updateKecamatan($kecamatan, $request->payload());

        return (new KecamatanResource($updated))->response();
    }

    public function destroy(Kecamatan $kecamatan): JsonResponse
    {
        $this->kecamatanService->deleteKecamatan($kecamatan);

        return response()->json([
            'message' => 'Kecamatan deleted successfully.',
        ]);
    }
}
