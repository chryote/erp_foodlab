<?php

namespace App\Http\Controllers;

use App\Http\Requests\LoginRequest;
use App\Http\Resources\UserResource;
use App\Support\ActiveCompany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController extends Controller
{
    public function login(LoginRequest $request): JsonResponse
    {
        $user = $request->authenticate();
        $user->loadMissing(['roles.permissions', 'permissions', 'employee.company', 'employee.employeePosition', 'capitalCompanies.company']);
        $token = $user->createToken($request->string('device_name')->toString() ?: 'erp-web');

        return response()->json([
            'data' => [
                'user' => new UserResource($user),
                'token' => $token->plainTextToken,
                'token_type' => 'Bearer',
            ],
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user();
        $user->loadMissing(['roles.permissions', 'permissions', 'employee.company', 'employee.employeePosition', 'capitalCompanies.company']);

        return (new UserResource($user))->response();
    }

    public function logout(Request $request): JsonResponse
    {
        $currentToken = $request->user()->currentAccessToken();

        if ($currentToken instanceof PersonalAccessToken) {
            $currentToken->delete();
        }

        ActiveCompany::persist($request->user(), null);

        return response()->json([
            'message' => 'Logged out successfully.',
        ]);
    }
}
