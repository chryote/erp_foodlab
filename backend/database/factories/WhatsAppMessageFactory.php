<?php

namespace Database\Factories;

use App\Enums\WhatsAppMessageDirection;
use App\Enums\WhatsAppMessageStatus;
use App\Enums\WhatsAppMessageType;
use App\Models\Company;
use App\Models\WhatsAppMessage;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<WhatsAppMessage>
 */
class WhatsAppMessageFactory extends Factory
{
    protected $model = WhatsAppMessage::class;

    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'wamid' => 'wamid.'.$this->faker->unique()->bothify('HBgMNjI4MTI########VAgARGBI##########'),
            'direction' => WhatsAppMessageDirection::Outbound,
            'message_type' => WhatsAppMessageType::Text,
            'status' => WhatsAppMessageStatus::Sent,
            'phone_number_id' => '100000000000001',
            'recipient_phone' => $this->faker->numerify('62812########'),
            'sender_phone' => null,
            'contact_name' => $this->faker->name(),
            'template_name' => null,
            'template_language' => null,
            'body_text' => $this->faker->sentence(),
            'media_url' => null,
            'media_id' => null,
            'context_type' => null,
            'context_id' => null,
            'payload' => ['preview_url' => false],
            'response_payload' => ['messaging_product' => 'whatsapp'],
            'error_code' => null,
            'error_message' => null,
            'sent_at' => now(),
            'delivered_at' => null,
            'read_at' => null,
            'failed_at' => null,
        ];
    }
}
