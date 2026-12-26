<?php

namespace App\Modules\CPO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\ItemPacketResource;
use App\Models\ItemPacket;
use App\Modules\CPO\Requests\SaveItemPacketRequest;
use App\Modules\CPO\Services\ItemPacketService;
use App\Support\CompanyAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class ItemPacketController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.implode('|', [
                    MenuPermission::CPO_MASTER_PAKET->value,
                    MenuPermission::CPO_VIEW_PAKET_AWAL->value,
                    MenuPermission::CMO_PAKET_USAHA->value,
                ]),
                only: ['index', 'show']
            ),
            new Middleware(
                'permission:'.MenuPermission::CPO_MASTER_PAKET->value,
                except: ['index', 'show']
            ),
        ];
    }

    public function __construct(
        protected ItemPacketService $itemPacketService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            ItemPacketResource::class,
            $this->itemPacketService->list($request),
            ['cache_key' => ItemPacketService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveItemPacketRequest $request): JsonResponse
    {
        $itemPacket = $this->itemPacketService->createItemPacket($request->payload());

        return (new ItemPacketResource($itemPacket))
            ->response()
            ->setStatusCode(201);
    }

    public function show(ItemPacket $itemPacket): JsonResponse
    {
        CompanyAccessGuard::assertCanAccess(
            $itemPacket->company_owner_id !== null
                ? (int) $itemPacket->company_owner_id
                : ($itemPacket->company_id !== null ? (int) $itemPacket->company_id : null),
            allowNull: true
        );

        return (new ItemPacketResource($itemPacket->load(['company', 'packetVendor', 'packet', 'item'])))->response();
    }

    public function update(SaveItemPacketRequest $request, ItemPacket $itemPacket): JsonResponse
    {
        $updated = $this->itemPacketService->updateItemPacket($itemPacket, $request->payload());

        return (new ItemPacketResource($updated))->response();
    }

    public function destroy(ItemPacket $itemPacket): JsonResponse
    {
        $this->itemPacketService->deleteItemPacket($itemPacket);

        return response()->json([
            'message' => 'Item packet deleted successfully.',
        ]);
    }
}
