<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreErrorReportRequest;
use App\Services\DiscordErrorReporterService;
use Illuminate\Http\JsonResponse;

class ErrorReportController extends Controller
{
    public function store(
        StoreErrorReportRequest $request,
        DiscordErrorReporterService $reporter
    ): JsonResponse {
        $reported = $reporter->reportFrontendError($request->validated(), $request);

        return response()->json([
            'accepted' => true,
            'reported' => $reported,
        ], 202);
    }
}
