<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('mitras', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_owner_id')
                ->constrained('companies')
                ->restrictOnDelete();
            $table->foreignId('payment_packet_id')
                ->constrained('payment_packets')
                ->restrictOnDelete();
            $table->foreignId('default_package_id')
                ->constrained('default_packages')
                ->restrictOnDelete();
            $table->foreignId('payment_packet_invoice_id')
                ->nullable()
                ->constrained('payment_packet_invoices')
                ->restrictOnDelete();
            $table->foreignId('payment_packet_contract_id')
                ->nullable()
                ->constrained('payment_packet_contracts')
                ->restrictOnDelete();
            $table->string('mitra_code', 50);
            $table->string('payment_type', 30);
            $table->boolean('is_reorder')->default(false);
            $table->string('nik', 16);
            $table->string('name', 150);
            $table->string('jenis_kelamin', 20);
            $table->string('email', 150)->nullable();
            $table->string('phone_number', 30);
            $table->string('wa_number', 30)->nullable();
            $table->text('send_address');
            $table->foreignId('provinsi_id')
                ->constrained('provinsi')
                ->restrictOnDelete();
            $table->foreignId('kabupaten_kota_id')
                ->constrained('kabupaten_kotas')
                ->restrictOnDelete();
            $table->foreignId('kecamatan_id')
                ->constrained('kecamatans')
                ->restrictOnDelete();
            $table->foreignId('kelurahan_id')
                ->constrained('kelurahans')
                ->restrictOnDelete();
            $table->string('latitude_longitude', 100)->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->timestamp('contract_signed_at')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs('CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END');

            $table->unique(['payment_packet_id', 'active_flag'], 'mitras_packet_active_unique');
            $table->unique(['mitra_code', 'active_flag'], 'mitras_code_active_unique');
            $table->index(['company_owner_id', 'deleted_at', 'id'], 'mitras_owner_del_id_idx');
            $table->index(['company_owner_id', 'deleted_at', 'nik'], 'mitras_owner_del_nik_idx');
            $table->index(['company_owner_id', 'deleted_at', 'payment_type', 'id'], 'mitras_owner_del_type_id_idx');
            $table->index(['deleted_at', 'created_at', 'id'], 'mitras_del_created_id_idx');
            $table->index(['deleted_at', 'name', 'id'], 'mitras_del_name_id_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('mitras');
    }
};
