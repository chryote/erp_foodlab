<?php

namespace App\Modules\CHO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\EmployeePositionResource;
use App\Models\EmployeePosition;
use App\Modules\CHO\Requests\SaveEmployeePositionRequest;
use App\Modules\CHO\Services\EmployeePositionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class EmployeePositionController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.implode('|', [
                    MenuPermission::CHO_MASTER_KARYAWAN->value,
                    MenuPermission::CHO_INPUT_KARYAWAN->value,
                    MenuPermission::CHO_VIEW_KARYAWAN->value,
                    MenuPermission::CHO_INPUT_PAYROLL->value,
                ]),
                only: ['index', 'show']
            ),
            new Middleware(
                'permission:'.MenuPermission::CHO_MASTER_KARYAWAN->value,
                only: ['store', 'update', 'destroy']
            ),
        ];
    }

    public function __construct(
        protected EmployeePositionService $employeePositionService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            EmployeePositionResource::class,
            $this->employeePositionService->list($request),
            ['cache_key' => EmployeePositionService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveEmployeePositionRequest $request): JsonResponse
    {
        $employeePosition = $this->employeePositionService->createEmployeePosition($request->payload());

        return (new EmployeePositionResource($employeePosition))
            ->response()
            ->setStatusCode(201);
    }

    public function show(EmployeePosition $employeePosition): JsonResponse
    {
        return (new EmployeePositionResource($employeePosition))->response();
    }

    public function update(SaveEmployeePositionRequest $request, EmployeePosition $employeePosition): JsonResponse
    {
        $updated = $this->employeePositionService->updateEmployeePosition($employeePosition, $request->payload());

        return (new EmployeePositionResource($updated))->response();
    }

    public function destroy(EmployeePosition $employeePosition): JsonResponse
    {
        $this->employeePositionService->deleteEmployeePosition($employeePosition);

        return response()->json([
            'message' => 'Employee position deleted successfully.',
        ]);
    }
}
