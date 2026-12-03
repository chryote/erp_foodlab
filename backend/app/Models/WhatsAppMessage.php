<?php

namespace App\Models;

use App\Enums\WhatsAppMessageDirection;
use App\Enums\WhatsAppMessageStatus;
use App\Enums\WhatsAppMessageType;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class WhatsAppMessage extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'whatsapp_messages';

    protected $fillable = [
        'company_id',
        'wamid',
        'direction',
        'message_type',
        'status',
        'phone_number_id',
        'recipient_phone',
        'sender_phone',
        'contact_name',
        'template_name',
        'template_language',
        'body_text',
        'media_url',
        'media_id',
        'context_type',
        'context_id',
        'payload',
        'response_payload',
        'error_code',
        'error_message',
        'sent_at',
        'delivered_at',
        'read_at',
        'failed_at',
    ];

    protected $hidden = [
        'active_flag',
    ];

    protected function casts(): array
    {
        return [
            'company_id' => 'integer',
            'direction' => WhatsAppMessageDirection::class,
            'message_type' => WhatsAppMessageType::class,
            'status' => WhatsAppMessageStatus::class,
            'context_id' => 'integer',
            'payload' => 'array',
            'response_payload' => 'array',
            'sent_at' => 'datetime',
            'delivered_at' => 'datetime',
            'read_at' => 'datetime',
            'failed_at' => 'datetime',
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'company_id');
    }
}
