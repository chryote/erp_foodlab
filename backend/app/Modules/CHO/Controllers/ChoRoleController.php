<?php

namespace App\Modules\CHO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\CompanyResource;
use App\Http\Resources\RoleResource;
use App\Modules\CHO\Requests\SaveChoRoleRequest;
use App\Modules\CHO\Services\ChoRoleService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;
use Spatie\Permission\Models\Role;

class ChoRoleController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.MenuPermission::CHO_KELOLA_ROLE->value.'|'.MenuPermission::CHO_KELOLA_USER->value,
                only: ['permissions', 'companies', 'index', 'show']
            ),
            new Middleware(
                'permission:'.MenuPermission::CHO_KELOLA_ROLE->value,
                only: ['store', 'update', 'destroy']
            ),
        ];
    }

    public function __construct(
        protected ChoRoleService $choRoleService,
    ) {}

    public function permissions(): JsonResponse
    {
        return response()->json([
            'data' => $this->choRoleService->listPermissions(),
        ]);
    }

    public function companies(Request $request): JsonResponse
    {
        return response()->json([
            'data' => CompanyResource::collection($this->choRoleService->listAssignableCompanies($request->user())),
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            RoleResource::class,
            $this->choRoleService->list($request),
            ['cache_key' => ChoRoleService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveChoRoleRequest $request): JsonResponse
    {
        $role = $this->choRoleService->createRole($request->payload(), $request->user());

        return (new RoleResource($role))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Role $role): JsonResponse
    {
        return (new RoleResource(
            $this->choRoleService->loadRoleWithCompanies($role)
        ))->response();
    }

    public function update(SaveChoRoleRequest $request, Role $role): JsonResponse
    {
        $updated = $this->choRoleService->updateRole($role, $request->payload(), $request->user());

        return (new RoleResource($updated))->response();
    }

    public function destroy(Request $request, Role $role): JsonResponse
    {
        $this->choRoleService->deleteRole($role, $request->user());

        return response()->json([
            'message' => 'Role deleted successfully.',
        ]);
    }
}
