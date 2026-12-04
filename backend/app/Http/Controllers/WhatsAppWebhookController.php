<?php

namespace App\Http\Controllers;

use App\Services\WhatsApp\MetaWhatsAppService;
use App\Services\WhatsApp\WhatsAppService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class WhatsAppWebhookController extends Controller
{
    public function __construct(
        protected MetaWhatsAppService $client,
        protected WhatsAppService $whatsAppService,
    ) {}

    /**
     * Handle Meta WhatsApp Cloud API webhook verification (`GET` challenge).
     */
    public function verify(Request $request): Response|JsonResponse
    {
        $mode = $request->query('hub_mode') ?? $request->query('hub.mode');
        $verifyToken = $request->query('hub_verify_token') ?? $request->query('hub.verify_token');
        $challenge = $request->query('hub_challenge') ?? $request->query('hub.challenge');

        if (! $this->client->verifyWebhookChallenge(
            is_string($mode) ? $mode : null,
            is_string($verifyToken) ? $verifyToken : null,
        )) {
            return response()->json([
                'message' => 'Invalid WhatsApp webhook verification token.',
            ], 403);
        }

        return response((string) ($challenge ?? ''), 200, [
            'Content-Type' => 'text/plain',
        ]);
    }

    /**
     * Handle Meta WhatsApp Cloud API webhook events (`POST` status & inbound messages).
     */
    public function handle(Request $request): JsonResponse
    {
        if (! $this->client->verifyWebhookSignature(
            $request->getContent(),
            $request->header('X-Hub-Signature-256'),
        )) {
            return response()->json([
                'message' => 'Invalid Meta webhook signature.',
            ], 403);
        }

        $request->validate([
            'object' => ['sometimes', 'string', 'max:100'],
            'entry' => ['sometimes', 'array'],
        ]);

        $summary = $this->whatsAppService->handleWebhookPayload($request->all());

        return response()->json([
            'status' => 'ok',
            'data' => $summary,
        ]);
    }
}
