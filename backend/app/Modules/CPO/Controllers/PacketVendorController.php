<?php

namespace App\Modules\CPO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\PacketVendorResource;
use App\Models\PacketVendor;
use App\Modules\CPO\Requests\SavePacketVendorRequest;
use App\Modules\CPO\Services\PacketVendorService;
use App\Support\CompanyAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class PacketVendorController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.implode('|', [
                    MenuPermission::CPO_KELOLA_VENDOR->value,
                    MenuPermission::CPO_MASTER_ITEM->value,
                    MenuPermission::CPO_MASTER_PAKET->value,
                    MenuPermission::CPO_VIEW_PAKET_AWAL->value,
                    MenuPermission::CMO_PAKET_USAHA->value,
                ]),
                only: ['index', 'show']
            ),
            new Middleware(
                'permission:'.implode('|', [
                    MenuPermission::CPO_KELOLA_VENDOR->value,
                    MenuPermission::CPO_MASTER_ITEM->value,
                    MenuPermission::CPO_MASTER_PAKET->value,
                ]),
                only: ['store', 'update', 'destroy']
            ),
        ];
    }

    public function __construct(
        protected PacketVendorService $packetVendorService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            PacketVendorResource::class,
            $this->packetVendorService->list($request),
            ['cache_key' => PacketVendorService::CACHE_KEY_LIST]
        );
    }

    public function store(SavePacketVendorRequest $request): JsonResponse
    {
        $packetVendor = $this->packetVendorService->createPacketVendor($request->payload());

        return (new PacketVendorResource($packetVendor))
            ->response()
            ->setStatusCode(201);
    }

    public function show(PacketVendor $packetVendor): JsonResponse
    {
        CompanyAccessGuard::assertCanAccess(
            $packetVendor->company_owner_id !== null ? (int) $packetVendor->company_owner_id : null,
            allowNull: true
        );

        return (new PacketVendorResource($packetVendor))->response();
    }

    public function update(SavePacketVendorRequest $request, PacketVendor $packetVendor): JsonResponse
    {
        $updated = $this->packetVendorService->updatePacketVendor($packetVendor, $request->payload());

        return (new PacketVendorResource($updated))->response();
    }

    public function destroy(PacketVendor $packetVendor): JsonResponse
    {
        $this->packetVendorService->deletePacketVendor($packetVendor);

        return response()->json([
            'message' => 'Packet vendor deleted successfully.',
        ]);
    }
}
