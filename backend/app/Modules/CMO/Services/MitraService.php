<?php

namespace App\Modules\CMO\Services;

use App\Enums\PaymentInvoiceStatus;
use App\Enums\PaymentType;
use App\Models\DefaultPackage;
use App\Models\KabupatenKota;
use App\Models\Kecamatan;
use App\Models\Kelurahan;
use App\Models\Mitra;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketContract;
use App\Models\PaymentPacketInvoice;
use App\Models\Provinsi;
use App\Modules\CMO\Actions\SyncMitraFromPaymentPacketAction;
use App\Modules\CMO\Support\PacketDocumentCodeGenerator;
use App\Support\CompanyAccessGuard;
use App\Support\CompanyOwnerScope;
use App\Support\IndexQuery;
use App\Support\InputNormalizer;
use App\Support\WriteGuard;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class MitraService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cmo:mitras:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = [
        'companyOwner',
        'paymentPacket',
        'defaultPackage',
        'paymentPacketInvoice',
        'paymentPacketContract',
        'provinsi',
        'kabupatenKota',
        'kecamatan',
        'kelurahan',
    ];

    /**
     * @return LengthAwarePaginator|Collection<int, Mitra>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations($this->query($request), $request, self::RELATIONS);

        $ownerId = CompanyOwnerScope::applyListFilter($query->getEloquentBuilder(), $request);

        if (IndexQuery::isPaginated($request)) {
            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            /** @var Collection<int, Mitra> $cached */
            $cached = Cache::remember(
                CompanyOwnerScope::listCacheKey(self::CACHE_KEY_LIST, $ownerId),
                60,
                fn () => $query->get()
            );

            return CompanyAccessGuard::filterCollection($cached, static fn (Mitra $mitra): int => (int) $mitra->company_owner_id);
        }

        return $query->get();
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createMitra(array $attributes): Mitra
    {
        $attributes = $this->normalizeAttributes($attributes);
        $paymentPacketId = (int) ($attributes['payment_packet_id'] ?? 0);

        $mitra = DB::transaction(function () use ($attributes, $paymentPacketId): Mitra {
            [
                'packet' => $packet,
                'paidInvoice' => $paidInvoice,
                'signedContract' => $signedContract,
            ] = $this->assertQualifiedPaymentPacket($paymentPacketId);

            $this->assertPaymentPacketUnique($paymentPacketId);

            $companyOwnerId = CompanyOwnerScope::resolveId($attributes) ?? (int) $packet->company_owner_id;
            CompanyAccessGuard::assertCanAccess($companyOwnerId);
            if ($companyOwnerId !== (int) $packet->company_owner_id) {
                throw ValidationException::withMessages([
                    'company_owner_id' => ['Perusahaan pemilik harus sesuai dengan paket pembayaran yang dipilih.'],
                ]);
            }

            if (array_key_exists('is_reorder', $attributes) && (bool) $attributes['is_reorder']) {
                throw ValidationException::withMessages([
                    'is_reorder' => ['Mitra hanya berlaku untuk transaksi baru (non-reorder).'],
                ]);
            }

            $merged = $this->mergePacketDefaults($attributes, $packet, $paidInvoice, $signedContract);

            if (array_key_exists('mitra_code', $merged) && $merged['mitra_code'] !== null && trim((string) $merged['mitra_code']) !== '') {
                $mitraCode = strtoupper(InputNormalizer::text((string) $merged['mitra_code']) ?? '');
                $this->assertMitraCodeUnique($mitraCode);
                $merged['mitra_code'] = $mitraCode;
            } else {
                $merged['mitra_code'] = app(PacketDocumentCodeGenerator::class)->generateMitraCode($packet);
            }

            $this->assertActiveRelationsAndHierarchy($merged, $packet);

            return Mitra::query()->create($merged);
        });

        $this->forgetDependentCaches((int) $mitra->company_owner_id);

        return $mitra->load(self::RELATIONS);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateMitra(Mitra $mitra, array $attributes): Mitra
    {
        $attributes = $this->normalizeAttributes($attributes);
        $oldOwnerId = (int) $mitra->company_owner_id;
        CompanyAccessGuard::assertCanAccess($oldOwnerId);
        if (array_key_exists('company_owner_id', $attributes) && $attributes['company_owner_id'] !== null) {
            CompanyAccessGuard::assertCanAccess((int) $attributes['company_owner_id']);
        }

        $updated = DB::transaction(function () use ($mitra, $attributes): Mitra {
            $locked = Mitra::query()->lockForUpdate()->findOrFail($mitra->getKey());

            $targetPacketId = (int) ($attributes['payment_packet_id'] ?? $locked->payment_packet_id);
            [
                'packet' => $packet,
                'paidInvoice' => $paidInvoice,
                'signedContract' => $signedContract,
            ] = $this->assertQualifiedPaymentPacket($targetPacketId);

            if ($targetPacketId !== (int) $locked->payment_packet_id) {
                $this->assertPaymentPacketUnique($targetPacketId, $locked->getKey());
            }

            if (array_key_exists('company_owner_id', $attributes)) {
                if ($attributes['company_owner_id'] === null || (int) $attributes['company_owner_id'] !== (int) $packet->company_owner_id) {
                    throw ValidationException::withMessages([
                        'company_owner_id' => ['Perusahaan pemilik harus sesuai dengan paket pembayaran yang dipilih.'],
                    ]);
                }
            }
            $attributes['company_owner_id'] = (int) $packet->company_owner_id;

            if (array_key_exists('is_reorder', $attributes) && (bool) $attributes['is_reorder']) {
                throw ValidationException::withMessages([
                    'is_reorder' => ['Mitra hanya berlaku untuk transaksi baru (non-reorder).'],
                ]);
            }

            if (array_key_exists('mitra_code', $attributes) && $attributes['mitra_code'] !== null) {
                $mitraCode = strtoupper(InputNormalizer::text((string) $attributes['mitra_code']) ?? '');
                $this->assertMitraCodeUnique($mitraCode, $locked->getKey());
                $attributes['mitra_code'] = $mitraCode;
            }

            $effective = [
                'company_owner_id' => (int) $packet->company_owner_id,
                'default_package_id' => (int) ($attributes['default_package_id'] ?? $locked->default_package_id),
                'payment_packet_invoice_id' => array_key_exists('payment_packet_invoice_id', $attributes)
                    ? $attributes['payment_packet_invoice_id']
                    : ($targetPacketId !== (int) $locked->payment_packet_id ? (int) $paidInvoice->getKey() : $locked->payment_packet_invoice_id),
                'payment_packet_contract_id' => array_key_exists('payment_packet_contract_id', $attributes)
                    ? $attributes['payment_packet_contract_id']
                    : ($targetPacketId !== (int) $locked->payment_packet_id ? (int) $signedContract->getKey() : $locked->payment_packet_contract_id),
                'provinsi_id' => (int) ($attributes['provinsi_id'] ?? $locked->provinsi_id),
                'kabupaten_kota_id' => (int) ($attributes['kabupaten_kota_id'] ?? $locked->kabupaten_kota_id),
                'kecamatan_id' => (int) ($attributes['kecamatan_id'] ?? $locked->kecamatan_id),
                'kelurahan_id' => (int) ($attributes['kelurahan_id'] ?? $locked->kelurahan_id),
            ];

            $this->assertActiveRelationsAndHierarchy($effective, $packet);

            $locked->update($attributes);

            return $locked;
        });

        $newOwnerId = (int) $updated->company_owner_id;
        $this->forgetDependentCaches($oldOwnerId);
        if ($newOwnerId !== $oldOwnerId) {
            $this->forgetDependentCaches($newOwnerId);
        }

        return $updated->refresh()->load(self::RELATIONS);
    }

    public function deleteMitra(Mitra $mitra): void
    {
        CompanyAccessGuard::assertCanAccess((int) $mitra->company_owner_id);

        $ownerId = DB::transaction(function () use ($mitra): int {
            $locked = Mitra::query()->lockForUpdate()->findOrFail($mitra->getKey());
            $ownerId = (int) $locked->company_owner_id;
            $locked->delete();

            return $ownerId;
        });

        $this->forgetDependentCaches($ownerId);
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(Mitra::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('company_owner_id'),
                AllowedFilter::exact('payment_packet_id'),
                AllowedFilter::exact('default_package_id'),
                AllowedFilter::exact('payment_type'),
                AllowedFilter::callback('is_reorder', function (Builder $query, mixed $value): void {
                    $parsed = filter_var($value, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
                    if ($parsed !== null) {
                        $query->where('is_reorder', $parsed);
                    }
                }),
                AllowedFilter::exact('provinsi_id'),
                AllowedFilter::exact('kabupaten_kota_id'),
                AllowedFilter::exact('kecamatan_id'),
                AllowedFilter::exact('kelurahan_id'),
                ...$this->likeFilters(['mitra_code', 'nik', 'name', 'email', 'phone_number', 'wa_number']),
                AllowedFilter::callback('brand_name', function (Builder $query, mixed $value): void {
                    if (is_array($value)) {
                        return;
                    }

                    $trimmed = InputNormalizer::nullableText((string) $value);
                    if ($trimmed === null) {
                        return;
                    }

                    $query->whereHas('defaultPackage', static function (Builder $dpQuery) use ($trimmed): void {
                        $dpQuery->whereRaw('LOWER(brand_name) = ?', [mb_strtolower($trimmed)]);
                    });
                }),
                AllowedFilter::callback('search', function (Builder $query, mixed $value) use ($request): void {
                    IndexQuery::applySearch($query, $value, function (Builder $searchQuery, string $escaped): void {
                        $searchQuery->where(function (Builder $likeQuery) use ($escaped): void {
                            IndexQuery::whereLike($likeQuery, 'mitra_code', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'name', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'nik', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'email', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'phone_number', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'wa_number', $escaped);
                        });
                    }, request: $request);
                }),
            ])
            ->allowedSorts([
                'id',
                'mitra_code',
                'name',
                'payment_type',
                'paid_at',
                'contract_signed_at',
                'created_at',
                'updated_at',
            ])
            ->allowedIncludes([
                ...self::RELATIONS,
                'defaultPackage.packet',
                'defaultPackage.packetVendor',
                'defaultPackage.ingredients',
                'defaultPackage.ingredients.item',
                'paymentPacketContract.primaryDocument',
            ])
            ->defaultSort('-created_at', '-id');
    }

    /**
     * @param  list<string>  $columns
     * @return list<AllowedFilter>
     */
    private function likeFilters(array $columns): array
    {
        return array_map(
            static fn (string $column): AllowedFilter => AllowedFilter::callback($column, function (Builder $query, mixed $value) use ($column): void {
                if (is_array($value)) {
                    return;
                }

                $escaped = IndexQuery::escapeLike($value);
                if ($escaped === null) {
                    return;
                }

                IndexQuery::whereLike($query, $column, $escaped);
            }),
            $columns
        );
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function normalizeAttributes(array $attributes): array
    {
        foreach (['mitra_code', 'nik', 'name', 'jenis_kelamin', 'phone_number', 'send_address'] as $field) {
            if (array_key_exists($field, $attributes) && $attributes[$field] !== null) {
                $attributes[$field] = InputNormalizer::text((string) $attributes[$field]) ?? '';
            }
        }

        foreach (['email', 'wa_number', 'latitude_longitude'] as $nullableField) {
            if (array_key_exists($nullableField, $attributes)) {
                $normalizedValue = $attributes[$nullableField] !== null
                    ? InputNormalizer::nullableText((string) $attributes[$nullableField])
                    : null;

                $attributes[$nullableField] = $nullableField === 'email' && $normalizedValue !== null
                    ? mb_strtolower($normalizedValue)
                    : $normalizedValue;
            }
        }

        foreach ([
            'company_owner_id',
            'payment_packet_id',
            'default_package_id',
            'payment_packet_invoice_id',
            'payment_packet_contract_id',
            'provinsi_id',
            'kabupaten_kota_id',
            'kecamatan_id',
            'kelurahan_id',
        ] as $intField) {
            if (array_key_exists($intField, $attributes) && $attributes[$intField] !== null) {
                $attributes[$intField] = (int) $attributes[$intField];
            }
        }

        if (array_key_exists('is_reorder', $attributes)) {
            $attributes['is_reorder'] = filter_var($attributes['is_reorder'], FILTER_VALIDATE_BOOLEAN);
        }

        return $attributes;
    }

    /**
     * @return array{packet: PaymentPacket, paidInvoice: PaymentPacketInvoice, signedContract: PaymentPacketContract}
     */
    private function assertQualifiedPaymentPacket(int $paymentPacketId): array
    {
        $packet = PaymentPacket::query()
            ->with(['provinsi', 'kabupatenKota'])
            ->whereNull('deleted_at')
            ->sharedLock()
            ->find($paymentPacketId);

        if ($packet === null) {
            throw ValidationException::withMessages([
                'payment_packet_id' => ['The selected payment packet is invalid or has been deleted.'],
            ]);
        }

        if ($packet->is_reorder) {
            throw ValidationException::withMessages([
                'payment_packet_id' => ['Mitra hanya dapat dibuat dari paket pembayaran baru (bukan reorder).'],
            ]);
        }

        $paymentTypeValue = $packet->payment_type instanceof PaymentType
            ? $packet->payment_type->value
            : (string) $packet->payment_type;

        if (! in_array($paymentTypeValue, SyncMitraFromPaymentPacketAction::QUALIFIED_PAYMENT_TYPES, true)) {
            throw ValidationException::withMessages([
                'payment_packet_id' => ['Mitra hanya dapat dibuat dari paket pembayaran Pelunasan atau Langsung Lunas.'],
            ]);
        }

        $paidInvoice = PaymentPacketInvoice::query()
            ->where('payment_packet_id', $packet->getKey())
            ->where('payment_status', PaymentInvoiceStatus::Paid->value)
            ->whereNull('deleted_at')
            ->sharedLock()
            ->latest('id')
            ->first();

        if ($paidInvoice === null) {
            throw ValidationException::withMessages([
                'payment_packet_id' => ['Paket pembayaran belum memiliki invoice yang berstatus lunas.'],
            ]);
        }

        $signedContract = PaymentPacketContract::query()
            ->where('payment_packet_id', $packet->getKey())
            ->where('is_signed', true)
            ->whereNull('deleted_at')
            ->sharedLock()
            ->latest('id')
            ->first();

        if ($signedContract === null) {
            throw ValidationException::withMessages([
                'payment_packet_id' => ['Kontrak paket pembayaran belum ditandatangani.'],
            ]);
        }

        return [
            'packet' => $packet,
            'paidInvoice' => $paidInvoice,
            'signedContract' => $signedContract,
        ];
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function mergePacketDefaults(
        array $attributes,
        PaymentPacket $packet,
        PaymentPacketInvoice $paidInvoice,
        PaymentPacketContract $signedContract
    ): array {
        if ($packet->is_reorder) {
            throw ValidationException::withMessages([
                'payment_packet_id' => ['Mitra hanya dapat dibuat dari paket pembayaran baru (bukan reorder).'],
            ]);
        }

        $paymentTypeValue = $packet->payment_type instanceof PaymentType
            ? $packet->payment_type->value
            : (string) $packet->payment_type;

        return [
            'company_owner_id' => (int) $packet->company_owner_id,
            'payment_packet_id' => (int) $packet->getKey(),
            'default_package_id' => (int) ($attributes['default_package_id'] ?? $packet->default_package_id),
            'payment_packet_invoice_id' => array_key_exists('payment_packet_invoice_id', $attributes)
                ? $attributes['payment_packet_invoice_id']
                : (int) $paidInvoice->getKey(),
            'payment_packet_contract_id' => array_key_exists('payment_packet_contract_id', $attributes)
                ? $attributes['payment_packet_contract_id']
                : (int) $signedContract->getKey(),
            'mitra_code' => $attributes['mitra_code'] ?? null,
            'payment_type' => (string) ($attributes['payment_type'] ?? $paymentTypeValue),
            'is_reorder' => array_key_exists('is_reorder', $attributes)
                ? (bool) $attributes['is_reorder']
                : (bool) $packet->is_reorder,
            'nik' => (string) ($attributes['nik'] ?? $packet->nik),
            'name' => (string) ($attributes['name'] ?? $packet->name),
            'jenis_kelamin' => (string) ($attributes['jenis_kelamin'] ?? $packet->jenis_kelamin),
            'email' => array_key_exists('email', $attributes) ? $attributes['email'] : $packet->email,
            'phone_number' => (string) ($attributes['phone_number'] ?? $packet->phone_number),
            'wa_number' => array_key_exists('wa_number', $attributes) ? $attributes['wa_number'] : $packet->wa_number,
            'send_address' => (string) ($attributes['send_address'] ?? $packet->send_address),
            'provinsi_id' => (int) ($attributes['provinsi_id'] ?? $packet->provinsi_id),
            'kabupaten_kota_id' => (int) ($attributes['kabupaten_kota_id'] ?? $packet->kabupaten_kota_id),
            'kecamatan_id' => (int) ($attributes['kecamatan_id'] ?? $packet->kecamatan_id),
            'kelurahan_id' => (int) ($attributes['kelurahan_id'] ?? $packet->kelurahan_id),
            'latitude_longitude' => array_key_exists('latitude_longitude', $attributes)
                ? $attributes['latitude_longitude']
                : $packet->latitude_longitude,
            'paid_at' => $attributes['paid_at'] ?? $paidInvoice->paid_at ?? $paidInvoice->updated_at ?? now(),
            'contract_signed_at' => $attributes['contract_signed_at']
                ?? $signedContract->signed_at
                ?? $signedContract->updated_at
                ?? now(),
        ];
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    private function assertActiveRelationsAndHierarchy(array $attributes, PaymentPacket $packet): void
    {
        $ownerId = (int) $attributes['company_owner_id'];
        CompanyOwnerScope::assertActiveOwner($ownerId, true);

        $defaultPackage = DefaultPackage::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->find((int) $attributes['default_package_id']);

        if ($defaultPackage === null) {
            throw ValidationException::withMessages([
                'default_package_id' => ['The selected default package is invalid or has been deleted.'],
            ]);
        }

        if ($defaultPackage->company_owner_id !== null && (int) $defaultPackage->company_owner_id !== $ownerId) {
            throw ValidationException::withMessages([
                'default_package_id' => ['Paket default tidak sesuai dengan perusahaan pemilik yang dipilih.'],
            ]);
        }

        if (($attributes['payment_packet_invoice_id'] ?? null) !== null) {
            $invoice = PaymentPacketInvoice::query()
                ->whereNull('deleted_at')
                ->sharedLock()
                ->find((int) $attributes['payment_packet_invoice_id']);

            if (
                $invoice === null
                || (int) $invoice->payment_packet_id !== (int) $packet->getKey()
                || ($invoice->payment_status instanceof PaymentInvoiceStatus
                    ? $invoice->payment_status
                    : PaymentInvoiceStatus::tryFrom((string) $invoice->payment_status)) !== PaymentInvoiceStatus::Paid
            ) {
                throw ValidationException::withMessages([
                    'payment_packet_invoice_id' => ['Invoice harus merupakan invoice lunas milik paket pembayaran ini.'],
                ]);
            }
        }

        if (($attributes['payment_packet_contract_id'] ?? null) !== null) {
            $contract = PaymentPacketContract::query()
                ->whereNull('deleted_at')
                ->sharedLock()
                ->find((int) $attributes['payment_packet_contract_id']);

            if (
                $contract === null
                || (int) $contract->payment_packet_id !== (int) $packet->getKey()
                || ! $contract->is_signed
            ) {
                throw ValidationException::withMessages([
                    'payment_packet_contract_id' => ['Kontrak harus merupakan kontrak bertanda tangan milik paket pembayaran ini.'],
                ]);
            }
        }

        $provinsiId = (int) $attributes['provinsi_id'];
        $kabupatenKotaId = (int) $attributes['kabupaten_kota_id'];
        $kecamatanId = (int) $attributes['kecamatan_id'];
        $kelurahanId = (int) $attributes['kelurahan_id'];

        $provinsiExists = Provinsi::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->whereKey($provinsiId)
            ->exists();

        if (! $provinsiExists) {
            throw ValidationException::withMessages([
                'provinsi_id' => ['The selected provinsi is invalid or has been deleted.'],
            ]);
        }

        $kabupaten = KabupatenKota::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->find($kabupatenKotaId);

        if ($kabupaten === null) {
            throw ValidationException::withMessages([
                'kabupaten_kota_id' => ['The selected kabupaten/kota is invalid or has been deleted.'],
            ]);
        }

        if ((int) $kabupaten->provinsi_id !== $provinsiId) {
            throw ValidationException::withMessages([
                'kabupaten_kota_id' => ['Kabupaten/Kota yang dipilih tidak berada di bawah Provinsi tersebut.'],
            ]);
        }

        $kecamatan = Kecamatan::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->find($kecamatanId);

        if ($kecamatan === null) {
            throw ValidationException::withMessages([
                'kecamatan_id' => ['The selected kecamatan is invalid or has been deleted.'],
            ]);
        }

        if ((int) $kecamatan->kabupaten_kota_id !== $kabupatenKotaId) {
            throw ValidationException::withMessages([
                'kecamatan_id' => ['Kecamatan yang dipilih tidak berada di bawah Kabupaten/Kota tersebut.'],
            ]);
        }

        $kelurahan = Kelurahan::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->find($kelurahanId);

        if ($kelurahan === null) {
            throw ValidationException::withMessages([
                'kelurahan_id' => ['The selected kelurahan is invalid or has been deleted.'],
            ]);
        }

        if ((int) $kelurahan->kecamatan_id !== $kecamatanId) {
            throw ValidationException::withMessages([
                'kelurahan_id' => ['Kelurahan/Desa yang dipilih tidak berada di bawah Kecamatan tersebut.'],
            ]);
        }
    }

    private function assertPaymentPacketUnique(int $paymentPacketId, mixed $ignoreKey = null): void
    {
        WriteGuard::assertUniqueActive(
            Mitra::query(),
            'payment_packet_id',
            (string) $paymentPacketId,
            [],
            'payment_packet_id',
            'Paket pembayaran ini sudah terdaftar sebagai mitra aktif.',
            $ignoreKey,
            true
        );
    }

    private function assertMitraCodeUnique(string $mitraCode, mixed $ignoreKey = null): void
    {
        WriteGuard::assertUniqueActive(
            Mitra::query(),
            'mitra_code',
            $mitraCode,
            [],
            'mitra_code',
            'Kode mitra sudah digunakan oleh mitra aktif lain.',
            $ignoreKey,
            true
        );
    }

    private function forgetDependentCaches(?int $ownerId = null): void
    {
        CompanyOwnerScope::forgetListCache(self::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(PaymentPacketService::CACHE_KEY_LIST, $ownerId);
        Cache::forget(CmoService::CACHE_KEY);
    }
}
