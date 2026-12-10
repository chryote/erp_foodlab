import React, { useEffect, useMemo, useState } from 'react';
import type { Company, PaymentPacket } from '@/api/client';
import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  type DataTableColumn,
  Modal,
} from '@/components/ui';
import { getActiveCompanyId } from '@/lib/activeCompanyStorage';
import {
  DEFAULT_CMO_ENUMS,
  getPaymentTypeMenuTitle,
  usePaymentPacketWizardResource,
} from '@/lib/cmoResources';
import { useDebouncedSearch } from '@/lib/useDebouncedValue';
import { formatCapitalIdr } from '@/modules/cfo/CapitalCompanyCrudModal';
import {
  PaymentPacketDetailModal,
  resolveLatestPacketInvoice,
} from './PaymentPacketDetailModal';
import { PaymentPacketInvoiceModal } from './PaymentPacketInvoiceModal';
import { PaymentPacketWizardPanel } from './PaymentPacketWizardPanel';

export interface PaymentPacketCrudWorkspaceProps {
  isOpen?: boolean;
  onClose?: () => void;
  company: Company | null;
  companies?: Company[];
  brandName: string | null;
  paymentType: string | null;
}

export const PaymentPacketCrudWorkspace: React.FC<
  PaymentPacketCrudWorkspaceProps
> = ({
  isOpen = true,
  onClose = () => undefined,
  company,
  companies = [],
  brandName,
  paymentType,
}) => {
  const activeCompany = useMemo<Company | null>(() => {
    if (company) {
      return company;
    }
    const activeId = getActiveCompanyId();
    if (activeId !== null) {
      return companies.find((c) => c.id === activeId) ?? null;
    }
    return null;
  }, [companies, company]);

  const [search, setSearch] = useState('');
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search);
  const [sort, setSort] = useState<{
    key: 'name' | 'payment_type' | 'created_at';
    direction: 'asc' | 'desc';
  } | null>(null);
  const [filterByContext, setFilterByContext] = useState(
    Boolean(brandName || paymentType)
  );

  useEffect(() => {
    setFilterByContext(Boolean(brandName || paymentType));
  }, [brandName, paymentType]);

  const [editingPacket, setEditingPacket] = useState<PaymentPacket | null>(
    null
  );
  const [detailPacket, setDetailPacket] = useState<PaymentPacket | null>(null);
  const [invoicePacket, setInvoicePacket] = useState<PaymentPacket | null>(
    null
  );
  const [pendingDelete, setPendingDelete] = useState<PaymentPacket | null>(
    null
  );
  const [pendingCreateContract, setPendingCreateContract] =
    useState<PaymentPacket | null>(null);

  const sortParam = sort
    ? `${sort.direction === 'desc' ? '-' : ''}${sort.key},-id`
    : '-created_at,-id';

  const {
    paymentPackets,
    pageQuery,
    defaultPackages,
    expeditions,
    items,
    itemPackets,
    ingredients,
    loading,
    mutating,
    error,
    clearError,
    createPaymentPacket,
    updatePaymentPacket,
    patchPaymentPacket,
    removePaymentPacket,
    syncPaymentPacketItems,
    generatePaymentPacketInvoice,
    updatePaymentPacketInvoice,
    syncPaymentPacketInvoice,
    createPaymentPacketContract,
  } = usePaymentPacketWizardResource(
    isOpen,
    activeCompany?.id ?? null,
    filterByContext ? brandName : null,
    filterByContext ? paymentType : null,
    debouncedSearch,
    sortParam
  );

  useEffect(() => {
    if (!isOpen) {
      setEditingPacket(null);
      setDetailPacket(null);
      setInvoicePacket(null);
      setPendingDelete(null);
      setPendingCreateContract(null);
      clearError();
    }
  }, [clearError, isOpen]);

  const matchedPaymentType = DEFAULT_CMO_ENUMS.payment_type.find(
    (opt) => opt.value === paymentType
  );
  const paymentTypeTitle = matchedPaymentType
    ? getPaymentTypeMenuTitle(matchedPaymentType)
    : paymentType;

  const handleSort = (key: string) => {
    if (key !== 'name' && key !== 'payment_type' && key !== 'created_at') {
      return;
    }
    setSort((current) =>
      current?.key === key
        ? {
            key,
            direction: current.direction === 'asc' ? 'desc' : 'asc',
          }
        : { key, direction: 'asc' }
    );
  };

  const columns: DataTableColumn<PaymentPacket>[] = useMemo(
    () => [
      {
        key: 'no',
        header: 'No',
        render: (_row, index) => <code>{index + 1}</code>,
      },
      {
        key: 'name',
        header: 'Pelanggan',
        sortable: true,
        render: (row) => (
          <div className="min-w-0">
            <div className="font-semibold text-foreground">{row.name}</div>
            <div className="text-[11px] text-muted-foreground">
              NIK: {row.nik}
            </div>
            {row.email && (
              <div className="text-[11px] text-muted-foreground">
                {row.email}
              </div>
            )}
          </div>
        ),
      },
      {
        key: 'paket',
        header: 'Paket Usaha',
        render: (row) => (
          <div className="min-w-0">
            <div className="font-medium text-foreground">
              {row.default_package?.brand_name ?? '-'}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {row.default_package?.packet?.name ??
                `Paket #${row.default_package_id}`}
            </div>
            <Badge variant="neutral" className="mt-1">
              {row.payment_type}
            </Badge>
          </div>
        ),
      },
      {
        key: 'expedition',
        header: 'Ekspedisi',
        render: (row) => {
          const latestInv = resolveLatestPacketInvoice(row);
          return row.expedition ? (
            <div className="text-xs">
              <div className="font-medium">{row.expedition.name}</div>
              <div className="text-[11px] text-muted-foreground">
                {formatCapitalIdr(
                  Number(
                    latestInv?.expedition_delivery_fee ??
                      row.resolved_delivery_fee ??
                      row.expedition.delivery_fee ??
                      0
                  )
                )}
              </div>
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">Belum dipilih</span>
          );
        },
      },
      {
        key: 'invoice',
        header: 'Invoice',
        render: (row) => {
          const inv = resolveLatestPacketInvoice(row);
          if (!inv) {
            return (
              <span className="text-xs text-muted-foreground">
                Belum dibuat
              </span>
            );
          }
          return (
            <div className="text-xs">
              <div className="font-medium">
                {formatCapitalIdr(Number(inv.gross_amount ?? 0))}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1">
                <Badge
                  variant={inv.payment_status === 'paid' ? 'ok' : 'neutral'}
                >
                  {inv.payment_status}
                </Badge>
                {row.contract && (
                  <Badge
                    variant={row.contract.is_signed ? 'ok' : 'warn'}
                    data-testid={`row-contract-badge-${row.id}`}
                  >
                    {row.contract.is_signed ? 'Kontrak TTD' : 'Belum TTD'}
                  </Badge>
                )}
              </div>
            </div>
          );
        },
      },
      {
        key: 'actions',
        header: 'Aksi',
        render: (row) => {
          const isPaid =
            resolveLatestPacketInvoice(row)?.payment_status === 'paid';
          const canCreateContract = isPaid && !row.contract;

          return (
            <div className="flex flex-wrap items-center gap-1">
              <Button
                type="button"
                variant="secondary"
                className="h-7 px-2 py-1 text-xs"
                data-testid={`detail-row-${row.id}`}
                onClick={() => setDetailPacket(row)}
              >
                Detail
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="h-7 px-2 py-1 text-xs"
                data-testid={`invoice-row-${row.id}`}
                onClick={() => setInvoicePacket(row)}
              >
                Invoice
              </Button>
              {canCreateContract && (
                <Button
                  type="button"
                  variant="secondary"
                  className="h-7 px-2 py-1 text-xs"
                  data-testid={`create-contract-row-${row.id}`}
                  onClick={() => setPendingCreateContract(row)}
                >
                  Buat Surat Kontrak
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                className="h-7 px-2 py-1 text-xs"
                data-testid={`edit-row-${row.id}`}
                onClick={() => {
                  clearError();
                  setEditingPacket(row);
                }}
              >
                Edit
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="h-7 px-2 py-1 text-xs"
                data-testid={`delete-row-${row.id}`}
                onClick={() => setPendingDelete(row)}
              >
                Hapus
              </Button>
            </div>
          );
        },
      },
    ],
    [clearError]
  );

  // Sync open detail/invoice modals with latest queried row
  const resolvedDetailPacket = useMemo(
    () =>
      detailPacket
        ? (paymentPackets.find((p) => p.id === detailPacket.id) ?? detailPacket)
        : null,
    [detailPacket, paymentPackets]
  );
  const resolvedInvoicePacket = useMemo(
    () =>
      invoicePacket
        ? (paymentPackets.find((p) => p.id === invoicePacket.id) ??
          invoicePacket)
        : null,
    [invoicePacket, paymentPackets]
  );

  const modalTitle = brandName ? `Paket Usaha - ${brandName}` : 'Paket Usaha';
  const modalSubtitle = activeCompany
    ? `${activeCompany.name}${paymentTypeTitle ? ` • ${paymentTypeTitle}` : ''}`
    : undefined;

  return (
    <>
      <Modal
        isOpen={isOpen}
        title={modalTitle}
        subtitle={modalSubtitle}
        testId="payment-packet-crud-workspace"
        maxWidthClass="max-w-[95vw]"
        dialogClassName="h-[92vh] max-h-[92vh]"
        bodyClassName="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden"
        onClose={onClose}
      >
        {error && (
          <div
            role="alert"
            data-testid="payment-packet-workspace-error"
            className="shrink-0 rounded-lg border border-primary/30 bg-primary/5 px-3.5 py-2.5 text-sm text-primary"
          >
            {error}
          </div>
        )}

        <div
          data-testid="payment-packet-split-layout"
          className="grid min-h-0 flex-1 grid-cols-1 gap-6 lg:grid-cols-[460px_minmax(0,1fr)] xl:grid-cols-[500px_minmax(0,1fr)]"
        >
          <div
            data-testid="payment-packet-form-panel"
            className="flex min-h-0 flex-col lg:overflow-y-auto lg:pr-1"
          >
            <PaymentPacketWizardPanel
              activeCompany={activeCompany}
              brandName={brandName}
              initialPaymentType={paymentType}
              defaultPackages={defaultPackages}
              expeditions={expeditions}
              items={items}
              itemPackets={itemPackets}
              ingredients={ingredients}
              editingPacket={editingPacket}
              mutating={mutating}
              onCancelEdit={() => setEditingPacket(null)}
              onClearExternalError={clearError}
              onCreatePacket={createPaymentPacket}
              onUpdatePacket={updatePaymentPacket}
              onPatchPacket={patchPaymentPacket}
              onSyncItems={syncPaymentPacketItems}
              onGenerateInvoice={generatePaymentPacketInvoice}
              onSyncInvoice={syncPaymentPacketInvoice}
            />
          </div>

          <div
            data-testid="payment-packet-table-panel"
            className="flex min-h-0 min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4"
          >
            {(brandName || paymentType) && (
              <div className="flex shrink-0 items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">
                  {filterByContext
                    ? `Menampilkan transaksi ${brandName ?? ''} (${paymentType ?? ''})`
                    : 'Menampilkan semua transaksi paket usaha'}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  className="h-7 px-2.5 text-xs"
                  data-testid="payment-packet-context-filter-toggle"
                  onClick={() => setFilterByContext((prev) => !prev)}
                >
                  {filterByContext ? 'Tampilkan Semua' : 'Filter Sesuai Menu'}
                </Button>
              </div>
            )}

            <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
              <DataTable
                columns={columns}
                data={paymentPackets}
                rowKey={(row) => row.id}
                emptyMessage="Belum ada data transaksi paket usaha."
                searchValue={search}
                onSearchChange={setSearch}
                onSearchSubmit={submitSearch}
                searchPlaceholder="Cari nama, NIK, email, atau nomor HP..."
                searchTestId="payment-packet-table-search"
                sortKey={sort?.key ?? null}
                sortDirection={sort?.direction}
                onSort={handleSort}
                stickyHeader
                scrollTestId="payment-packet-table-scroll"
                hasMore={Boolean(pageQuery.hasNextPage)}
                onLoadMore={() => {
                  if (pageQuery.hasNextPage && !pageQuery.isFetchingNextPage) {
                    void pageQuery.fetchNextPage();
                  }
                }}
                isLoadingMore={pageQuery.isFetchingNextPage}
                loadMoreError={
                  pageQuery.isFetchNextPageError
                    ? 'Gagal memuat transaksi berikutnya.'
                    : null
                }
                onRetryLoadMore={() => {
                  if (pageQuery.isFetchNextPageError) {
                    void pageQuery.fetchNextPage();
                  } else {
                    void pageQuery.refetch();
                  }
                }}
              />
              {loading && paymentPackets.length === 0 && (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  Memuat transaksi paket usaha...
                </p>
              )}
            </div>
          </div>
        </div>
      </Modal>

      <PaymentPacketDetailModal
        packet={resolvedDetailPacket}
        loading={mutating}
        onClose={() => setDetailPacket(null)}
        onOpenInvoice={(packet) => setInvoicePacket(packet)}
        onRequestCreateContract={(packet) => setPendingCreateContract(packet)}
      />

      <PaymentPacketInvoiceModal
        packet={resolvedInvoicePacket}
        loading={mutating}
        onClose={() => setInvoicePacket(null)}
        onGenerateInvoice={generatePaymentPacketInvoice}
        onUpdateInvoice={updatePaymentPacketInvoice}
        onSyncInvoice={syncPaymentPacketInvoice}
        onRequestCreateContract={(packet) => setPendingCreateContract(packet)}
      />

      <ConfirmDialog
        isOpen={pendingCreateContract !== null}
        nested
        title="Konfirmasi Buat Surat Kontrak"
        message={`Buat Surat Kontrak manual untuk pelanggan "${pendingCreateContract?.name ?? ''}"?`}
        confirmLabel="Ya, Buat Surat Kontrak"
        cancelLabel="Batal"
        loading={mutating}
        onConfirm={async () => {
          if (pendingCreateContract) {
            await createPaymentPacketContract(pendingCreateContract.id);
            setPendingCreateContract(null);
          }
        }}
        onCancel={() => setPendingCreateContract(null)}
      />

      <ConfirmDialog
        isOpen={pendingDelete !== null}
        nested
        title="Konfirmasi Hapus Data"
        message={`Apakah Anda yakin ingin menghapus transaksi paket usaha "${pendingDelete?.name ?? ''}"?`}
        confirmLabel="Ya, Hapus"
        cancelLabel="Batal"
        loading={mutating}
        onConfirm={async () => {
          if (pendingDelete) {
            const deletedId = pendingDelete.id;
            const ok = await removePaymentPacket(deletedId);
            if (ok && editingPacket?.id === deletedId) {
              setEditingPacket(null);
            }
            setPendingDelete(null);
          }
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
};
