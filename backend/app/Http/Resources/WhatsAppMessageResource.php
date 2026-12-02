<?php

namespace App\Http\Resources;

use App\Models\WhatsAppMessage;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin WhatsAppMessage */
class WhatsAppMessageResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'company_id' => $this->company_id !== null ? (int) $this->company_id : null,
            'wamid' => $this->wamid,
            'direction' => $this->direction instanceof \BackedEnum ? $this->direction->value : $this->direction,
            'message_type' => $this->message_type instanceof \BackedEnum ? $this->message_type->value : $this->message_type,
            'status' => $this->status instanceof \BackedEnum ? $this->status->value : $this->status,
            'phone_number_id' => $this->phone_number_id,
            'recipient_phone' => $this->recipient_phone,
            'sender_phone' => $this->sender_phone,
            'contact_name' => $this->contact_name,
            'template_name' => $this->template_name,
            'template_language' => $this->template_language,
            'body_text' => $this->body_text,
            'media_url' => $this->media_url,
            'media_id' => $this->media_id,
            'context_type' => $this->context_type,
            'context_id' => $this->context_id !== null ? (int) $this->context_id : null,
            'payload' => $this->payload,
            'response_payload' => $this->response_payload,
            'error_code' => $this->error_code,
            'error_message' => $this->error_message,
            'sent_at' => $this->sent_at?->toISOString(),
            'delivered_at' => $this->delivered_at?->toISOString(),
            'read_at' => $this->read_at?->toISOString(),
            'failed_at' => $this->failed_at?->toISOString(),
            'company' => $this->whenLoaded('company', fn ($company) => $company !== null ? new CompanyResource($company) : null),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
        ];
    }
}
