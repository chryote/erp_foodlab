<?php

namespace App\Models;

use App\Enums\ItemType;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Laravel\Scout\Searchable;

class Item extends Model
{
    use HasFactory, Searchable, SoftDeletes;

    protected $table = 'items';

    protected $fillable = [
        'company_owner_id',
        'company_id',
        'packet_vendor_id',
        'code',
        'name',
        'type',
        'weight',
    ];

    protected $hidden = [
        'active_flag',
    ];

    protected function casts(): array
    {
        return [
            'company_owner_id' => 'integer',
            'company_id' => 'integer',
            'packet_vendor_id' => 'integer',
            'type' => ItemType::class,
            'weight' => 'float',
        ];
    }

    public function companyOwner(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'company_owner_id');
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function packetVendor(): BelongsTo
    {
        return $this->belongsTo(PacketVendor::class);
    }

    public function itemPackets(): HasMany
    {
        return $this->hasMany(ItemPacket::class);
    }

    public function ingredients(): HasMany
    {
        return $this->hasMany(Ingredient::class);
    }

    public function paymentPacketItems(): HasMany
    {
        return $this->hasMany(PaymentPacketItem::class, 'item_id');
    }

    public function packets(): BelongsToMany
    {
        return $this->belongsToMany(Packet::class, 'item_packet')
            ->wherePivotNull('deleted_at')
            ->withPivot(['id', 'company_id', 'packet_vendor_id', 'quantity', 'deleted_at'])
            ->withTimestamps();
    }

    /**
     * @return array<string, mixed>
     */
    public function toSearchableArray(): array
    {
        return [
            'id' => $this->id,
            'company_owner_id' => $this->company_owner_id,
            'company_id' => $this->company_id,
            'packet_vendor_id' => $this->packet_vendor_id,
            'code' => $this->code,
            'name' => $this->name,
            'type' => $this->type instanceof ItemType ? $this->type->value : $this->type,
            'weight' => (float) ($this->weight ?? 0),
        ];
    }
}
