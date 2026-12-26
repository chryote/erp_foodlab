<?php

namespace App\Services\WhatsApp;

use App\Enums\WhatsAppMessageDirection;
use App\Enums\WhatsAppMessageStatus;
use App\Enums\WhatsAppMessageType;
use App\Exceptions\WhatsAppApiException;
use App\Jobs\SendWhatsAppMessageJob;
use App\Models\Company;
use App\Models\WhatsAppMessage;
use App\Support\CompanyAccessGuard;
use App\Support\IndexQuery;
use App\Support\InputNormalizer;
use Carbon\Carbon;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class WhatsAppService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:whatsapp:messages:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = ['company'];

    /**
     * @var array<string, int>
     */
    private const STATUS_RANK = [
        'queued' => 1,
        'sent' => 2,
        'delivered' => 3,
        'read' => 4,
    ];

    public function __construct(
        protected MetaWhatsAppService $client,
    ) {}

    /**
     * Return non-sensitive configuration & readiness metadata for the ERP integration.
     *
     * @return array<string, mixed>
     */
    public function statusSummary(): array
    {
        return [
            'enabled' => (bool) config('whatsapp.enabled', false),
            'configured' => $this->client->hasCredentials(),
            'live_dispatch_ready' => $this->client->isEnabled(),
            'graph_version' => (string) config('whatsapp.graph_version', 'v22.0'),
            'has_access_token' => trim((string) config('whatsapp.access_token', '')) !== '',
            'has_app_secret' => trim((string) config('whatsapp.app_secret', '')) !== '',
            'has_webhook_verify_token' => trim((string) config('whatsapp.webhook_verify_token', '')) !== '',
            'phone_number_id_configured' => trim((string) config('whatsapp.phone_number_id', '')) !== '',
            'business_account_id_configured' => trim((string) config('whatsapp.business_account_id', '')) !== '',
            'default_country_code' => (string) config('whatsapp.default_country_code', '62'),
            'default_language' => (string) config('whatsapp.default_language', 'id'),
        ];
    }

    /**
     * @return LengthAwarePaginator|Collection<int, WhatsAppMessage>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations($this->query($request), $request, self::RELATIONS);

        IndexQuery::applyActiveCompanyFilter($query->getEloquentBuilder(), $request);
        CompanyAccessGuard::scopeQuery($query->getEloquentBuilder(), allowNull: true);

        if (IndexQuery::isPaginated($request)) {
            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            /** @var Collection<int, WhatsAppMessage> $cached */
            $cached = Cache::remember(self::CACHE_KEY_LIST, 60, fn () => $query->get());

            return CompanyAccessGuard::filterCollection(
                $cached,
                static fn (WhatsAppMessage $msg): ?int => $msg->company_id !== null ? (int) $msg->company_id : null,
                allowNull: true
            );
        }

        return $query->get();
    }

    /**
     * Fetch approved/available WhatsApp message templates from Meta Graph API.
     *
     * @return array<string, mixed>
     */
    public function listTemplates(?string $name = null, ?string $status = null): array
    {
        $query = array_filter([
            'name' => InputNormalizer::nullableText($name),
            'status' => InputNormalizer::nullableText($status),
        ], static fn (mixed $value): bool => $value !== null);

        try {
            return $this->client->listMessageTemplates(query: $query);
        } catch (WhatsAppApiException $exception) {
            throw ValidationException::withMessages([
                'whatsapp' => [$exception->getMessage()],
            ]);
        }
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function sendText(array $attributes): WhatsAppMessage
    {
        $recipient = $this->requireNormalizedPhone($attributes['to'] ?? null, 'to');
        $body = trim((string) ($attributes['body'] ?? ''));
        $previewUrl = (bool) ($attributes['preview_url'] ?? false);

        return $this->createAndDispatch([
            'company_id' => $attributes['company_id'] ?? null,
            'direction' => WhatsAppMessageDirection::Outbound,
            'message_type' => WhatsAppMessageType::Text,
            'status' => WhatsAppMessageStatus::Queued,
            'phone_number_id' => $this->resolvePhoneNumberId($attributes['phone_number_id'] ?? null),
            'recipient_phone' => $recipient,
            'contact_name' => InputNormalizer::nullableText($attributes['contact_name'] ?? null),
            'body_text' => $body,
            'context_type' => InputNormalizer::nullableText($attributes['context_type'] ?? null),
            'context_id' => $attributes['context_id'] ?? null,
            'payload' => [
                'preview_url' => $previewUrl,
                'body' => $body,
            ],
        ], (bool) ($attributes['queue'] ?? false));
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function sendTemplate(array $attributes): WhatsAppMessage
    {
        $recipient = $this->requireNormalizedPhone($attributes['to'] ?? null, 'to');
        $templateName = InputNormalizer::text((string) ($attributes['template_name'] ?? '')) ?? '';
        $language = InputNormalizer::nullableText($attributes['language'] ?? null)
            ?? (string) config('whatsapp.default_language', 'id');
        $components = is_array($attributes['components'] ?? null) ? array_values($attributes['components']) : [];

        return $this->createAndDispatch([
            'company_id' => $attributes['company_id'] ?? null,
            'direction' => WhatsAppMessageDirection::Outbound,
            'message_type' => WhatsAppMessageType::Template,
            'status' => WhatsAppMessageStatus::Queued,
            'phone_number_id' => $this->resolvePhoneNumberId($attributes['phone_number_id'] ?? null),
            'recipient_phone' => $recipient,
            'contact_name' => InputNormalizer::nullableText($attributes['contact_name'] ?? null),
            'template_name' => $templateName,
            'template_language' => $language,
            'body_text' => InputNormalizer::nullableText($attributes['body_text'] ?? null),
            'context_type' => InputNormalizer::nullableText($attributes['context_type'] ?? null),
            'context_id' => $attributes['context_id'] ?? null,
            'payload' => [
                'template_name' => $templateName,
                'language' => $language,
                'components' => $components,
            ],
        ], (bool) ($attributes['queue'] ?? false));
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function sendMedia(array $attributes): WhatsAppMessage
    {
        $recipient = $this->requireNormalizedPhone($attributes['to'] ?? null, 'to');
        $type = WhatsAppMessageType::from((string) ($attributes['type'] ?? WhatsAppMessageType::Document->value));
        if (! in_array($type, [WhatsAppMessageType::Document, WhatsAppMessageType::Image], true)) {
            throw ValidationException::withMessages([
                'type' => ['Tipe media hanya mendukung document atau image.'],
            ]);
        }

        $mediaUrl = trim((string) ($attributes['media_url'] ?? ''));
        $filename = InputNormalizer::nullableText($attributes['filename'] ?? null);
        $caption = InputNormalizer::nullableText($attributes['caption'] ?? null);

        return $this->createAndDispatch([
            'company_id' => $attributes['company_id'] ?? null,
            'direction' => WhatsAppMessageDirection::Outbound,
            'message_type' => $type,
            'status' => WhatsAppMessageStatus::Queued,
            'phone_number_id' => $this->resolvePhoneNumberId($attributes['phone_number_id'] ?? null),
            'recipient_phone' => $recipient,
            'contact_name' => InputNormalizer::nullableText($attributes['contact_name'] ?? null),
            'body_text' => $caption,
            'media_url' => $mediaUrl,
            'context_type' => InputNormalizer::nullableText($attributes['context_type'] ?? null),
            'context_id' => $attributes['context_id'] ?? null,
            'payload' => array_filter([
                'media_url' => $mediaUrl,
                'filename' => $filename,
                'caption' => $caption,
            ], static fn (mixed $value): bool => $value !== null),
        ], (bool) ($attributes['queue'] ?? false));
    }

    public function dispatchMessage(WhatsAppMessage $message, bool $throwOnApiError = true): WhatsAppMessage
    {
        if (! $this->client->shouldSendAutomatically()) {
            $updated = DB::transaction(function () use ($message): WhatsAppMessage {
                $locked = WhatsAppMessage::query()->lockForUpdate()->findOrFail($message->getKey());
                if ($locked->response_payload === null) {
                    $locked->response_payload = [
                        'mode' => 'dry_run',
                        'reason' => $this->client->isEnabled()
                            ? 'test_mode_skipped'
                            : 'whatsapp_disabled_or_unconfigured',
                    ];
                    $locked->save();
                }

                return $locked;
            });

            Cache::forget(self::CACHE_KEY_LIST);

            return $updated->refresh()->load(self::RELATIONS);
        }

        try {
            $response = $this->sendViaClient($message);
        } catch (WhatsAppApiException $exception) {
            $failed = DB::transaction(function () use ($message, $exception): WhatsAppMessage {
                $locked = WhatsAppMessage::query()->lockForUpdate()->findOrFail($message->getKey());
                $locked->status = WhatsAppMessageStatus::Failed;
                $locked->failed_at = now();
                $locked->error_code = $exception->errorCode;
                $locked->error_message = mb_substr($exception->getMessage(), 0, 500);
                if ($exception->responsePayload !== null) {
                    $locked->response_payload = $exception->responsePayload;
                }
                $locked->save();

                return $locked;
            });

            Cache::forget(self::CACHE_KEY_LIST);

            if ($throwOnApiError) {
                throw ValidationException::withMessages([
                    'whatsapp' => [$exception->getMessage()],
                ]);
            }

            return $failed->refresh()->load(self::RELATIONS);
        }

        $wamid = isset($response['messages'][0]['id']) && is_string($response['messages'][0]['id'])
            ? $response['messages'][0]['id']
            : null;

        $sent = DB::transaction(function () use ($message, $response, $wamid): WhatsAppMessage {
            $locked = WhatsAppMessage::query()->lockForUpdate()->findOrFail($message->getKey());
            $locked->wamid = $wamid ?? $locked->wamid;
            $locked->status = WhatsAppMessageStatus::Sent;
            $locked->sent_at = $locked->sent_at ?? now();
            $locked->failed_at = null;
            $locked->error_code = null;
            $locked->error_message = null;
            $locked->response_payload = $response;
            $locked->save();

            return $locked;
        });

        Cache::forget(self::CACHE_KEY_LIST);

        return $sent->refresh()->load(self::RELATIONS);
    }

    public function markRead(WhatsAppMessage $message): WhatsAppMessage
    {
        CompanyAccessGuard::assertCanAccess(
            $message->company_id !== null ? (int) $message->company_id : null,
            allowNull: true
        );

        if ($message->direction !== WhatsAppMessageDirection::Inbound) {
            throw ValidationException::withMessages([
                'whatsapp_message' => ['Hanya pesan masuk (inbound) yang dapat ditandai sudah dibaca.'],
            ]);
        }

        if ($message->wamid === null || trim($message->wamid) === '') {
            throw ValidationException::withMessages([
                'whatsapp_message' => ['Pesan tidak memiliki ID WhatsApp (wamid).'],
            ]);
        }

        if ($this->client->shouldSendAutomatically()) {
            try {
                $this->client->markMessageAsRead($message->wamid, $message->phone_number_id);
            } catch (WhatsAppApiException $exception) {
                throw ValidationException::withMessages([
                    'whatsapp' => [$exception->getMessage()],
                ]);
            }
        }

        $updated = DB::transaction(function () use ($message): WhatsAppMessage {
            $locked = WhatsAppMessage::query()->lockForUpdate()->findOrFail($message->getKey());
            $locked->status = WhatsAppMessageStatus::Read;
            $locked->read_at = $locked->read_at ?? now();
            $locked->save();

            return $locked;
        });

        Cache::forget(self::CACHE_KEY_LIST);

        return $updated->refresh()->load(self::RELATIONS);
    }

    public function deleteMessage(WhatsAppMessage $message): void
    {
        CompanyAccessGuard::assertCanAccess(
            $message->company_id !== null ? (int) $message->company_id : null,
            allowNull: true
        );

        DB::transaction(function () use ($message): void {
            $locked = WhatsAppMessage::query()->lockForUpdate()->findOrFail($message->getKey());
            $locked->delete();
        });

        Cache::forget(self::CACHE_KEY_LIST);
    }

    /**
     * Process an incoming Meta WhatsApp Cloud API webhook payload (status updates & inbound messages).
     *
     * @param  array<string, mixed>  $payload
     * @return array{processed_statuses: int, processed_messages: int}
     */
    public function handleWebhookPayload(array $payload): array
    {
        $processedStatuses = 0;
        $processedMessages = 0;

        $entries = is_array($payload['entry'] ?? null) ? $payload['entry'] : [];
        if ($entries === []) {
            return [
                'processed_statuses' => 0,
                'processed_messages' => 0,
            ];
        }

        DB::transaction(function () use ($entries, &$processedStatuses, &$processedMessages): void {
            foreach ($entries as $entry) {
                if (! is_array($entry)) {
                    continue;
                }

                $changes = is_array($entry['changes'] ?? null) ? $entry['changes'] : [];
                foreach ($changes as $change) {
                    if (! is_array($change) || ! is_array($change['value'] ?? null)) {
                        continue;
                    }

                    $value = $change['value'];
                    $metadata = is_array($value['metadata'] ?? null) ? $value['metadata'] : [];
                    $phoneNumberId = isset($metadata['phone_number_id']) ? (string) $metadata['phone_number_id'] : null;
                    $displayPhone = $this->client->normalizePhoneNumber(
                        isset($metadata['display_phone_number']) ? (string) $metadata['display_phone_number'] : null
                    );

                    foreach ((is_array($value['statuses'] ?? null) ? $value['statuses'] : []) as $statusEvent) {
                        if (is_array($statusEvent) && $this->applyStatusEvent($statusEvent)) {
                            $processedStatuses++;
                        }
                    }

                    $contactsByWaId = $this->indexContactsByWaId(
                        is_array($value['contacts'] ?? null) ? $value['contacts'] : []
                    );

                    foreach ((is_array($value['messages'] ?? null) ? $value['messages'] : []) as $inboundEvent) {
                        if (is_array($inboundEvent) && $this->ingestInboundMessage(
                            $inboundEvent,
                            $contactsByWaId,
                            $phoneNumberId,
                            $displayPhone
                        )) {
                            $processedMessages++;
                        }
                    }
                }
            }
        });

        if ($processedStatuses > 0 || $processedMessages > 0) {
            Cache::forget(self::CACHE_KEY_LIST);
        }

        return [
            'processed_statuses' => $processedStatuses,
            'processed_messages' => $processedMessages,
        ];
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(WhatsAppMessage::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('company_id'),
                AllowedFilter::exact('direction'),
                AllowedFilter::exact('message_type'),
                AllowedFilter::exact('status'),
                AllowedFilter::exact('recipient_phone'),
                AllowedFilter::exact('wamid'),
                AllowedFilter::exact('template_name'),
                AllowedFilter::callback('date_from', function (Builder $query, mixed $value): void {
                    $date = $this->parseDateFilter($value, 'date_from');
                    if ($date !== null) {
                        $query->whereDate('created_at', '>=', $date);
                    }
                }),
                AllowedFilter::callback('date_to', function (Builder $query, mixed $value): void {
                    $date = $this->parseDateFilter($value, 'date_to');
                    if ($date !== null) {
                        $query->whereDate('created_at', '<=', $date);
                    }
                }),
                AllowedFilter::callback('daterange', function (Builder $query, mixed $value): void {
                    [$from, $to] = $this->parseDateRangeFilter($value);
                    if ($from !== null) {
                        $query->whereDate('created_at', '>=', $from);
                    }
                    if ($to !== null) {
                        $query->whereDate('created_at', '<=', $to);
                    }
                }),
                AllowedFilter::callback('search', function (Builder $query, mixed $value) use ($request): void {
                    IndexQuery::applySearch($query, $value, function (Builder $searchQuery, string $escaped): void {
                        $searchQuery->where(function (Builder $likeQuery) use ($escaped): void {
                            IndexQuery::whereLike($likeQuery, 'recipient_phone', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'sender_phone', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'contact_name', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'body_text', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'template_name', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'wamid', $escaped);
                        });
                    }, request: $request);
                }),
            ])
            ->allowedSorts(['id', 'status', 'direction', 'message_type', 'sent_at', 'delivered_at', 'read_at', 'created_at'])
            ->allowedIncludes(self::RELATIONS)
            ->defaultSort('-id');
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    private function createAndDispatch(array $attributes, bool $queue): WhatsAppMessage
    {
        $resolvedCompanyId = $attributes['company_id'] ?? active_company_id();
        $companyId = $resolvedCompanyId !== null && $resolvedCompanyId !== '' ? (int) $resolvedCompanyId : null;
        CompanyAccessGuard::assertCanAccess($companyId, allowNull: true);

        $message = DB::transaction(function () use ($attributes, $companyId): WhatsAppMessage {
            if ($companyId !== null) {
                $companyExists = Company::query()
                    ->whereNull('deleted_at')
                    ->sharedLock()
                    ->whereKey($companyId)
                    ->exists();

                if (! $companyExists) {
                    throw ValidationException::withMessages([
                        'company_id' => ['Perusahaan yang dipilih tidak valid atau sudah dihapus.'],
                    ]);
                }
            }

            $attributes['company_id'] = $companyId;

            return WhatsAppMessage::query()->create($attributes);
        });

        Cache::forget(self::CACHE_KEY_LIST);

        if ($queue) {
            SendWhatsAppMessageJob::dispatch((int) $message->getKey());

            return $message->load(self::RELATIONS);
        }

        return $this->dispatchMessage($message);
    }

    /**
     * @return array<string, mixed>
     */
    private function sendViaClient(WhatsAppMessage $message): array
    {
        $payload = is_array($message->payload) ? $message->payload : [];

        return match ($message->message_type) {
            WhatsAppMessageType::Text => $this->client->sendTextMessage(
                to: $message->recipient_phone,
                body: (string) ($message->body_text ?? ''),
                previewUrl: (bool) ($payload['preview_url'] ?? false),
                phoneNumberId: $message->phone_number_id,
            ),
            WhatsAppMessageType::Template => $this->client->sendTemplateMessage(
                to: $message->recipient_phone,
                templateName: (string) ($message->template_name ?? ''),
                languageCode: $message->template_language,
                components: is_array($payload['components'] ?? null) ? $payload['components'] : [],
                phoneNumberId: $message->phone_number_id,
            ),
            WhatsAppMessageType::Document => $this->client->sendDocumentMessage(
                to: $message->recipient_phone,
                documentUrl: (string) ($message->media_url ?? ''),
                filename: isset($payload['filename']) ? (string) $payload['filename'] : null,
                caption: $message->body_text,
                phoneNumberId: $message->phone_number_id,
            ),
            WhatsAppMessageType::Image => $this->client->sendImageMessage(
                to: $message->recipient_phone,
                imageUrl: (string) ($message->media_url ?? ''),
                caption: $message->body_text,
                phoneNumberId: $message->phone_number_id,
            ),
            default => throw new WhatsAppApiException(
                "Tipe pesan {$message->message_type->value} belum didukung untuk pengiriman keluar.",
                errorCode: 'unsupported_message_type',
            ),
        };
    }

    /**
     * @param  array<string, mixed>  $statusEvent
     */
    private function applyStatusEvent(array $statusEvent): bool
    {
        $wamid = isset($statusEvent['id']) && is_string($statusEvent['id']) ? trim($statusEvent['id']) : '';
        $rawStatus = isset($statusEvent['status']) && is_string($statusEvent['status']) ? strtolower(trim($statusEvent['status'])) : '';
        if ($wamid === '' || $rawStatus === '') {
            return false;
        }

        $targetStatus = WhatsAppMessageStatus::tryFrom($rawStatus);
        if ($targetStatus === null) {
            return false;
        }

        $message = WhatsAppMessage::query()
            ->whereNull('deleted_at')
            ->where('wamid', $wamid)
            ->lockForUpdate()
            ->first();

        if ($message === null) {
            return false;
        }

        $eventTime = $this->parseWebhookTimestamp($statusEvent['timestamp'] ?? null) ?? now();
        $currentStatusValue = $message->status instanceof \BackedEnum
            ? $message->status->value
            : (string) $message->status;

        if ($targetStatus === WhatsAppMessageStatus::Failed) {
            if (! in_array($currentStatusValue, [WhatsAppMessageStatus::Delivered->value, WhatsAppMessageStatus::Read->value], true)) {
                $message->status = WhatsAppMessageStatus::Failed;
            }
            $message->failed_at = $message->failed_at ?? $eventTime;

            $firstError = is_array($statusEvent['errors'][0] ?? null) ? $statusEvent['errors'][0] : [];
            if (isset($firstError['code'])) {
                $message->error_code = (string) $firstError['code'];
            }
            $errorDetail = $firstError['message'] ?? $firstError['title'] ?? null;
            if (is_string($errorDetail) && trim($errorDetail) !== '') {
                $message->error_message = mb_substr(trim($errorDetail), 0, 500);
            }
        } else {
            $currentRank = self::STATUS_RANK[$currentStatusValue] ?? 0;
            $targetRank = self::STATUS_RANK[$targetStatus->value] ?? 0;
            if ($targetRank >= $currentRank) {
                $message->status = $targetStatus;
            }

            if ($targetStatus === WhatsAppMessageStatus::Sent) {
                $message->sent_at = $message->sent_at ?? $eventTime;
            } elseif ($targetStatus === WhatsAppMessageStatus::Delivered) {
                $message->sent_at = $message->sent_at ?? $eventTime;
                $message->delivered_at = $message->delivered_at ?? $eventTime;
            } elseif ($targetStatus === WhatsAppMessageStatus::Read) {
                $message->sent_at = $message->sent_at ?? $eventTime;
                $message->delivered_at = $message->delivered_at ?? $eventTime;
                $message->read_at = $message->read_at ?? $eventTime;
            }
        }

        $existingResponse = is_array($message->response_payload) ? $message->response_payload : [];
        $existingResponse['last_webhook_status'] = $statusEvent;
        $message->response_payload = $existingResponse;
        $message->save();

        return true;
    }

    /**
     * @param  array<string, mixed>  $inboundEvent
     * @param  array<string, string>  $contactsByWaId
     */
    private function ingestInboundMessage(
        array $inboundEvent,
        array $contactsByWaId,
        ?string $phoneNumberId,
        ?string $displayPhone,
    ): bool {
        $wamid = isset($inboundEvent['id']) && is_string($inboundEvent['id']) ? trim($inboundEvent['id']) : '';
        $sender = $this->client->normalizePhoneNumber(
            isset($inboundEvent['from']) ? (string) $inboundEvent['from'] : null
        );
        if ($wamid === '' || $sender === null) {
            return false;
        }

        $exists = WhatsAppMessage::query()
            ->whereNull('deleted_at')
            ->where('wamid', $wamid)
            ->sharedLock()
            ->exists();

        if ($exists) {
            return false;
        }

        $rawType = isset($inboundEvent['type']) && is_string($inboundEvent['type'])
            ? strtolower(trim($inboundEvent['type']))
            : 'unknown';
        $messageType = WhatsAppMessageType::tryFrom($rawType) ?? WhatsAppMessageType::Unknown;

        $bodyText = $this->extractInboundText($inboundEvent, $rawType);
        $mediaId = $this->extractInboundMediaId($inboundEvent, $rawType);
        $contactName = $contactsByWaId[$sender] ?? ($contactsByWaId[(string) ($inboundEvent['from'] ?? '')] ?? null);
        $eventTime = $this->parseWebhookTimestamp($inboundEvent['timestamp'] ?? null) ?? now();

        $companyId = $phoneNumberId !== null
            ? WhatsAppMessage::query()
                ->whereNull('deleted_at')
                ->where('phone_number_id', $phoneNumberId)
                ->whereNotNull('company_id')
                ->orderByDesc('id')
                ->value('company_id')
            : null;

        WhatsAppMessage::query()->create([
            'company_id' => $companyId !== null ? (int) $companyId : null,
            'wamid' => $wamid,
            'direction' => WhatsAppMessageDirection::Inbound,
            'message_type' => $messageType,
            'status' => WhatsAppMessageStatus::Received,
            'phone_number_id' => $phoneNumberId,
            'recipient_phone' => $displayPhone ?? ($phoneNumberId ?? $sender),
            'sender_phone' => $sender,
            'contact_name' => $contactName,
            'body_text' => $bodyText,
            'media_id' => $mediaId,
            'payload' => $inboundEvent,
            'response_payload' => ['source' => 'meta_webhook'],
            'sent_at' => $eventTime,
        ]);

        return true;
    }

    /**
     * @param  array<int, mixed>  $contacts
     * @return array<string, string>
     */
    private function indexContactsByWaId(array $contacts): array
    {
        $indexed = [];
        foreach ($contacts as $contact) {
            if (! is_array($contact)) {
                continue;
            }

            $waId = isset($contact['wa_id']) ? trim((string) $contact['wa_id']) : '';
            $name = isset($contact['profile']['name']) ? InputNormalizer::nullableText((string) $contact['profile']['name']) : null;
            if ($waId !== '' && $name !== null) {
                $indexed[$waId] = $name;
                $normalized = $this->client->normalizePhoneNumber($waId);
                if ($normalized !== null) {
                    $indexed[$normalized] = $name;
                }
            }
        }

        return $indexed;
    }

    /**
     * @param  array<string, mixed>  $event
     */
    private function extractInboundText(array $event, string $type): ?string
    {
        return match ($type) {
            'text' => InputNormalizer::nullableText(is_string($event['text']['body'] ?? null) ? $event['text']['body'] : null),
            'image', 'document', 'video' => InputNormalizer::nullableText(
                is_string($event[$type]['caption'] ?? null) ? $event[$type]['caption'] : null
            ),
            'interactive' => InputNormalizer::nullableText(
                is_string($event['interactive']['button_reply']['title'] ?? null)
                    ? $event['interactive']['button_reply']['title']
                    : (is_string($event['interactive']['list_reply']['title'] ?? null)
                        ? $event['interactive']['list_reply']['title']
                        : null)
            ),
            default => null,
        };
    }

    /**
     * @param  array<string, mixed>  $event
     */
    private function extractInboundMediaId(array $event, string $type): ?string
    {
        if (! in_array($type, ['image', 'document', 'audio', 'video'], true)) {
            return null;
        }

        $id = $event[$type]['id'] ?? null;

        return is_string($id) && trim($id) !== '' ? trim($id) : null;
    }

    private function requireNormalizedPhone(mixed $rawPhone, string $field): string
    {
        $normalized = $this->client->normalizePhoneNumber(is_string($rawPhone) ? $rawPhone : null);
        if ($normalized === null) {
            throw ValidationException::withMessages([
                $field => ['Nomor telepon WhatsApp tidak valid. Gunakan format 08... atau E.164 (contoh: 6281234567890).'],
            ]);
        }

        return $normalized;
    }

    private function resolvePhoneNumberId(mixed $override): ?string
    {
        if (is_string($override) && trim($override) !== '') {
            return trim($override);
        }

        $configured = trim((string) config('whatsapp.phone_number_id', ''));

        return $configured !== '' ? $configured : null;
    }

    private function parseWebhookTimestamp(mixed $raw): ?Carbon
    {
        if (is_numeric($raw)) {
            return Carbon::createFromTimestamp((int) $raw);
        }

        if (is_string($raw) && trim($raw) !== '') {
            try {
                return Carbon::parse(trim($raw));
            } catch (\Throwable) {
                return null;
            }
        }

        return null;
    }

    private function parseDateFilter(mixed $value, string $field): ?string
    {
        if (is_array($value)) {
            throw ValidationException::withMessages([
                $field => ["The {$field} filter must be a valid date in YYYY-MM-DD format."],
            ]);
        }

        $raw = trim((string) $value);
        if ($raw === '') {
            return null;
        }

        $parsed = \DateTimeImmutable::createFromFormat('!Y-m-d', $raw);
        if ($parsed === false || $parsed->format('Y-m-d') !== $raw) {
            throw ValidationException::withMessages([
                $field => ["The {$field} filter must match the format YYYY-MM-DD."],
            ]);
        }

        return $raw;
    }

    /**
     * @return array{0: ?string, 1: ?string}
     */
    private function parseDateRangeFilter(mixed $value): array
    {
        if (is_array($value)) {
            if (array_key_exists('from', $value) || array_key_exists('to', $value) || array_key_exists('start', $value) || array_key_exists('end', $value)) {
                $from = $this->parseDateFilter($value['from'] ?? $value['start'] ?? null, 'daterange');
                $to = $this->parseDateFilter($value['to'] ?? $value['end'] ?? null, 'daterange');

                return [$from, $to];
            }

            $parts = array_values($value);
        } else {
            $raw = trim((string) $value);
            if ($raw === '') {
                return [null, null];
            }

            $parts = preg_split('/\s*(?:\.\.|\/|,|\s+-\s+|\s+to\s+)\s*/i', $raw) ?: [];
        }

        if (count($parts) === 1) {
            $single = $this->parseDateFilter($parts[0], 'daterange');

            return [$single, $single];
        }

        if (count($parts) === 2) {
            return [
                $this->parseDateFilter($parts[0], 'daterange'),
                $this->parseDateFilter($parts[1], 'daterange'),
            ];
        }

        throw ValidationException::withMessages([
            'daterange' => ['The daterange filter must be a YYYY-MM-DD date or a pair of YYYY-MM-DD dates.'],
        ]);
    }
}
