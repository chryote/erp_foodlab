<?php

namespace App\Modules\CHO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\EmployeeTeamResource;
use App\Models\EmployeeTeam;
use App\Modules\CHO\Requests\SaveEmployeeTeamRequest;
use App\Modules\CHO\Services\EmployeeTeamService;
use App\Support\CompanyAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class EmployeeTeamController extends Controller implements HasMiddleware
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
        protected EmployeeTeamService $employeeTeamService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            EmployeeTeamResource::class,
            $this->employeeTeamService->list($request),
            ['cache_key' => EmployeeTeamService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveEmployeeTeamRequest $request): JsonResponse
    {
        $team = $this->employeeTeamService->createEmployeeTeam($request->payload());

        return (new EmployeeTeamResource($team))
            ->response()
            ->setStatusCode(201);
    }

    public function show(EmployeeTeam $employeeTeam): JsonResponse
    {
        CompanyAccessGuard::assertCanAccess((int) $employeeTeam->company_id);

        return (new EmployeeTeamResource(
            $employeeTeam->load(['company', 'assignments.employee.employeePosition'])->loadCount('assignments')
        ))->response();
    }

    public function update(SaveEmployeeTeamRequest $request, EmployeeTeam $employeeTeam): JsonResponse
    {
        $updated = $this->employeeTeamService->updateEmployeeTeam($employeeTeam, $request->payload());

        return (new EmployeeTeamResource($updated))->response();
    }

    public function destroy(EmployeeTeam $employeeTeam): JsonResponse
    {
        $this->employeeTeamService->deleteEmployeeTeam($employeeTeam);

        return response()->json([
            'message' => 'Employee team deleted successfully.',
        ]);
    }
}
