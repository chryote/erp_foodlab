<?php

namespace App\Modules\CMO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\CompetitorPlaceResource;
use App\Http\Resources\CompetitorResource;
use App\Models\CompetitorPlace;
use App\Modules\CMO\Requests\SaveCompetitorPlaceRequest;
use App\Modules\CMO\Requests\SyncCompetitorPlacesRequest;
use App\Modules\CMO\Services\CompetitorPlaceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class CompetitorPlaceController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware('permission:'.MenuPermission::CMO_PAKET_USAHA->value),
        ];
    }

    public function __construct(
        protected CompetitorPlaceService $competitorPlaceService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            CompetitorPlaceResource::class,
            $this->competitorPlaceService->list($request),
            ['cache_key' => CompetitorPlaceService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveCompetitorPlaceRequest $request): JsonResponse
    {
        $place = $this->competitorPlaceService->createPlace($request->payload());

        return (new CompetitorPlaceResource($place))
            ->response()
            ->setStatusCode(201);
    }

    public function show(CompetitorPlace $competitorPlace): JsonResponse
    {
        return (new CompetitorPlaceResource(
            $competitorPlace->load(['competitor'])
        ))->response();
    }

    public function update(SaveCompetitorPlaceRequest $request, CompetitorPlace $competitorPlace): JsonResponse
    {
        $updated = $this->competitorPlaceService->updatePlace($competitorPlace, $request->payload());

        return (new CompetitorPlaceResource($updated))->response();
    }

    public function destroy(CompetitorPlace $competitorPlace): JsonResponse
    {
        $this->competitorPlaceService->deletePlace($competitorPlace);

        return response()->json([
            'message' => 'Competitor place deleted successfully.',
        ]);
    }

    public function sync(SyncCompetitorPlacesRequest $request): JsonResponse
    {
        $payload = $request->payload();
        $result = $this->competitorPlaceService->syncPlaces(
            $payload['competitor_id'],
            $payload['places'],
            $payload['update_existing'],
        );

        return response()->json([
            'data' => CompetitorPlaceResource::collection($result['places']),
            'competitor' => new CompetitorResource($result['competitor']),
            'meta' => $result['meta'],
        ]);
    }

    public function consolidateProvinces(Request $request): JsonResponse
    {
        $competitorId = $request->filled('competitor_id')
            ? (int) $request->input('competitor_id')
            : null;

        $stats = $this->competitorPlaceService->consolidateProvinceNames($competitorId);

        return response()->json([
            'message' => 'Province names consolidated successfully.',
            'meta' => $stats,
        ]);
    }
}
