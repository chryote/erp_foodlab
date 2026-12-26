<?php

namespace App\Modules\CFO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\CapitalCompanyResource;
use App\Models\CapitalCompany;
use App\Modules\CFO\Requests\SaveCapitalCompanyRequest;
use App\Modules\CFO\Services\CapitalCompanyService;
use App\Support\CompanyAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class CapitalCompanyController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.MenuPermission::CFO_DAFTAR_KAPITAL_PERUSAHAAN->value.'|'.MenuPermission::CFO_PERUSAHAAN->value
            ),
        ];
    }

    public function __construct(
        protected CapitalCompanyService $capitalCompanyService
    ) {}

    public function index(Request $request): JsonResponse
    {
        $result = $this->capitalCompanyService->listWithTotal($request);

        return $this->respondWithList(
            CapitalCompanyResource::class,
            $result['items'],
            [
                'total_capital' => $result['total_capital'],
                'cache_key' => CapitalCompanyService::CACHE_KEY_LIST,
            ]
        );
    }

    public function store(SaveCapitalCompanyRequest $request): JsonResponse
    {
        $capitalCompany = $this->capitalCompanyService->createCapitalCompany($request->payload());

        return (new CapitalCompanyResource($capitalCompany))
            ->response()
            ->setStatusCode(201);
    }

    public function show(CapitalCompany $capitalCompany): JsonResponse
    {
        CompanyAccessGuard::assertCanAccess((int) $capitalCompany->company_id);

        return (new CapitalCompanyResource($capitalCompany->load('company')))->response();
    }

    public function update(SaveCapitalCompanyRequest $request, CapitalCompany $capitalCompany): JsonResponse
    {
        $updated = $this->capitalCompanyService->updateCapitalCompany($capitalCompany, $request->payload());

        return (new CapitalCompanyResource($updated))->response();
    }

    public function destroy(CapitalCompany $capitalCompany): JsonResponse
    {
        $this->capitalCompanyService->deleteCapitalCompany($capitalCompany);

        return response()->json([
            'message' => 'Capital company deleted successfully.',
        ]);
    }
}
