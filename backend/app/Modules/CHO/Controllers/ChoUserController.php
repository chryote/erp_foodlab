<?php

namespace App\Modules\CHO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Modules\CHO\Requests\SaveChoUserRequest;
use App\Modules\CHO\Requests\UpdateChoUserPasswordRequest;
use App\Modules\CHO\Services\ChoUserService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class ChoUserController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.MenuPermission::CHO_KELOLA_USER->value,
                except: ['updatePassword']
            ),
            new Middleware(
                'role:'.User::SUPERADMIN_ROLE,
                only: ['updatePassword']
            ),
        ];
    }

    public function __construct(
        protected ChoUserService $choUserService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            UserResource::class,
            $this->choUserService->list($request),
            ['cache_key' => ChoUserService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveChoUserRequest $request): JsonResponse
    {
        $user = $this->choUserService->createUser($request->payload(), $request->user());

        return (new UserResource($user))
            ->response()
            ->setStatusCode(201);
    }

    public function show(User $user): JsonResponse
    {
        return (new UserResource(
            $user->load(['roles.permissions', 'permissions', 'employee.company', 'employee.employeePosition', 'capitalCompanies.company'])
        ))->response();
    }

    public function update(SaveChoUserRequest $request, User $user): JsonResponse
    {
        $updated = $this->choUserService->updateUser($user, $request->payload(), $request->user());

        return (new UserResource($updated))->response();
    }

    public function updatePassword(UpdateChoUserPasswordRequest $request, User $user): JsonResponse
    {
        $payload = $request->payload();
        $updated = $this->choUserService->updatePassword($user, (string) $payload['password'], $request->user());

        return (new UserResource($updated))->response();
    }

    public function destroy(Request $request, User $user): JsonResponse
    {
        $this->choUserService->deleteUser($user, $request->user());

        return response()->json([
            'message' => 'User deleted successfully.',
        ]);
    }
}
