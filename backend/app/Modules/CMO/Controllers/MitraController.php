<?php

namespace App\Modules\CMO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\MitraResource;
use App\Models\Mitra;
use App\Modules\CMO\Requests\SaveMitraRequest;
use App\Modules\CMO\Services\MitraService;
use App\Support\CompanyAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class MitraController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware('permission:'.MenuPermission::CMO_PAKET_USAHA->value),
        ];
    }

    public function __construct(
        protected MitraService $mitraService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            MitraResource::class,
            $this->mitraService->list($request),
            ['cache_key' => MitraService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveMitraRequest $request): JsonResponse
    {
        $mitra = $this->mitraService->createMitra($request->payload());

        return (new MitraResource($mitra))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Mitra $mitra): JsonResponse
    {
        CompanyAccessGuard::assertCanAccess((int) $mitra->company_owner_id);

        $loaded = $mitra->load([
            'companyOwner',
            'paymentPacket',
            'defaultPackage.packet',
            'defaultPackage.packetVendor',
            'paymentPacketInvoice',
            'paymentPacketContract.primaryDocument',
            'provinsi',
            'kabupatenKota',
            'kecamatan',
            'kelurahan',
        ]);

        return (new MitraResource($loaded))->response();
    }

    public function update(SaveMitraRequest $request, Mitra $mitra): JsonResponse
    {
        $updated = $this->mitraService->updateMitra($mitra, $request->payload());

        return (new MitraResource($updated))->response();
    }

    public function destroy(Mitra $mitra): JsonResponse
    {
        $this->mitraService->deleteMitra($mitra);

        return response()->json([
            'message' => 'Mitra deleted successfully.',
        ]);
    }
}
