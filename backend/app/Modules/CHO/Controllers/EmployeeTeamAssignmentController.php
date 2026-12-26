<?php

namespace App\Modules\CHO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\EmployeeTeamAssignmentResource;
use App\Models\EmployeeTeamAssignment;
use App\Modules\CHO\Requests\SaveEmployeeTeamAssignmentRequest;
use App\Modules\CHO\Services\EmployeeTeamAssignmentService;
use App\Support\CompanyAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class EmployeeTeamAssignmentController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.implode('|', [
                    MenuPermission::CHO_TIM_KARYAWAN->value,
                    MenuPermission::CHO_INPUT_KARYAWAN->value,
                    MenuPermission::CHO_VIEW_KARYAWAN->value,
                ]),
                only: ['index', 'show']
            ),
            new Middleware(
                'permission:'.MenuPermission::CHO_TIM_KARYAWAN->value,
                only: ['store', 'update', 'destroy']
            ),
        ];
    }

    public function __construct(
        protected EmployeeTeamAssignmentService $employeeTeamAssignmentService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            EmployeeTeamAssignmentResource::class,
            $this->employeeTeamAssignmentService->list($request),
            ['cache_key' => EmployeeTeamAssignmentService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveEmployeeTeamAssignmentRequest $request): JsonResponse
    {
        $assignment = $this->employeeTeamAssignmentService->createEmployeeTeamAssignment($request->payload());

        return (new EmployeeTeamAssignmentResource($assignment))
            ->response()
            ->setStatusCode(201);
    }

    public function show(EmployeeTeamAssignment $employeeTeamAssignment): JsonResponse
    {
        CompanyAccessGuard::assertCanAccess((int) $employeeTeamAssignment->company_id);

        return (new EmployeeTeamAssignmentResource(
            $employeeTeamAssignment->load(['company', 'employeeTeam', 'employee.employeePosition'])
        ))->response();
    }

    public function update(
        SaveEmployeeTeamAssignmentRequest $request,
        EmployeeTeamAssignment $employeeTeamAssignment
    ): JsonResponse {
        $updated = $this->employeeTeamAssignmentService->updateEmployeeTeamAssignment(
            $employeeTeamAssignment,
            $request->payload()
        );

        return (new EmployeeTeamAssignmentResource($updated))->response();
    }

    public function destroy(EmployeeTeamAssignment $employeeTeamAssignment): JsonResponse
    {
        $this->employeeTeamAssignmentService->deleteEmployeeTeamAssignment($employeeTeamAssignment);

        return response()->json([
            'message' => 'Employee team assignment deleted successfully.',
        ]);
    }
}
