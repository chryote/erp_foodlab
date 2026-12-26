<?php

namespace App\Modules\CFO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\ExpenseItemResource;
use App\Models\ExpenseItem;
use App\Modules\CFO\Requests\SaveExpenseItemRequest;
use App\Modules\CFO\Services\ExpenseItemService;
use App\Support\CompanyAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class ExpenseItemController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.MenuPermission::CFO_ITEM_OPERASIONAL->value.'|'.MenuPermission::CFO_VIEW_OPERASIONAL->value,
                only: ['index', 'show']
            ),
            new Middleware(
                'permission:'.MenuPermission::CFO_ITEM_OPERASIONAL->value,
                only: ['store', 'update', 'destroy']
            ),
        ];
    }

    public function __construct(
        protected ExpenseItemService $expenseItemService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            ExpenseItemResource::class,
            $this->expenseItemService->list($request),
            ['cache_key' => ExpenseItemService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveExpenseItemRequest $request): JsonResponse
    {
        $expenseItem = $this->expenseItemService->createExpenseItem($request->payload());

        return (new ExpenseItemResource($expenseItem))
            ->response()
            ->setStatusCode(201);
    }

    public function show(ExpenseItem $expenseItem): JsonResponse
    {
        CompanyAccessGuard::assertCanAccess((int) $expenseItem->company_id);

        return (new ExpenseItemResource(
            $expenseItem->load(['expenseCategory', 'expenseType', 'company'])
        ))->response();
    }

    public function update(SaveExpenseItemRequest $request, ExpenseItem $expenseItem): JsonResponse
    {
        $updated = $this->expenseItemService->updateExpenseItem($expenseItem, $request->payload());

        return (new ExpenseItemResource($updated))->response();
    }

    public function destroy(ExpenseItem $expenseItem): JsonResponse
    {
        $this->expenseItemService->deleteExpenseItem($expenseItem);

        return response()->json([
            'message' => 'Expense item deleted successfully.',
        ]);
    }
}
