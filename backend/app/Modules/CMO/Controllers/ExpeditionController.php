<?php

namespace App\Modules\CMO\Controllers;

use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\ExpeditionResource;
use App\Models\Expedition;
use App\Modules\CMO\Requests\SaveExpeditionRequest;
use App\Modules\CMO\Services\ExpeditionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ExpeditionController extends Controller
{
    use RespondsWithApiList;

    public function __construct(
        protected ExpeditionService $expeditionService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            ExpeditionResource::class,
            $this->expeditionService->list($request),
            ['cache_key' => ExpeditionService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveExpeditionRequest $request): JsonResponse
    {
        $expedition = $this->expeditionService->createExpedition($request->payload());

        return (new ExpeditionResource($expedition))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Expedition $expedition): JsonResponse
    {
        return (new ExpeditionResource(
            $expedition->load(['companyOwner'])
        ))->response();
    }

    public function update(SaveExpeditionRequest $request, Expedition $expedition): JsonResponse
    {
        $updated = $this->expeditionService->updateExpedition($expedition, $request->payload());

        return (new ExpeditionResource($updated))->response();
    }

    public function destroy(Expedition $expedition): JsonResponse
    {
        $this->expeditionService->deleteExpedition($expedition);

        return response()->json([
            'message' => 'Expedition deleted successfully.',
        ]);
    }
}
