<?php

namespace App\Modules\CMO\Services;

use App\Models\PaymentPacket;
use App\Models\PaymentPacketContract;
use App\Models\PaymentPacketContractDocument;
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

class PaymentPacketContractDocumentService
{
    public const CACHE_KEY_LIST = 'erp_foodlab:cmo:payment_packet_contract_documents:list';

    /**
     * @var array<int, string>
     */
    private const RELATIONS = ['contract'];

    /**
     * @return LengthAwarePaginator|Collection<int, PaymentPacketContractDocument>
     */
    public function list(Request $request): LengthAwarePaginator|Collection
    {
        $query = IndexQuery::withDefaultRelations($this->query($request), $request, self::RELATIONS);

        $activeCompanyId = active_company_id();
        if ($activeCompanyId !== null) {
            $query->getEloquentBuilder()->whereHas('contract.paymentPacket', static function (Builder $packetQuery) use ($activeCompanyId): void {
                $packetQuery->where('company_owner_id', $activeCompanyId);
            });
        } elseif ($request->boolean('active_company')) {
            $query->getEloquentBuilder()->whereRaw('1 = 0');
        } else {
            CompanyAccessGuard::scopeQuery($query->getEloquentBuilder(), 'contract.paymentPacket.company_owner_id');
        }

        if (IndexQuery::isPaginated($request)) {
            return IndexQuery::paginate($query, $request);
        }

        if (IndexQuery::isCacheable($request)) {
            if ($activeCompanyId === null && CompanyAccessGuard::allowedCompanyIds() !== null) {
                return $query->get();
            }

            return Cache::remember(
                CompanyOwnerScope::listCacheKey(self::CACHE_KEY_LIST, $activeCompanyId),
                60,
                fn () => $query->get()
            );
        }

        return $query->get();
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createPaymentPacketContractDocument(array $attributes): PaymentPacketContractDocument
    {
        $attributes = $this->normalizeAttributes($attributes);
        $contractId = (int) ($attributes['payment_packet_contract_id'] ?? 0);
        $documentType = (string) ($attributes['document_type'] ?? '');

        ['document' => $created, 'owner_id' => $ownerId] = DB::transaction(function () use ($attributes, $contractId, $documentType): array {
            ['contract' => $contract, 'owner_id' => $ownerId] = $this->assertActiveContract($contractId, lockForUpdate: true);
            $this->assertDocumentTypeUnique($contractId, $documentType);

            $created = PaymentPacketContractDocument::query()->create($attributes);

            if ($contract->payment_packet_contract_document_id === null) {
                $contract->update([
                    'payment_packet_contract_document_id' => $created->getKey(),
                ]);
            }

            return [
                'document' => $created,
                'owner_id' => $ownerId,
            ];
        });

        $this->forgetDependentCaches($ownerId);

        return $created->load(self::RELATIONS);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updatePaymentPacketContractDocument(
        PaymentPacketContractDocument $document,
        array $attributes
    ): PaymentPacketContractDocument {
        $attributes = $this->normalizeAttributes($attributes);

        ['document' => $updated, 'owner_id' => $ownerId] = DB::transaction(function () use ($document, $attributes): array {
            $locked = PaymentPacketContractDocument::query()->lockForUpdate()->findOrFail($document->getKey());

            if (
                array_key_exists('payment_packet_contract_id', $attributes)
                && (int) $attributes['payment_packet_contract_id'] !== (int) $locked->payment_packet_contract_id
            ) {
                throw ValidationException::withMessages([
                    'payment_packet_contract_id' => ['Tidak dapat memindahkan dokumen ke kontrak lain.'],
                ]);
            }

            $contractId = (int) $locked->payment_packet_contract_id;
            ['owner_id' => $ownerId] = $this->assertActiveContract($contractId);

            $targetType = (string) ($attributes['document_type'] ?? ($locked->document_type instanceof \BackedEnum
                ? $locked->document_type->value
                : $locked->document_type));

            $this->assertDocumentTypeUnique($contractId, $targetType, $locked->getKey());

            $locked->update($attributes);

            return [
                'document' => $locked,
                'owner_id' => $ownerId,
            ];
        });

        $this->forgetDependentCaches($ownerId);

        return $updated->refresh()->load(self::RELATIONS);
    }

    public function deletePaymentPacketContractDocument(PaymentPacketContractDocument $document): void
    {
        $ownerId = DB::transaction(function () use ($document): ?int {
            $locked = PaymentPacketContractDocument::query()->lockForUpdate()->findOrFail($document->getKey());

            $contract = PaymentPacketContract::withTrashed()
                ->whereKey($locked->payment_packet_contract_id)
                ->lockForUpdate()
                ->first();

            $ownerId = null;
            if ($contract !== null) {
                $ownerId = PaymentPacket::withTrashed()
                    ->whereKey($contract->payment_packet_id)
                    ->value('company_owner_id');
                CompanyAccessGuard::assertCanAccess($ownerId !== null ? (int) $ownerId : null);

                $isPrimaryDocument = (int) $contract->payment_packet_contract_document_id === (int) $locked->getKey();

                if ($isPrimaryDocument) {
                    if ((bool) $contract->is_signed) {
                        throw ValidationException::withMessages([
                            'payment_packet_contract_id' => ['Tidak dapat menghapus dokumen utama pada kontrak yang sudah ditandatangani.'],
                        ]);
                    }

                    $contract->update([
                        'payment_packet_contract_document_id' => null,
                    ]);
                } elseif ((bool) $contract->is_signed) {
                    $hasOtherActiveDocuments = $contract->documents()
                        ->whereNull('deleted_at')
                        ->whereKeyNot($locked->getKey())
                        ->sharedLock()
                        ->exists();

                    if (! $hasOtherActiveDocuments) {
                        throw ValidationException::withMessages([
                            'payment_packet_contract_id' => ['Kontrak yang sudah ditandatangani harus memiliki minimal satu dokumen aktif.'],
                        ]);
                    }
                }
            }

            $locked->delete();

            return $ownerId !== null ? (int) $ownerId : null;
        });

        $this->forgetDependentCaches($ownerId);
    }

    private function query(Request $request): QueryBuilder
    {
        return IndexQuery::make(PaymentPacketContractDocument::class, $request)
            ->allowedFilters([
                AllowedFilter::exact('payment_packet_contract_id'),
                AllowedFilter::callback('document_type', function (Builder $query, mixed $value): void {
                    if (is_array($value)) {
                        return;
                    }

                    $escaped = IndexQuery::escapeLike($value);
                    if ($escaped === null) {
                        return;
                    }

                    IndexQuery::whereLike($query, 'document_type', $escaped);
                }),
                AllowedFilter::callback('search', function (Builder $query, mixed $value) use ($request): void {
                    IndexQuery::applySearch($query, $value, function (Builder $searchQuery, string $escaped): void {
                        $searchQuery->where(function (Builder $likeQuery) use ($escaped): void {
                            IndexQuery::whereLike($likeQuery, 'document_type', $escaped);
                            IndexQuery::orWhereLike($likeQuery, 'file_url', $escaped);
                        });
                    }, request: $request);
                }),
            ])
            ->allowedSorts(['id', 'document_type', 'created_at', 'updated_at'])
            ->allowedIncludes(self::RELATIONS)
            ->defaultSort('id');
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function normalizeAttributes(array $attributes): array
    {
        if (array_key_exists('payment_packet_contract_id', $attributes) && $attributes['payment_packet_contract_id'] !== null) {
            $attributes['payment_packet_contract_id'] = (int) $attributes['payment_packet_contract_id'];
        }

        foreach (['document_type', 'file_url'] as $field) {
            if (array_key_exists($field, $attributes) && $attributes[$field] !== null) {
                $attributes[$field] = InputNormalizer::text((string) $attributes[$field]) ?? '';
            }
        }

        return $attributes;
    }

    /**
     * @return array{contract: PaymentPacketContract, owner_id: int}
     */
    private function assertActiveContract(int $contractId, bool $lockForUpdate = false): array
    {
        $query = PaymentPacketContract::query()->whereNull('deleted_at');
        if ($lockForUpdate) {
            $query->lockForUpdate();
        } else {
            $query->sharedLock();
        }

        $contract = $query->find($contractId);

        if ($contract === null) {
            throw ValidationException::withMessages([
                'payment_packet_contract_id' => ['The selected payment packet contract is invalid or has been deleted.'],
            ]);
        }

        $paymentPacket = PaymentPacket::query()
            ->whereNull('deleted_at')
            ->sharedLock()
            ->find($contract->payment_packet_id);

        if ($paymentPacket === null) {
            throw ValidationException::withMessages([
                'payment_packet_contract_id' => ['Paket pembayaran untuk kontrak ini tidak valid atau telah dihapus.'],
            ]);
        }

        CompanyAccessGuard::assertCanAccess((int) $paymentPacket->company_owner_id);

        return [
            'contract' => $contract,
            'owner_id' => (int) $paymentPacket->company_owner_id,
        ];
    }

    private function assertDocumentTypeUnique(int $contractId, string $documentType, mixed $ignoreKey = null): void
    {
        WriteGuard::assertUniqueActive(
            PaymentPacketContractDocument::query(),
            'document_type',
            $documentType,
            ['payment_packet_contract_id' => $contractId],
            'document_type',
            'Jenis dokumen ini sudah terdaftar pada kontrak tersebut.',
            $ignoreKey,
            true
        );
    }

    private function forgetDependentCaches(?int $ownerId = null): void
    {
        CompanyOwnerScope::forgetListCache(self::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(PaymentPacketContractService::CACHE_KEY_LIST, $ownerId);
        CompanyOwnerScope::forgetListCache(PaymentPacketService::CACHE_KEY_LIST, $ownerId);
        Cache::forget(CmoService::CACHE_KEY);
    }
}
