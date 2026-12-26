<?php

namespace App\Modules\CMO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\ExpeditionDeliveryFeeResource;
use App\Models\DefaultPackage;
use App\Models\ExpeditionDeliveryFee;
use App\Modules\CMO\Requests\SaveExpeditionDeliveryFeeRequest;
use App\Modules\CMO\Services\ExpeditionDeliveryFeeService;
use App\Support\CompanyAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;
use Illuminate\Validation\Rule;

class ExpeditionDeliveryFeeController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.MenuPermission::CMO_INPUT_EKSPEDISI->value.'|'.MenuPermission::CMO_PAKET_USAHA->value,
                only: ['index', 'show', 'quote']
            ),
            new Middleware(
                'permission:'.MenuPermission::CMO_INPUT_EKSPEDISI->value,
                only: ['store', 'update', 'destroy']
            ),
        ];
    }

    public function __construct(
        protected ExpeditionDeliveryFeeService $deliveryFeeService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            ExpeditionDeliveryFeeResource::class,
            $this->deliveryFeeService->list($request),
            ['cache_key' => ExpeditionDeliveryFeeService::CACHE_KEY_LIST]
        );
    }

    public function quote(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'provinsi_id' => ['sometimes', 'nullable', 'integer', Rule::exists('provinsi', 'id')->whereNull('deleted_at')],
            'kabupaten_kota_id' => ['sometimes', 'nullable', 'integer', Rule::exists('kabupaten_kotas', 'id')->whereNull('deleted_at')],
            'default_package_id' => ['sometimes', 'nullable', 'integer', Rule::exists('default_packages', 'id')->whereNull('deleted_at')],
            'weight' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:99999999.99', 'decimal:0,2'],
            'company_owner_id' => ['sometimes', 'nullable', 'integer', Rule::exists('companies', 'id')->whereNull('deleted_at')],
        ]);

        if (! isset($validated['provinsi_id']) || $validated['provinsi_id'] === null) {
            return response()->json([
                'data' => [],
            ]);
        }

        $weight = array_key_exists('weight', $validated) && $validated['weight'] !== null
            ? (float) $validated['weight']
            : 0.0;

        if (
            (! array_key_exists('weight', $validated) || $validated['weight'] === null)
            && isset($validated['default_package_id'])
        ) {
            $package = DefaultPackage::query()
                ->whereNull('deleted_at')
                ->find((int) $validated['default_package_id']);
            $weight = (float) ($package?->weight ?? 0);
        }

        $quotes = $this->deliveryFeeService->quoteForExpeditions(
            (int) $validated['provinsi_id'],
            isset($validated['kabupaten_kota_id']) ? (int) $validated['kabupaten_kota_id'] : null,
            $weight,
            isset($validated['company_owner_id']) ? (int) $validated['company_owner_id'] : null,
        );

        return response()->json([
            'data' => $quotes,
        ]);
    }

    public function store(SaveExpeditionDeliveryFeeRequest $request): JsonResponse
    {
        $fee = $this->deliveryFeeService->createDeliveryFee($request->payload());

        return (new ExpeditionDeliveryFeeResource($fee))
            ->response()
            ->setStatusCode(201);
    }

    public function show(ExpeditionDeliveryFee $expeditionDeliveryFee): JsonResponse
    {
        $expeditionDeliveryFee->loadMissing('expedition');
        CompanyAccessGuard::assertCanAccess(
            $expeditionDeliveryFee->expedition?->company_owner_id !== null
                ? (int) $expeditionDeliveryFee->expedition->company_owner_id
                : null,
            allowNull: true
        );

        return (new ExpeditionDeliveryFeeResource(
            $expeditionDeliveryFee->load(['expedition', 'provinsi', 'kabupatenKota'])
        ))->response();
    }

    public function update(
        SaveExpeditionDeliveryFeeRequest $request,
        ExpeditionDeliveryFee $expeditionDeliveryFee
    ): JsonResponse {
        $updated = $this->deliveryFeeService->updateDeliveryFee($expeditionDeliveryFee, $request->payload());

        return (new ExpeditionDeliveryFeeResource($updated))->response();
    }

    public function destroy(ExpeditionDeliveryFee $expeditionDeliveryFee): JsonResponse
    {
        $this->deliveryFeeService->deleteDeliveryFee($expeditionDeliveryFee);

        return response()->json([
            'message' => 'Expedition delivery fee deleted successfully.',
        ]);
    }
}
