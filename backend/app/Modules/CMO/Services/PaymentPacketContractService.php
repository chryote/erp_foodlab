<?php

namespace App\Modules\CMO\Services;

use App\Models\PaymentPacket;
use App\Models\PaymentPacketContract;
use App\Models\PaymentPacketContractDocument;
use App\Modules\CMO\Actions\SignPaymentPacketContractAction;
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

class PaymentPacketContractService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cmo:payment_packet_contracts:list';

    private const CACHE_KEY_CONTRACT_DOCUMENTS_LIST = 'erp_foodlab:cmo:payment_packet_contract_documents:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = ['paymentPacket', 'primaryDocument'];

    public function __construct(
        protected SignPaymentPacketContractAction $signPaymentPacketContractAction,
    ) {}

    /**
     * @return LengthAwarePaginator|Collection<int, PaymentPacketContract>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations($this->query($request), $request, self::RELATIONS);

        $activeCompanyId = active_company_id();
        if ($activeCompanyId !== null) {
            $query->getEloquentBuilder()->whereHas('paymentPacket', static function (Builder $packetQuery) use ($activeCompanyId): void {
                $packetQuery->where('company_owner_id', $activeCompanyId);
            });
        } elseif ($request->boolean('active_company')) {
            $query->getEloquentBuilder()->whereRaw('1 = 0');
        } else {
            CompanyAccessGuard::scopeQuery($query->getEloquentBuilder(), 'paymentPacket.company_owner_id');
        }

        if (IndexQuery::isPaginated($request)) {
            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            /** @var Collection<int, PaymentPacketContract> $cached */
            $cached = Cache::remember(
                CompanyOwnerScope::listCacheKey(self::CACHE_KEY_LIST, $activeCompanyId),
                60,
                fn () => $query->get()
            );

            return CompanyAccessGuard::filterCollection(
                $cached,
                static fn (PaymentPacketContract $contract): ?int => $contract->paymentPacket?->company_owner_id !== null
                    ? (int) $contract->paymentPacket->company_owner_id
                    : null
            );
        }

        return $query->get();
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createPaymentPacketContract(array $attributes): PaymentPacketContract
    {
        $paymentPacketId = (int) ($attributes['payment_packet_id'] ?? 0);

        ['contract' => $created, 'owner_id' => $ownerId] = DB::transaction(function () use ($attributes, $paymentPacketId): array {
            $paymentPacket = $this->assertActivePaymentPacket($paymentPacketId);
            CompanyAccessGuard::assertCanAccess((int) $paymentPacket->company_owner_id);
            $this->assertPaymentPacketUnique($paymentPacketId);

            if (array_key_exists('payment_packet_contract_document_id', $attributes) && $attributes['payment_packet_contract_document_id'] !== null) {
                throw ValidationException::withMessages([
                    'payment_packet_contract_document_id' => ['Dokumen utama harus dimiliki oleh kontrak ini.'],
                ]);
            }

            $isSigned = (bool) ($attributes['is_signed'] ?? false);
            if ($isSigned) {
                throw ValidationException::withMessages([
                    'is_signed' => ['Kontrak tidak dapat ditandatangani sebelum memiliki minimal satu dokumen kontrak aktif.'],
                ]);
            }

            $attributes['payment_packet_id'] = $paymentPacketId;
            $attributes['is_signed'] = false;

            if (array_key_exists('contract_code', $attributes) && $attributes['contract_code'] !== null && trim((string) $attributes['contract_code']) !== '') {
                $contractCode = strtoupper(InputNormalizer::text((string) $attributes['contract_code']) ?? '');
                $this->assertContractCodeUnique($contractCode);
                $attributes['contract_code'] = $contractCode;
            } else {
                $attributes['contract_code'] = app(PacketDocumentCodeGenerator::class)->generateContractCode($paymentPacket);
            }

            $created = PaymentPacketContract::query()->create($attributes);

            return [
                'contract' => $created,
                'owner_id' => (int) $paymentPacket->company_owner_id,
            ];
        });

        $this->forgetDependentCaches($ownerId);

        return $created->load(self::RELATIONS);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updatePaymentPacketContract(PaymentPacketContract $contract, array $attributes): PaymentPacketContract
    {
        [
            'contract' => $updated,
            'old_owner_id' => $oldOwnerId,
            'new_owner_id' => $newOwnerId,
        ] = DB::transaction(function () use ($contract, $attributes): array {
            $locked = PaymentPacketContract::query()->lockForUpdate()->findOrFail($contract->getKey());
            $wasSignedBefore = (bool) $locked->is_signed;
            $oldPacketId = (int) $locked->payment_packet_id;
            $oldPacket = PaymentPacket::withTrashed()->find($oldPacketId);
            $oldOwnerId = $oldPacket !== null ? (int) $oldPacket->company_owner_id : null;
            CompanyAccessGuard::assertCanAccess($oldOwnerId);

            $targetPacketId = (int) ($attributes['payment_packet_id'] ?? $locked->payment_packet_id);
            if ($targetPacketId !== (int) $locked->payment_packet_id) {
                if ($locked->documents()->whereNull('deleted_at')->sharedLock()->exists()) {
                    throw ValidationException::withMessages([
                        'payment_packet_id' => ['Tidak dapat memindahkan kontrak ke paket pembayaran lain selama masih memiliki dokumen kontrak aktif.'],
                    ]);
                }

                $targetPacket = $this->assertActivePaymentPacket($targetPacketId);
                $this->assertPaymentPacketUnique($targetPacketId, $locked->getKey());
            } else {
                $targetPacket = $this->assertActivePaymentPacket($targetPacketId);
            }
            CompanyAccessGuard::assertCanAccess((int) $targetPacket->company_owner_id);

            if (array_key_exists('payment_packet_contract_document_id', $attributes) && $attributes['payment_packet_contract_document_id'] !== null) {
                $docId = (int) $attributes['payment_packet_contract_document_id'];
                $document = PaymentPacketContractDocument::query()
                    ->whereNull('deleted_at')
                    ->sharedLock()
                    ->find($docId);

                if ($document === null || (int) $document->payment_packet_contract_id !== (int) $locked->getKey()) {
                    throw ValidationException::withMessages([
                        'payment_packet_contract_document_id' => ['Dokumen utama tidak sesuai dengan kontrak ini.'],
                    ]);
                }

                $attributes['payment_packet_contract_document_id'] = $docId;
            }

            $effectivePrimaryDocId = array_key_exists('payment_packet_contract_document_id', $attributes)
                ? $attributes['payment_packet_contract_document_id']
                : $locked->payment_packet_contract_document_id;

            $effectiveIsSigned = array_key_exists('is_signed', $attributes)
                ? (bool) $attributes['is_signed']
                : (bool) $locked->is_signed;

            if ($effectiveIsSigned) {
                $hasPrimaryDoc = $effectivePrimaryDocId !== null;
                $hasAnyActiveDoc = $locked->documents()->whereNull('deleted_at')->sharedLock()->exists();

                if (! $hasPrimaryDoc && ! $hasAnyActiveDoc) {
                    throw ValidationException::withMessages([
                        'is_signed' => ['Kontrak tidak dapat ditandatangani sebelum memiliki minimal satu dokumen kontrak aktif.'],
                    ]);
                }

                if (array_key_exists('signed_at', $attributes) && $attributes['signed_at'] === null) {
                    throw ValidationException::withMessages([
                        'signed_at' => ['Tanggal tanda tangan wajib diisi ketika kontrak ditandatangani.'],
                    ]);
                }

                if (! array_key_exists('signed_at', $attributes) && $locked->signed_at === null) {
                    $attributes['signed_at'] = now();
                }
            } elseif (array_key_exists('is_signed', $attributes) && ! array_key_exists('signed_at', $attributes)) {
                $attributes['signed_at'] = null;
            }

            if (array_key_exists('contract_code', $attributes) && $attributes['contract_code'] !== null) {
                $contractCode = strtoupper(InputNormalizer::text((string) $attributes['contract_code']) ?? '');
                $this->assertContractCodeUnique($contractCode, $locked->getKey());
                $attributes['contract_code'] = $contractCode;
            }

            $locked->update($attributes);

            $syncAction = app(SyncMitraFromPaymentPacketAction::class);
            if ($oldPacketId !== $targetPacketId) {
                $syncAction->syncInsideTransaction($oldPacketId, createIfMissing: false);
            }
            $becameSigned = (! $wasSignedBefore || $oldPacketId !== $targetPacketId) && (bool) $locked->is_signed;
            $syncAction->syncInsideTransaction($targetPacketId, createIfMissing: $becameSigned);

            return [
                'contract' => $locked,
                'old_owner_id' => $oldOwnerId,
                'new_owner_id' => (int) $targetPacket->company_owner_id,
            ];
        });

        $this->forgetDependentCaches($oldOwnerId);
        if ($newOwnerId !== $oldOwnerId) {
            $this->forgetDependentCaches($newOwnerId);
        }

        return $updated->refresh()->load(self::RELATIONS);
    }

    public function deletePaymentPacketContract(PaymentPacketContract $contract): void
    {
        $ownerId = DB::transaction(function () use ($contract): ?int {
            $locked = PaymentPacketContract::query()->lockForUpdate()->findOrFail($contract->getKey());
            $packetId = (int) $locked->payment_packet_id;

            $ownerId = PaymentPacket::withTrashed()
                ->whereKey($packetId)
                ->value('company_owner_id');
            CompanyAccessGuard::assertCanAccess($ownerId !== null ? (int) $ownerId : null);

            PaymentPacketContractDocument::query()
                ->where('payment_packet_contract_id', $locked->getKey())
                ->lockForUpdate()
                ->delete();

            $locked->delete();

            app(SyncMitraFromPaymentPacketAction::class)->syncInsideTransaction($packetId, createIfMissing: false);

            return $ownerId !== null ? (int) $ownerId : null;
        });

        $this->forgetDependentCaches($ownerId);
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(PaymentPacketContract::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('payment_packet_id'),
                AllowedFilter::exact('payment_packet_contract_document_id'),
                AllowedFilter::callback('contract_code', function (Builder $query, mixed $value): void {
                    if (is_array($value)) {
                        return;
                    }

                    $escaped = IndexQuery::escapeLike($value);
                    if ($escaped === null) {
                        return;
                    }

                    IndexQuery::whereLike($query, 'contract_code', $escaped);
                }),
                AllowedFilter::callback('is_signed', function (Builder $query, mixed $value): void {
                    if (is_array($value)) {
                        return;
                    }

                    $parsed = filter_var($value, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
                    if ($parsed === null) {
                        return;
                    }

                    $query->where('is_signed', $parsed);
                }),
            ])
            ->allowedSorts(['id', 'contract_code', 'is_signed', 'signed_at', 'created_at', 'updated_at'])
            ->allowedIncludes(['paymentPacket', 'primaryDocument', 'documents'])
            ->defaultSort('id');
    }

    private function assertActivePaymentPacket(int $paymentPacketId): PaymentPacket
    {
        $paymentPacket = PaymentPacket::query()
            ->with(['provinsi', 'kabupatenKota'])
            ->whereNull('deleted_at')
            ->sharedLock()
            ->find($paymentPacketId);

        if ($paymentPacket === null) {
            throw ValidationException::withMessages([
                'payment_packet_id' => ['The selected payment packet is invalid or has been deleted.'],
            ]);
        }

        if ((bool) $paymentPacket->is_reorder) {
            throw ValidationException::withMessages([
                'payment_packet_id' => ['Transaksi reorder tidak memerlukan surat kontrak.'],
            ]);
        }

        return $paymentPacket;
    }

    private function assertPaymentPacketUnique(int $paymentPacketId, mixed $ignoreKey = null): void
    {
        WriteGuard::assertUniqueActive(
            PaymentPacketContract::query(),
            'payment_packet_id',
            (string) $paymentPacketId,
            [],
            'payment_packet_id',
            'Paket pembayaran ini sudah memiliki kontrak aktif.',
            $ignoreKey,
            true
        );
    }

    private function assertContractCodeUnique(string $contractCode, mixed $ignoreKey = null): void
    {
        WriteGuard::assertUniqueActive(
            PaymentPacketContract::query(),
            'contract_code',
            $contractCode,
            [],
            'contract_code',
            'Kode kontrak sudah digunakan oleh kontrak aktif lain.',
            $ignoreKey,
            true
        );
    }

    public function signContract(PaymentPacketContract $contract, string $signatureDataUrl): PaymentPacketContract
    {
        return $this->signPaymentPacketContractAction->execute($contract, $signatureDataUrl);
    }

    private function forgetDependentCaches(?int $ownerId = null): void
    {
        CompanyOwnerScope::forgetListCache(self::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(self::CACHE_KEY_CONTRACT_DOCUMENTS_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(PaymentPacketService::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(MitraService::CACHE_KEY_LIST, $ownerId);
        Cache::forget(CmoService::CACHE_KEY);
    }
}
