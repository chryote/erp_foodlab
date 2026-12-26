<?php

namespace App\Http\Controllers;

use App\Enums\MenuPermission;
use App\Enums\WhatsAppMessageDirection;
use App\Enums\WhatsAppMessageStatus;
use App\Enums\WhatsAppMessageType;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Requests\WhatsApp\SendWhatsAppMediaRequest;
use App\Http\Requests\WhatsApp\SendWhatsAppTemplateRequest;
use App\Http\Requests\WhatsApp\SendWhatsAppTextRequest;
use App\Http\Resources\WhatsAppMessageResource;
use App\Models\WhatsAppMessage;
use App\Services\WhatsApp\WhatsAppService;
use App\Support\CompanyAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class WhatsAppController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.MenuPermission::CMO_PAKET_USAHA->value.'|'.MenuPermission::CHO_KELOLA_USER->value
            ),
        ];
    }

    public function __construct(
        protected WhatsAppService $whatsAppService,
    ) {}

    public function status(): JsonResponse
    {
        return response()->json([
            'data' => $this->whatsAppService->statusSummary(),
        ]);
    }

    public function enums(): JsonResponse
    {
        return response()->json([
            'data' => [
                'direction' => WhatsAppMessageDirection::options(),
                'message_type' => WhatsAppMessageType::options(),
                'status' => WhatsAppMessageStatus::options(),
            ],
        ]);
    }

    public function templates(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'nullable', 'string', 'max:150'],
            'status' => ['sometimes', 'nullable', 'string', 'max:50'],
        ]);

        $templates = $this->whatsAppService->listTemplates(
            $validated['name'] ?? null,
            $validated['status'] ?? null,
        );

        return response()->json([
            'data' => $templates['data'] ?? [],
            'paging' => $templates['paging'] ?? null,
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            WhatsAppMessageResource::class,
            $this->whatsAppService->list($request),
            ['cache_key' => WhatsAppService::CACHE_KEY_LIST]
        );
    }

    public function show(WhatsAppMessage $whatsappMessage): JsonResponse
    {
        CompanyAccessGuard::assertCanAccess(
            $whatsappMessage->company_id !== null ? (int) $whatsappMessage->company_id : null,
            allowNull: true
        );

        return (new WhatsAppMessageResource(
            $whatsappMessage->load(['company'])
        ))->response();
    }

    public function sendText(SendWhatsAppTextRequest $request): JsonResponse
    {
        $message = $this->whatsAppService->sendText($request->validated());

        return (new WhatsAppMessageResource($message))
            ->response()
            ->setStatusCode(201);
    }

    public function sendTemplate(SendWhatsAppTemplateRequest $request): JsonResponse
    {
        $message = $this->whatsAppService->sendTemplate($request->validated());

        return (new WhatsAppMessageResource($message))
            ->response()
            ->setStatusCode(201);
    }

    public function sendMedia(SendWhatsAppMediaRequest $request): JsonResponse
    {
        $message = $this->whatsAppService->sendMedia($request->validated());

        return (new WhatsAppMessageResource($message))
            ->response()
            ->setStatusCode(201);
    }

    public function markRead(WhatsAppMessage $whatsappMessage): JsonResponse
    {
        $updated = $this->whatsAppService->markRead($whatsappMessage);

        return (new WhatsAppMessageResource($updated))->response();
    }

    public function destroy(WhatsAppMessage $whatsappMessage): JsonResponse
    {
        $this->whatsAppService->deleteMessage($whatsappMessage);

        return response()->json([
            'message' => 'WhatsApp message log deleted successfully.',
        ]);
    }
}
