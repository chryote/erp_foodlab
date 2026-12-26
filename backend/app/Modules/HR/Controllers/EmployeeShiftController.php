<?php

namespace App\Modules\HR\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\EmployeeShiftResource;
use App\Models\EmployeeShift;
use App\Modules\HR\Requests\SaveEmployeeShiftRequest;
use App\Modules\HR\Services\EmployeeShiftService;
use App\Support\CompanyAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class EmployeeShiftController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.implode('|', [
                    MenuPermission::CHO_MASTER_PRESENSI->value,
                    MenuPermission::CHO_INPUT_ABSENSI->value,
                    MenuPermission::CHO_VIEW_PRESENSI->value,
                    MenuPermission::CHO_INPUT_PAYROLL->value,
                ]),
                only: ['index', 'show']
            ),
            new Middleware(
                'permission:'.MenuPermission::CHO_MASTER_PRESENSI->value,
                except: ['index', 'show']
            ),
        ];
    }

    public function __construct(
        protected EmployeeShiftService $employeeShiftService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            EmployeeShiftResource::class,
            $this->employeeShiftService->list($request),
            ['cache_key' => EmployeeShiftService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveEmployeeShiftRequest $request): JsonResponse
    {
        $employeeShift = $this->employeeShiftService->createEmployeeShift($request->payload());

        return (new EmployeeShiftResource($employeeShift))
            ->response()
            ->setStatusCode(201);
    }

    public function show(EmployeeShift $employeeShift): JsonResponse
    {
        CompanyAccessGuard::assertCanAccess((int) $employeeShift->company_id);

        return (new EmployeeShiftResource($employeeShift->load('company')))->response();
    }

    public function update(SaveEmployeeShiftRequest $request, EmployeeShift $employeeShift): JsonResponse
    {
        $updated = $this->employeeShiftService->updateEmployeeShift($employeeShift, $request->payload());

        return (new EmployeeShiftResource($updated))->response();
    }

    public function destroy(EmployeeShift $employeeShift): JsonResponse
    {
        $this->employeeShiftService->deleteEmployeeShift($employeeShift);

        return response()->json([
            'message' => 'Employee shift deleted successfully.',
        ]);
    }
}
