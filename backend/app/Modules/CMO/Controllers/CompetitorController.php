<?php

namespace App\Modules\CMO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\CompetitorResource;
use App\Models\Competitor;
use App\Modules\CMO\Requests\SaveCompetitorRequest;
use App\Modules\CMO\Services\CompetitorService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class CompetitorController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware('permission:'.MenuPermission::CMO_PAKET_USAHA->value),
        ];
    }

    public function __construct(
        protected CompetitorService $competitorService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            CompetitorResource::class,
            $this->competitorService->list($request),
            ['cache_key' => CompetitorService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveCompetitorRequest $request): JsonResponse
    {
        $competitor = $this->competitorService->createCompetitor($request->payload());

        return (new CompetitorResource($competitor))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Competitor $competitor): JsonResponse
    {
        return (new CompetitorResource(
            $competitor->loadCount('places')
        ))->response();
    }

    public function update(SaveCompetitorRequest $request, Competitor $competitor): JsonResponse
    {
        $updated = $this->competitorService->updateCompetitor($competitor, $request->payload());

        return (new CompetitorResource($updated))->response();
    }

    public function destroy(Competitor $competitor): JsonResponse
    {
        $this->competitorService->deleteCompetitor($competitor);

        return response()->json([
            'message' => 'Competitor deleted successfully.',
        ]);
    }
}
