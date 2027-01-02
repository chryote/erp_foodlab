<?php

namespace App\Http\Controllers;

use App\Services\PosSyncService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PosSyncController extends Controller
{
    public function snapshot(PosSyncService $posSync): JsonResponse
    {
        return response()->json([
            'data' => $posSync->exportSnapshot(),
        ]);
    }

    public function attendance(Request $request, PosSyncService $posSync): JsonResponse
    {
        $validated = $request->validate([
            'attendances' => ['required', 'array'],
            'attendances.*.pos_attendance_log_id' => ['required', 'integer', 'min:1'],
            'attendances.*.employee_erp_id' => ['required', 'integer', 'min:1'],
            'attendances.*.outlet_erp_id' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'attendances.*.attendance_date' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'attendances.*.checked_in_at' => ['required', 'date'],
            'attendances.*.checked_out_at' => ['sometimes', 'nullable', 'date'],
            'attendances.*.verification_status' => ['sometimes', 'nullable', 'string', 'max:30'],
        ]);

        $synced = $posSync->syncAttendanceFromPos($validated['attendances']);

        return response()->json([
            'status' => 'ok',
            'synced' => $synced,
        ]);
    }
}
