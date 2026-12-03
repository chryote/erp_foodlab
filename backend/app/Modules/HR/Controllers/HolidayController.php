<?php

namespace App\Modules\HR\Controllers;

use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\HolidayResource;
use App\Models\Holiday;
use App\Modules\HR\Requests\SaveHolidayRequest;
use App\Modules\HR\Requests\SyncHolidaysRequest;
use App\Modules\HR\Services\HolidayService;
use App\Modules\HR\Services\HolidaySyncService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class HolidayController extends Controller
{
    use RespondsWithApiList;

    public function __construct(
        protected HolidayService $holidayService,
        protected HolidaySyncService $holidaySyncService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            HolidayResource::class,
            $this->holidayService->list($request),
            ['cache_key' => HolidayService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveHolidayRequest $request): JsonResponse
    {
        $holiday = $this->holidayService->createHoliday($request->payload());

        return (new HolidayResource($holiday))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Holiday $holiday): JsonResponse
    {
        return (new HolidayResource($holiday))->response();
    }

    public function update(SaveHolidayRequest $request, Holiday $holiday): JsonResponse
    {
        $updated = $this->holidayService->updateHoliday($holiday, $request->payload());

        return (new HolidayResource($updated))->response();
    }

    public function destroy(Holiday $holiday): JsonResponse
    {
        $this->holidayService->deleteHoliday($holiday);

        return response()->json([
            'message' => 'Holiday deleted successfully.',
        ]);
    }

    public function sync(SyncHolidaysRequest $request): JsonResponse
    {
        $payload = $request->payload();
        $result = $this->holidaySyncService->syncYear($payload['year']);

        return response()->json([
            'data' => [
                'year' => $result['year'],
                'provider' => $result['provider'],
                'fetched_count' => $result['fetched_count'],
                'created_count' => $result['created_count'],
                'updated_count' => $result['updated_count'],
                'skipped_count' => $result['skipped_count'],
                'holidays' => HolidayResource::collection($result['holidays']),
            ],
            'message' => "Sinkronisasi hari libur nasional tahun {$result['year']} berhasil.",
        ]);
    }
}
