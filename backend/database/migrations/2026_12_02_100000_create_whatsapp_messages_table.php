<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('whatsapp_messages', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('company_id')->nullable();
            $table->string('wamid', 191)->nullable();
            $table->string('direction', 20);
            $table->string('message_type', 30);
            $table->string('status', 30)->default('queued');
            $table->string('phone_number_id', 64)->nullable();
            $table->string('recipient_phone', 32);
            $table->string('sender_phone', 32)->nullable();
            $table->string('contact_name', 150)->nullable();
            $table->string('template_name', 150)->nullable();
            $table->string('template_language', 20)->nullable();
            $table->text('body_text')->nullable();
            $table->string('media_url', 2048)->nullable();
            $table->string('media_id', 128)->nullable();
            $table->string('context_type', 100)->nullable();
            $table->unsignedBigInteger('context_id')->nullable();
            $table->json('payload')->nullable();
            $table->json('response_payload')->nullable();
            $table->string('error_code', 64)->nullable();
            $table->string('error_message', 500)->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->timestamp('delivered_at')->nullable();
            $table->timestamp('read_at')->nullable();
            $table->timestamp('failed_at')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs('CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END');

            $table->foreign('company_id', 'whatsapp_messages_company_id_foreign')
                ->references('id')
                ->on('companies')
                ->restrictOnDelete();

            $table->unique(['wamid', 'active_flag'], 'wa_messages_wamid_active_unique');
            $table->index(['company_id', 'deleted_at', 'direction', 'id'], 'wa_msg_comp_del_dir_id_idx');
            $table->index(['company_id', 'deleted_at', 'status', 'id'], 'wa_msg_comp_del_status_id_idx');
            $table->index(['deleted_at', 'recipient_phone', 'id'], 'wa_msg_del_recipient_id_idx');
            $table->index(['deleted_at', 'created_at', 'id'], 'wa_msg_del_created_id_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('whatsapp_messages');
    }
};
