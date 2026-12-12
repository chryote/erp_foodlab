import { useEffect, useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import type { Company, PaymentPacket } from '@/api/client';
import {
  Badge,
  Button,
  CardHeader,
  ConfirmDialog,
  DataTable,
  ModalPresentationContext,
  type DataTableColumn,
} from '@/components/ui';
import {
  DEFAULT_CMO_ENUMS,
  getPaymentTypeMenuTitle,
  usePaymentPacketWizardResource,
} from '@/lib/cmoResources';
import { useDebouncedSearch } from '@/lib/useDebouncedValue';
import { useMenuCompany } from '@/lib/useMenuCompany';
import { formatCapitalIdr } from '@/modules/CFO/CapitalCompanyCrudModal';
import {
  PaymentPacketDetailModal,
  resolveLatestPacketInvoice,
} from '@/modules/CMO/PaymentPacketDetailModal';
import { PaymentPacketInvoiceModal } from '@/modules/CMO/PaymentPacketInvoiceModal';
import { PaymentPacketWizardPanel } from './PaymentPacketWizardPagePanel';
import './payment-packet-workspace.css';

interface CmoPaketUsahaWorkspaceProps {
  company: Company | null;
  initialBrandName: string | null;
  initialPaymentType: string;
}

function getPaymentTitle(paymentType: string | null): string | null {
  const option = DEFAULT_CMO_ENUMS.payment_type.find(
    (item) => item.value === paymentType
  );
  return option ? getPaymentTypeMenuTitle(option) : paymentType;
}

export function CmoPaketUsahaWorkspace({
  company,
  initialBrandName,
  initialPaymentType,
}: CmoPaketUsahaWorkspaceProps) {
  const [paymentType, setPaymentType] = useState(initialPaymentType);
  const [brandName, setBrandName] = useState(initialBrandName ?? '');
  const [search, setSearch] = useState('');
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search);
  const [sort, setSort] = useState<{
    key: 'name' | 'payment_type' | 'created_at';
    direction: 'asc' | 'desc';
  } | null>(null);
  const [filterByContext, setFilterByContext] = useState(true);
  const [editingPacket, setEditingPacket] = useState<PaymentPacket | null>(
    null
  );
  const [reorderRequest, setReorderRequest] = useState<{
    packet: PaymentPacket;
    nonce: number;
  } | null>(null);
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
    true,
    company?.id ?? null,
    null,
    filterByContext ? paymentType : null,
    debouncedSearch,
    sortParam
  );

  useEffect(() => {
    setFilterByContext(true);
    setEditingPacket(null);
    setReorderRequest(null);
    setDetailPacket(null);
    setInvoicePacket(null);
    setPendingDelete(null);
    setPendingCreateContract(null);
  }, [company?.id, paymentType]);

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

  const columns = useMemo<DataTableColumn<PaymentPacket>[]>(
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
          const latestInvoice = resolveLatestPacketInvoice(row);
          return row.expedition ? (
            <div className="text-xs">
              <div className="font-medium">{row.expedition.name}</div>
              <div className="text-[11px] text-muted-foreground">
                {formatCapitalIdr(
                  Number(
                    latestInvoice?.expedition_delivery_fee ??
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
          const invoice = resolveLatestPacketInvoice(row);
          return invoice ? (
            <div className="text-xs">
              <div className="font-medium">
                {formatCapitalIdr(Number(invoice.gross_amount ?? 0))}
              </div>
              <Badge
                variant={invoice.payment_status === 'paid' ? 'ok' : 'neutral'}
              >
                {invoice.payment_status}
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
          ) : (
            <span className="text-xs text-muted-foreground">Belum dibuat</span>
          );
        },
      },
      {
        key: 'is_reorder',
        header: 'Ini Reorder?',
        render: (row) => (
          <Badge
            variant={row.is_reorder ? 'warn' : 'neutral'}
            data-testid={`row-is-reorder-${row.id}`}
          >
            {row.is_reorder ? 'Ya' : 'Tidak'}
          </Badge>
        ),
      },
      {
        key: 'actions',
        header: 'Aksi',
        render: (row) => {
          const canCreateContract =
            resolveLatestPacketInvoice(row)?.payment_status === 'paid' &&
            !row.contract;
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
              <Button
                type="button"
                variant="secondary"
                className="h-7 px-2 py-1 text-xs"
                aria-label={`Reorder ${row.name}`}
                title={`Reorder ${row.name}`}
                data-testid={`reorder-row-${row.id}`}
                onClick={() => {
                  clearError();
                  setEditingPacket(null);
                  setReorderRequest((prev) => ({
                    packet: row,
                    nonce: (prev?.nonce ?? 0) + 1,
                  }));
                }}
              >
                Reorder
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
                className="h-8 w-8 p-0"
                aria-label={`Ubah ${row.name}`}
                title={`Ubah ${row.name}`}
                data-testid={`edit-row-${row.id}`}
                onClick={() => {
                  clearError();
                  setReorderRequest(null);
                  setEditingPacket(row);
                }}
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="h-8 w-8 p-0"
                aria-label={`Hapus ${row.name}`}
                title={`Hapus ${row.name}`}
                data-testid={`delete-row-${row.id}`}
                onClick={() => setPendingDelete(row)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          );
        },
      },
    ],
    [clearError]
  );

  const resolvedDetailPacket = useMemo(
    () =>
      detailPacket
        ? (paymentPackets.find((packet) => packet.id === detailPacket.id) ??
          detailPacket)
        : null,
    [detailPacket, paymentPackets]
  );
  const resolvedInvoicePacket = useMemo(
    () =>
      invoicePacket
        ? (paymentPackets.find((packet) => packet.id === invoicePacket.id) ??
          invoicePacket)
        : null,
    [invoicePacket, paymentPackets]
  );

  const paymentTitle = getPaymentTitle(paymentType);

  return (
    <>
      <div data-testid="payment-packet-crud-workspace">
        <nav aria-label="Breadcrumb" className="mb-3">
          <CardHeader eyebrow="CMO / Paket Pembayaran" />
        </nav>
        <div
          role="tablist"
          aria-label="Jenis pembayaran"
          className="mb-4 flex flex-wrap gap-1 border-b border-border"
        >
          {DEFAULT_CMO_ENUMS.payment_type.map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={paymentType === option.value}
              data-testid={`payment-type-tab-${option.value}`}
              className={`rounded-t-lg border px-4 py-2 text-sm ${
                paymentType === option.value
                  ? 'border-border border-b-background bg-background font-semibold text-primary'
                  : 'border-transparent bg-muted/50 text-muted-foreground hover:text-foreground'
              }`}
              onClick={() => setPaymentType(option.value)}
            >
              Input {option.nama}
            </button>
          ))}
        </div>
        <div
          role="tabpanel"
          aria-label={`Input ${paymentTitle ?? ''}`}
          data-testid="payment-packet-split-layout"
          className="grid min-h-0 grid-cols-1 gap-6 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,500px)_minmax(0,1fr)]"
        >
        <section
          data-testid="payment-packet-form-panel"
          className="min-w-0 lg:max-h-[calc(100dvh-14rem)] lg:overflow-y-auto lg:pr-1"
        >
          {error && (
            <p
              role="alert"
              data-testid="payment-packet-workspace-error"
              className="mb-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          )}
          <PaymentPacketWizardPanel
            key={`${company?.id ?? 0}:${paymentType}`}
            activeCompany={company}
            brandName={brandName}
            onBrandChange={setBrandName}
            initialPaymentType={paymentType}
            defaultPackages={defaultPackages}
            expeditions={expeditions}
            items={items}
            itemPackets={itemPackets}
            ingredients={ingredients}
            editingPacket={editingPacket}
            reorderPacket={reorderRequest?.packet ?? null}
            reorderNonce={reorderRequest?.nonce ?? 0}
            mutating={mutating}
            onCancelEdit={() => setEditingPacket(null)}
            onCancelReorder={() => setReorderRequest(null)}
            onClearExternalError={clearError}
            onCreatePacket={createPaymentPacket}
            onUpdatePacket={updatePaymentPacket}
            onPatchPacket={patchPaymentPacket}
            onSyncItems={syncPaymentPacketItems}
            onGenerateInvoice={generatePaymentPacketInvoice}
            onSyncInvoice={syncPaymentPacketInvoice}
          />
        </section>

        <section
          data-testid="payment-packet-table-panel"
          className="flex min-h-0 min-w-0 flex-col gap-3"
        >
          {DEFAULT_CMO_ENUMS.payment_type.length > 0 && (
            <div className="flex shrink-0 items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                {filterByContext
                  ? `Menampilkan transaksi ${paymentTitle ?? ''}`
                  : 'Menampilkan semua transaksi paket usaha'}
              </span>
              <Button
                type="button"
                variant="secondary"
                className="h-7 px-2.5 text-xs"
                data-testid="payment-packet-context-filter-toggle"
                onClick={() => setFilterByContext((previous) => !previous)}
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
              scrollContainerClassName="max-h-[calc(100dvh-18rem)] lg:max-h-[32rem]"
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
                void (pageQuery.isFetchNextPageError
                  ? pageQuery.fetchNextPage()
                  : pageQuery.refetch());
              }}
            />
            {loading && paymentPackets.length === 0 && (
              <p className="py-4 text-center text-xs text-muted-foreground">
                Memuat transaksi paket usaha...
              </p>
            )}
          </div>
        </section>
        </div>
      </div>

      <ModalPresentationContext.Provider
        value={{ cardlessContent: true, iconOnlyClose: true }}
      >
        <PaymentPacketDetailModal
          packet={resolvedDetailPacket}
          loading={mutating}
          onClose={() => setDetailPacket(null)}
          onOpenInvoice={(packet) => setInvoicePacket(packet)}
          onRequestCreateContract={(packet) =>
            setPendingCreateContract(packet)
          }
        />
        <PaymentPacketInvoiceModal
          packet={resolvedInvoicePacket}
          loading={mutating}
          onClose={() => setInvoicePacket(null)}
          onGenerateInvoice={generatePaymentPacketInvoice}
          onUpdateInvoice={updatePaymentPacketInvoice}
          onSyncInvoice={syncPaymentPacketInvoice}
          onRequestCreateContract={(packet) =>
            setPendingCreateContract(packet)
          }
        />
      </ModalPresentationContext.Provider>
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
            const deleted = await removePaymentPacket(deletedId);
            if (deleted && editingPacket?.id === deletedId) {
              setEditingPacket(null);
            }
            if (deleted && reorderRequest?.packet.id === deletedId) {
              setReorderRequest(null);
            }
            setPendingDelete(null);
          }
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}

export default function CmoPaketUsahaPage() {
  const { company, loading, error } = useMenuCompany();
  const [searchParams] = useSearchParams();
  const initialBrandName = searchParams.get('brand');
  const paymentTypeParam = searchParams.get('payment_type');
  const initialPaymentType =
    DEFAULT_CMO_ENUMS.payment_type.find(
      (option) => option.value === paymentTypeParam
    )?.value ?? DEFAULT_CMO_ENUMS.payment_type[0]?.value ?? 'DP';

  if (loading) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Memuat data perusahaan...
      </p>
    );
  }
  if (error) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error}
      </p>
    );
  }

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-4 sm:px-6">
      {company ? (
        <CmoPaketUsahaWorkspace
          company={company}
          initialBrandName={initialBrandName}
          initialPaymentType={initialPaymentType}
        />
      ) : (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Pilih perusahaan terlebih dahulu.
        </p>
      )}
    </div>
  );
}
