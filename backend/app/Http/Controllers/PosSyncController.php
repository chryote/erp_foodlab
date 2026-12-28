<?php

namespace App\Http\Controllers;

use App\Services\PosSyncService;
use Illuminate\Http\JsonResponse;

class PosSyncController extends Controller
{
    public function snapshot(PosSyncService $posSync): JsonResponse
    {
        return response()->json([
            'data' => $posSync->exportSnapshot(),
        ]);
    }
}
