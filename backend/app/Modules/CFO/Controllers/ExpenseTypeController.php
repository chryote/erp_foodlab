<?php

namespace App\Modules\CFO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\ExpenseTypeResource;
use App\Models\ExpenseType;
use App\Modules\CFO\Requests\SaveExpenseTypeRequest;
use App\Modules\CFO\Services\ExpenseTypeService;
use App\Support\CompanyAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class ExpenseTypeController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.implode('|', [
                    MenuPermission::CFO_MASTER_OPERASIONAL->value,
                    MenuPermission::CFO_ITEM_OPERASIONAL->value,
                    MenuPermission::CFO_VIEW_OPERASIONAL->value,
                ]),
                only: ['index', 'show']
            ),
            new Middleware(
                'permission:'.MenuPermission::CFO_MASTER_OPERASIONAL->value,
                only: ['store', 'update', 'destroy']
            ),
        ];
    }

    public function __construct(
        protected ExpenseTypeService $expenseTypeService
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            ExpenseTypeResource::class,
            $this->expenseTypeService->list($request),
            ['cache_key' => ExpenseTypeService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveExpenseTypeRequest $request): JsonResponse
    {
        $expenseType = $this->expenseTypeService->createExpenseType($request->payload());

        return (new ExpenseTypeResource($expenseType))
            ->response()
            ->setStatusCode(201);
    }

    public function show(ExpenseType $expenseType): JsonResponse
    {
        CompanyAccessGuard::assertCanAccess((int) $expenseType->company_id);

        return (new ExpenseTypeResource($expenseType->load(['expenseCategory', 'company'])))->response();
    }

    public function update(SaveExpenseTypeRequest $request, ExpenseType $expenseType): JsonResponse
    {
        $updated = $this->expenseTypeService->updateExpenseType($expenseType, $request->payload());

        return (new ExpenseTypeResource($updated))->response();
    }

    public function destroy(ExpenseType $expenseType): JsonResponse
    {
        $this->expenseTypeService->deleteExpenseType($expenseType);

        return response()->json([
            'message' => 'Expense type deleted successfully.',
        ]);
    }
}
