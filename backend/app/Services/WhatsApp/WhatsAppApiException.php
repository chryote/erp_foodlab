<?php

namespace App\Services\WhatsApp;

use RuntimeException;

/**
 * Represents an upstream Meta Graph API HTTP or connectivity failure.
 */
class WhatsAppApiException extends RuntimeException
{
    /**
     * @param  array<string, mixed>|null  $responsePayload
     */
    public function __construct(
        string $message,
        public readonly ?int $httpStatus = null,
        public readonly ?string $errorCode = null,
        public readonly ?array $responsePayload = null,
        ?\Throwable $previous = null,
    ) {
        parent::__construct($message, 0, $previous);
    }
}
