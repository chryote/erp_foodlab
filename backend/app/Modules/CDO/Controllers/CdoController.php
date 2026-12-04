<?php

namespace App\Modules\CDO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Controller;
use App\Modules\CDO\Services\CdoService;
use Illuminate\Http\JsonResponse;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class CdoController extends Controller implements HasMiddleware
{
    public static function middleware(): array
    {
        return [
            new Middleware('permission:'.MenuPermission::CDO_OVERVIEW->value),
        ];
    }
    public function __construct(
        protected CdoService $cdoService
    ) {}

    public function index(): JsonResponse
    {
        return response()->json([
            'data' => $this->cdoService->getOverview(),
        ]);
    }
}
