<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('packet_names')) {
            $now = now();
            $existingPackets = DB::table('packets')
                ->whereNull('deleted_at')
                ->get(['id', 'company_owner_id', 'name']);

            $packetIdByOwnerAndName = [];
            foreach ($existingPackets as $packet) {
                $key = ($packet->company_owner_id ?? 'null').'|'.mb_strtolower(trim((string) $packet->name));
                $packetIdByOwnerAndName[$key] = (int) $packet->id;
            }

            $packetNameToPacketId = [];
            $packetNames = DB::table('packet_names')
                ->orderBy('id')
                ->get(['id', 'company_owner_id', 'name', 'deleted_at']);

            foreach ($packetNames as $packetName) {
                $normalizedName = preg_replace('/\s+/u', ' ', trim((string) $packetName->name)) ?? trim((string) $packetName->name);
                $key = ($packetName->company_owner_id ?? 'null').'|'.mb_strtolower($normalizedName);

                if (isset($packetIdByOwnerAndName[$key])) {
                    $packetNameToPacketId[(int) $packetName->id] = $packetIdByOwnerAndName[$key];
                    continue;
                }

                if ($packetName->deleted_at === null && $normalizedName !== '') {
                    $insertedId = DB::table('packets')->insertGetId([
                        'company_owner_id' => $packetName->company_owner_id,
                        'name' => $normalizedName,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                    $packetIdByOwnerAndName[$key] = (int) $insertedId;
                    $packetNameToPacketId[(int) $packetName->id] = (int) $insertedId;
                }
            }

            if (Schema::hasTable('default_packages')) {
                $itemPacketPacketIds = Schema::hasTable('item_packet')
                    ? DB::table('item_packet')->pluck('packet_id', 'id')
                    : collect();

                $missingPacketRows = DB::table('default_packages')
                    ->whereNull('packet_id')
                    ->get(['id', 'company_owner_id', 'packet_name_id', 'item_packet_id']);

                foreach ($missingPacketRows as $row) {
                    $resolvedPacketId = null;

                    if ($row->item_packet_id !== null) {
                        $fromItemPacket = $itemPacketPacketIds->get($row->item_packet_id);
                        if ($fromItemPacket !== null) {
                            $resolvedPacketId = (int) $fromItemPacket;
                        }
                    }

                    if ($resolvedPacketId === null && $row->packet_name_id !== null) {
                        $resolvedPacketId = $packetNameToPacketId[(int) $row->packet_name_id] ?? null;

                        if ($resolvedPacketId === null) {
                            $sourceNameRow = DB::table('packet_names')
                                ->where('id', $row->packet_name_id)
                                ->first(['company_owner_id', 'name']);

                            if ($sourceNameRow !== null) {
                                $fallbackOwnerId = $sourceNameRow->company_owner_id ?? $row->company_owner_id;
                                $fallbackName = preg_replace('/\s+/u', ' ', trim((string) $sourceNameRow->name)) ?? trim((string) $sourceNameRow->name);
                                $key = ($fallbackOwnerId ?? 'null').'|'.mb_strtolower($fallbackName);

                                if (isset($packetIdByOwnerAndName[$key])) {
                                    $resolvedPacketId = $packetIdByOwnerAndName[$key];
                                } elseif ($fallbackName !== '') {
                                    $resolvedPacketId = (int) DB::table('packets')->insertGetId([
                                        'company_owner_id' => $fallbackOwnerId,
                                        'name' => $fallbackName,
                                        'created_at' => $now,
                                        'updated_at' => $now,
                                    ]);
                                    $packetIdByOwnerAndName[$key] = $resolvedPacketId;
                                }
                            }
                        }
                    }

                    if ($resolvedPacketId !== null) {
                        DB::table('default_packages')
                            ->where('id', $row->id)
                            ->update(['packet_id' => $resolvedPacketId]);
                    }
                }
            }
        }

        Schema::table('default_packages', function (Blueprint $table) {
            $table->dropUnique('dp_owner_brand_vend_cat_ip_active_unique');
            $table->dropUnique('dp_owner_brand_comp_cat_ip_active_unique');
            $table->dropUnique('dp_owner_brand_vend_cat_pkt_active_unique');
            $table->dropUnique('dp_owner_brand_comp_cat_pkt_active_unique');

            $table->dropForeign(['packet_name_id']);
            $table->dropForeign(['packet_id']);
            $table->dropColumn('packet_name_id');
        });

        Schema::table('default_packages', function (Blueprint $table) {
            $table->unsignedBigInteger('packet_id')->nullable(false)->change();

            $table->foreign('packet_id', 'default_packages_packet_id_foreign')
                ->references('id')
                ->on('packets')
                ->restrictOnDelete();

            $table->unique(
                ['company_owner_id', 'brand_name', 'packet_vendor_id', 'packet_category_id', 'item_packet_id', 'active_flag'],
                'dp_owner_brand_vend_cat_ip_active_unique'
            );
            $table->unique(
                ['company_owner_id', 'brand_name', 'company_id', 'packet_category_id', 'item_packet_id', 'active_flag'],
                'dp_owner_brand_comp_cat_ip_active_unique'
            );
            $table->unique(
                ['company_owner_id', 'brand_name', 'packet_vendor_id', 'packet_category_id', 'packet_id', 'active_flag'],
                'dp_owner_brand_vend_cat_pkt_active_unique'
            );
            $table->unique(
                ['company_owner_id', 'brand_name', 'company_id', 'packet_category_id', 'packet_id', 'active_flag'],
                'dp_owner_brand_comp_cat_pkt_active_unique'
            );
        });

        Schema::dropIfExists('packet_names');
    }

    public function down(): void
    {
        Schema::create('packet_names', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('company_owner_id')->nullable();
            $table->string('name', 150);
            $table->timestamps();
            $table->softDeletes();
            $table->unsignedTinyInteger('active_flag')
                ->nullable()
                ->virtualAs('CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END');

            $table->foreign('company_owner_id', 'packet_names_company_owner_id_foreign')
                ->references('id')
                ->on('companies')
                ->restrictOnDelete();

            $table->unique(['company_owner_id', 'name', 'active_flag'], 'packet_names_owner_name_active_unique');
            $table->index(['deleted_at', 'name', 'id'], 'packet_names_del_name_id_idx');
            $table->index(['company_owner_id', 'deleted_at', 'name', 'id'], 'packet_names_owner_del_name_id_idx');
        });

        $packets = DB::table('packets')->orderBy('id')->get(['id', 'company_owner_id', 'name', 'created_at', 'updated_at', 'deleted_at']);
        $packetIdToPacketNameId = [];
        foreach ($packets as $packet) {
            $insertedId = DB::table('packet_names')->insertGetId([
                'company_owner_id' => $packet->company_owner_id,
                'name' => $packet->name,
                'created_at' => $packet->created_at,
                'updated_at' => $packet->updated_at,
                'deleted_at' => $packet->deleted_at,
            ]);
            $packetIdToPacketNameId[(int) $packet->id] = (int) $insertedId;
        }

        Schema::table('default_packages', function (Blueprint $table) {
            $table->dropUnique('dp_owner_brand_vend_cat_ip_active_unique');
            $table->dropUnique('dp_owner_brand_comp_cat_ip_active_unique');
            $table->dropUnique('dp_owner_brand_vend_cat_pkt_active_unique');
            $table->dropUnique('dp_owner_brand_comp_cat_pkt_active_unique');
            $table->dropForeign(['packet_id']);
        });

        Schema::table('default_packages', function (Blueprint $table) {
            $table->unsignedBigInteger('packet_name_id')->nullable()->after('brand_name');
            $table->unsignedBigInteger('packet_id')->nullable()->change();
        });

        foreach ($packetIdToPacketNameId as $packetId => $packetNameId) {
            DB::table('default_packages')
                ->where('packet_id', $packetId)
                ->update(['packet_name_id' => $packetNameId]);
        }

        Schema::table('default_packages', function (Blueprint $table) {
            $table->unsignedBigInteger('packet_name_id')->nullable(false)->change();

            $table->foreign('packet_name_id', 'default_packages_packet_name_id_foreign')
                ->references('id')
                ->on('packet_names')
                ->restrictOnDelete();

            $table->foreign('packet_id', 'default_packages_packet_id_foreign')
                ->references('id')
                ->on('packets')
                ->restrictOnDelete();

            $table->unique(['company_owner_id', 'brand_name', 'packet_name_id', 'packet_vendor_id', 'packet_category_id', 'item_packet_id', 'active_flag'], 'dp_owner_brand_vend_cat_ip_active_unique');
            $table->unique(['company_owner_id', 'brand_name', 'packet_name_id', 'company_id', 'packet_category_id', 'item_packet_id', 'active_flag'], 'dp_owner_brand_comp_cat_ip_active_unique');
            $table->unique(['company_owner_id', 'brand_name', 'packet_name_id', 'packet_vendor_id', 'packet_category_id', 'packet_id', 'active_flag'], 'dp_owner_brand_vend_cat_pkt_active_unique');
            $table->unique(['company_owner_id', 'brand_name', 'packet_name_id', 'company_id', 'packet_category_id', 'packet_id', 'active_flag'], 'dp_owner_brand_comp_cat_pkt_active_unique');
        });
    }
};
