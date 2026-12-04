<?php

namespace App\Modules\CPO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\DefaultPackageResource;
use App\Models\DefaultPackage;
use App\Modules\CPO\Actions\SaveDefaultPackageWizardAction;
use App\Modules\CPO\Requests\SaveDefaultPackageRequest;
use App\Modules\CPO\Requests\SaveDefaultPackageWizardRequest;
use App\Modules\CPO\Services\DefaultPackageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class DefaultPackageController extends Controller implements HasMiddleware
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
        protected DefaultPackageService $defaultPackageService,
        protected SaveDefaultPackageWizardAction $saveDefaultPackageWizardAction,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            DefaultPackageResource::class,
            $this->defaultPackageService->list($request),
            ['cache_key' => DefaultPackageService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveDefaultPackageRequest $request): JsonResponse
    {
        $defaultPackage = $this->defaultPackageService->createDefaultPackage($request->payload());

        return (new DefaultPackageResource($defaultPackage))
            ->response()
            ->setStatusCode(201);
    }

    public function storeWizard(SaveDefaultPackageWizardRequest $request): JsonResponse
    {
        $defaultPackage = $this->saveDefaultPackageWizardAction->execute($request->payload());

        return (new DefaultPackageResource($defaultPackage))
            ->response()
            ->setStatusCode(201);
    }

    public function updateWizard(SaveDefaultPackageWizardRequest $request, DefaultPackage $defaultPackage): JsonResponse
    {
        $updated = $this->saveDefaultPackageWizardAction->execute($request->payload(), $defaultPackage);

        return (new DefaultPackageResource($updated))->response();
    }

    public function show(DefaultPackage $defaultPackage): JsonResponse
    {
        return (new DefaultPackageResource(
            $defaultPackage->load(['company', 'packetVendor', 'packetCategory', 'packet', 'itemPacket'])
        ))->response();
    }

    public function update(SaveDefaultPackageRequest $request, DefaultPackage $defaultPackage): JsonResponse
    {
        $updated = $this->defaultPackageService->updateDefaultPackage($defaultPackage, $request->payload());

        return (new DefaultPackageResource($updated))->response();
    }

    public function destroy(DefaultPackage $defaultPackage): JsonResponse
    {
        $this->defaultPackageService->deleteDefaultPackage($defaultPackage);

        return response()->json([
            'message' => 'Default package deleted successfully.',
        ]);
    }
}
