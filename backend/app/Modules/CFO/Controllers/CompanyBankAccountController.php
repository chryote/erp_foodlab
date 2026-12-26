<?php

namespace App\Modules\CFO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\CompanyBankAccountResource;
use App\Models\CompanyBankAccount;
use App\Modules\CFO\Requests\SaveCompanyBankAccountRequest;
use App\Modules\CFO\Services\CompanyBankAccountService;
use App\Support\CompanyAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class CompanyBankAccountController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.implode('|', [
                    MenuPermission::CFO_MASTER_REKENING_PERUSAHAAN->value,
                    MenuPermission::CFO_PERUSAHAAN->value,
                    MenuPermission::CFO_DAFTAR_KAPITAL_PERUSAHAAN->value,
                ]),
                only: ['index', 'show']
            ),
            new Middleware(
                'permission:'.MenuPermission::CFO_MASTER_REKENING_PERUSAHAAN->value,
                only: ['store', 'update', 'destroy']
            ),
        ];
    }

    public function __construct(
        protected CompanyBankAccountService $companyBankAccountService
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            CompanyBankAccountResource::class,
            $this->companyBankAccountService->list($request),
            ['cache_key' => CompanyBankAccountService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveCompanyBankAccountRequest $request): JsonResponse
    {
        $account = $this->companyBankAccountService->createCompanyBankAccount($request->payload());

        return (new CompanyBankAccountResource($account))
            ->response()
            ->setStatusCode(201);
    }

    public function show(CompanyBankAccount $companyBankAccount): JsonResponse
    {
        CompanyAccessGuard::assertCanAccess((int) $companyBankAccount->company_id);

        return (new CompanyBankAccountResource($companyBankAccount->load('company')))->response();
    }

    public function update(SaveCompanyBankAccountRequest $request, CompanyBankAccount $companyBankAccount): JsonResponse
    {
        $updated = $this->companyBankAccountService->updateCompanyBankAccount($companyBankAccount, $request->payload());

        return (new CompanyBankAccountResource($updated))->response();
    }

    public function destroy(CompanyBankAccount $companyBankAccount): JsonResponse
    {
        $this->companyBankAccountService->deleteCompanyBankAccount($companyBankAccount);

        return response()->json([
            'message' => 'Company bank account deleted successfully.',
        ]);
    }
}
