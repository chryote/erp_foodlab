<?php

namespace App\Modules\CPO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\ItemResource;
use App\Models\Item;
use App\Modules\CPO\Requests\SaveItemRequest;
use App\Modules\CPO\Services\ItemService;
use App\Support\CompanyAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class ItemController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.implode('|', [
                    MenuPermission::CPO_MASTER_ITEM->value,
                    MenuPermission::CPO_MASTER_PAKET->value,
                    MenuPermission::CPO_VIEW_PAKET_AWAL->value,
                    MenuPermission::CMO_PAKET_USAHA->value,
                ]),
                only: ['index', 'show']
            ),
            new Middleware(
                'permission:'.MenuPermission::CPO_MASTER_ITEM->value,
                only: ['store', 'update', 'destroy']
            ),
        ];
    }

    public function __construct(
        protected ItemService $itemService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            ItemResource::class,
            $this->itemService->list($request),
            ['cache_key' => ItemService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveItemRequest $request): JsonResponse
    {
        $item = $this->itemService->createItem($request->payload());

        return (new ItemResource($item))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Item $item): JsonResponse
    {
        CompanyAccessGuard::assertCanAccess(
            $item->company_owner_id !== null
                ? (int) $item->company_owner_id
                : ($item->company_id !== null ? (int) $item->company_id : null),
            allowNull: true
        );

        return (new ItemResource($item->load(['company', 'packetVendor'])))->response();
    }

    public function update(SaveItemRequest $request, Item $item): JsonResponse
    {
        $updated = $this->itemService->updateItem($item, $request->payload());

        return (new ItemResource($updated))->response();
    }

    public function destroy(Item $item): JsonResponse
    {
        $this->itemService->deleteItem($item);

        return response()->json([
            'message' => 'Item deleted successfully.',
        ]);
    }
}
