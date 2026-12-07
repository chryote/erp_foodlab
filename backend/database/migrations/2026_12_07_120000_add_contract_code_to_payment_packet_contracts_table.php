<?php

use App\Models\PaymentPacketContract;
use App\Modules\CMO\Support\PacketDocumentCodeGenerator;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payment_packet_contracts', function (Blueprint $table) {
            $table->string('contract_code', 50)->nullable()->after('payment_packet_id');
        });

        $generator = app(PacketDocumentCodeGenerator::class);

        PaymentPacketContract::withTrashed()
            ->with(['paymentPacket.provinsi', 'paymentPacket.kabupatenKota'])
            ->where(function ($query): void {
                $query->whereNull('contract_code')->orWhere('contract_code', '');
            })
            ->orderBy('id')
            ->chunkById(100, function ($contracts) use ($generator): void {
                foreach ($contracts as $contract) {
                    $packet = $contract->paymentPacket;
                    $contract->contract_code = $packet !== null
                        ? $generator->generateContractCode($packet)
                        : $generator->formatCode(PacketDocumentCodeGenerator::PREFIX_CONTRACT, null, null);
                    $contract->saveQuietly();
                }
            });

        Schema::table('payment_packet_contracts', function (Blueprint $table) {
            $table->string('contract_code', 50)->nullable(false)->change();
            $table->unique(['contract_code', 'active_flag'], 'ppc_contract_code_active_unique');
            $table->index(['deleted_at', 'contract_code', 'id'], 'ppc_del_code_id_idx');
        });
    }

    public function down(): void
    {
        Schema::table('payment_packet_contracts', function (Blueprint $table) {
            $table->dropUnique('ppc_contract_code_active_unique');
            $table->dropIndex('ppc_del_code_id_idx');
            $table->dropColumn('contract_code');
        });
    }
};
