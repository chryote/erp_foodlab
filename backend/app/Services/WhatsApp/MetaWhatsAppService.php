<?php

namespace App\Services\WhatsApp;

use App\Exceptions\WhatsAppApiException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

/**
 * Low-level HTTP client service for Meta Facebook WhatsApp Cloud API (Graph API).
 */
class MetaWhatsAppService
{
    public function hasCredentials(): bool
    {
        return trim((string) config('whatsapp.access_token', '')) !== ''
            && trim((string) config('whatsapp.phone_number_id', '')) !== '';
    }

    public function isEnabled(): bool
    {
        return (bool) config('whatsapp.enabled', false) && $this->hasCredentials();
    }

    public function shouldSendAutomatically(): bool
    {
        if (! $this->isEnabled()) {
            return false;
        }

        if (app()->runningUnitTests() && ! (bool) config('whatsapp.send_in_tests', false)) {
            return false;
        }

        return true;
    }

    /**
     * Normalize a phone number to E.164 digits without a leading `+` (e.g. `6281234567890`).
     */
    public function normalizePhoneNumber(?string $phone): ?string
    {
        if ($phone === null) {
            return null;
        }

        $trimmed = trim($phone);
        if ($trimmed === '') {
            return null;
        }

        $digits = preg_replace('/\D+/', '', $trimmed) ?? '';
        if ($digits === '') {
            return null;
        }

        if (str_starts_with($digits, '00')) {
            $digits = substr($digits, 2);
        } elseif (str_starts_with($digits, '0')) {
            $countryCode = preg_replace('/\D+/', '', (string) config('whatsapp.default_country_code', '62')) ?? '62';
            $countryCode = $countryCode !== '' ? $countryCode : '62';
            $digits = $countryCode.substr($digits, 1);
        }

        if (preg_match('/^[1-9][0-9]{7,14}$/', $digits) !== 1) {
            return null;
        }

        return $digits;
    }

    public function verifyWebhookChallenge(?string $mode, ?string $verifyToken): bool
    {
        $expectedToken = trim((string) config('whatsapp.webhook_verify_token', ''));
        if ($expectedToken === '' || $mode !== 'subscribe' || $verifyToken === null) {
            return false;
        }

        return hash_equals($expectedToken, trim($verifyToken));
    }

    public function verifyWebhookSignature(string $rawBody, ?string $signatureHeader): bool
    {
        $appSecret = trim((string) config('whatsapp.app_secret', ''));
        if ($appSecret === '' || $signatureHeader === null) {
            return false;
        }

        $header = trim($signatureHeader);
        if (! str_starts_with(strtolower($header), 'sha256=')) {
            return false;
        }

        $provided = strtolower(substr($header, 7));
        if ($provided === '') {
            return false;
        }

        $expected = hash_hmac('sha256', $rawBody, $appSecret);

        return hash_equals($expected, $provided);
    }

    /**
     * @return array<string, mixed>
     */
    public function sendTextMessage(
        string $to,
        string $body,
        bool $previewUrl = false,
        ?string $phoneNumberId = null,
    ): array {
        $recipient = $this->requireNormalizedRecipient($to);

        return $this->postMessage([
            'messaging_product' => 'whatsapp',
            'recipient_type' => 'individual',
            'to' => $recipient,
            'type' => 'text',
            'text' => [
                'preview_url' => $previewUrl,
                'body' => $body,
            ],
        ], $phoneNumberId);
    }

    /**
     * @param  array<int, array<string, mixed>>  $components
     * @return array<string, mixed>
     */
    public function sendTemplateMessage(
        string $to,
        string $templateName,
        ?string $languageCode = null,
        array $components = [],
        ?string $phoneNumberId = null,
    ): array {
        $recipient = $this->requireNormalizedRecipient($to);
        $resolvedLanguage = trim((string) ($languageCode ?? config('whatsapp.default_language', 'id')));
        if ($resolvedLanguage === '') {
            $resolvedLanguage = 'id';
        }

        $templatePayload = [
            'name' => $templateName,
            'language' => [
                'code' => $resolvedLanguage,
            ],
        ];

        if ($components !== []) {
            $templatePayload['components'] = array_values($components);
        }

        return $this->postMessage([
            'messaging_product' => 'whatsapp',
            'recipient_type' => 'individual',
            'to' => $recipient,
            'type' => 'template',
            'template' => $templatePayload,
        ], $phoneNumberId);
    }

    /**
     * @return array<string, mixed>
     */
    public function sendDocumentMessage(
        string $to,
        string $documentUrl,
        ?string $filename = null,
        ?string $caption = null,
        ?string $phoneNumberId = null,
    ): array {
        $recipient = $this->requireNormalizedRecipient($to);

        $document = array_filter([
            'link' => $documentUrl,
            'filename' => $filename !== null && trim($filename) !== '' ? trim($filename) : null,
            'caption' => $caption !== null && trim($caption) !== '' ? trim($caption) : null,
        ], static fn (mixed $value): bool => $value !== null);

        return $this->postMessage([
            'messaging_product' => 'whatsapp',
            'recipient_type' => 'individual',
            'to' => $recipient,
            'type' => 'document',
            'document' => $document,
        ], $phoneNumberId);
    }

    /**
     * @return array<string, mixed>
     */
    public function sendImageMessage(
        string $to,
        string $imageUrl,
        ?string $caption = null,
        ?string $phoneNumberId = null,
    ): array {
        $recipient = $this->requireNormalizedRecipient($to);

        $image = array_filter([
            'link' => $imageUrl,
            'caption' => $caption !== null && trim($caption) !== '' ? trim($caption) : null,
        ], static fn (mixed $value): bool => $value !== null);

        return $this->postMessage([
            'messaging_product' => 'whatsapp',
            'recipient_type' => 'individual',
            'to' => $recipient,
            'type' => 'image',
            'image' => $image,
        ], $phoneNumberId);
    }

    /**
     * @return array<string, mixed>
     */
    public function markMessageAsRead(string $wamid, ?string $phoneNumberId = null): array
    {
        return $this->postMessage([
            'messaging_product' => 'whatsapp',
            'status' => 'read',
            'message_id' => $wamid,
        ], $phoneNumberId);
    }

    /**
     * @param  array<string, mixed>  $query
     * @return array<string, mixed>
     */
    public function listMessageTemplates(?string $wabaId = null, array $query = []): array
    {
        $resolvedWabaId = trim((string) ($wabaId ?? config('whatsapp.business_account_id', '')));
        if ($resolvedWabaId === '') {
            throw new WhatsAppApiException(
                'WHATSAPP_BUSINESS_ACCOUNT_ID belum dikonfigurasi.',
                errorCode: 'missing_business_account_id',
            );
        }

        return $this->requestGraph('GET', "{$resolvedWabaId}/message_templates", [
            'query' => $query,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public function getMediaMetadata(string $mediaId): array
    {
        $trimmed = trim($mediaId);
        if ($trimmed === '') {
            throw new WhatsAppApiException('Media ID tidak boleh kosong.', errorCode: 'invalid_media_id');
        }

        return $this->requestGraph('GET', urlencode($trimmed));
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    private function postMessage(array $payload, ?string $phoneNumberId = null): array
    {
        $resolvedPhoneId = trim((string) ($phoneNumberId ?? config('whatsapp.phone_number_id', '')));
        if ($resolvedPhoneId === '') {
            throw new WhatsAppApiException(
                'WHATSAPP_PHONE_NUMBER_ID belum dikonfigurasi.',
                errorCode: 'missing_phone_number_id',
            );
        }

        return $this->requestGraph('POST', urlencode($resolvedPhoneId).'/messages', [
            'json' => $payload,
        ]);
    }

    /**
     * @param  array{json?: array<string, mixed>, query?: array<string, mixed>}  $options
     * @return array<string, mixed>
     */
    private function requestGraph(string $method, string $relativePath, array $options = []): array
    {
        $token = trim((string) config('whatsapp.access_token', ''));
        if ($token === '') {
            throw new WhatsAppApiException(
                'WHATSAPP_ACCESS_TOKEN belum dikonfigurasi.',
                errorCode: 'missing_access_token',
            );
        }

        $baseUrl = rtrim((string) config('whatsapp.base_url', 'https://graph.facebook.com'), '/');
        $version = trim((string) config('whatsapp.graph_version', 'v22.0'), '/');
        $url = "{$baseUrl}/{$version}/".ltrim($relativePath, '/');
        $timeout = max(1, (int) config('whatsapp.timeout_seconds', 15));

        try {
            $pending = Http::withToken($token)
                ->acceptJson()
                ->timeout($timeout);

            $response = match (strtoupper($method)) {
                'GET' => $pending->get($url, $options['query'] ?? []),
                'POST' => $pending->asJson()->post($url, $options['json'] ?? []),
                default => throw new WhatsAppApiException("Unsupported HTTP method: {$method}"),
            };
        } catch (ConnectionException $exception) {
            throw new WhatsAppApiException(
                'Gagal terhubung ke Meta WhatsApp Cloud API: '.$exception->getMessage(),
                errorCode: 'connection_error',
                previous: $exception,
            );
        }

        $data = $response->json();
        if (! is_array($data)) {
            throw new WhatsAppApiException(
                'Respons Meta WhatsApp Cloud API tidak valid.',
                httpStatus: $response->status(),
                errorCode: 'invalid_response',
            );
        }

        if (! $response->successful() || isset($data['error'])) {
            $error = is_array($data['error'] ?? null) ? $data['error'] : [];
            $errorCode = isset($error['code']) ? (string) $error['code'] : (string) $response->status();
            $message = isset($error['message']) && is_string($error['message'])
                ? $error['message']
                : 'Meta WhatsApp Cloud API menolak permintaan.';

            throw new WhatsAppApiException(
                "Meta WhatsApp API ({$errorCode}): {$message}",
                httpStatus: $response->status(),
                errorCode: $errorCode,
                responsePayload: $data,
            );
        }

        return $data;
    }

    private function requireNormalizedRecipient(string $to): string
    {
        $normalized = $this->normalizePhoneNumber($to);
        if ($normalized === null) {
            throw new WhatsAppApiException(
                'Nomor telepon penerima WhatsApp tidak valid.',
                errorCode: 'invalid_recipient_phone',
            );
        }

        return $normalized;
    }
}
