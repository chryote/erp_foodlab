import { useEffect, useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { useParams } from 'react-router-dom';
import type { Mitra, MitraPayload } from '@/api/client';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  DataTable,
  Modal,
  TextInput,
  type DataTableColumn,
} from '@/components/ui';
import { getActiveCompanyId } from '@/lib/activeCompanyStorage';
import { useMitraCrudResource } from '@/lib/cmoResources';
import { formatDateValue } from '@/lib/dateFormat';
import { useDebouncedSearch } from '@/lib/useDebouncedValue';

export interface CmoDaftarMitraPageProps {
  companyOwnerId?: number | null;
}

interface MitraEditFormState {
  name: string;
  phone_number: string;
  wa_number: string;
}

const PAYMENT_TYPE_FILTERS: Array<{ value: string; label: string }> = [
  { value: '', label: 'Semua Tipe' },
  { value: 'Pelunasan', label: 'Pelunasan' },
  { value: 'Langsung Lunas', label: 'Langsung Lunas' },
];

function resolveCompanyOwnerId(
  routeCompanyId: string | undefined,
  companyOwnerId: number | null | undefined
): number | null {
  const parsedRouteCompanyId = Number(routeCompanyId);
  if (
    Number.isSafeInteger(parsedRouteCompanyId) &&
    parsedRouteCompanyId > 0
  ) {
    return parsedRouteCompanyId;
  }
  return companyOwnerId === undefined
    ? getActiveCompanyId()
    : companyOwnerId;
}

function buildEditFormState(mitra: Mitra): MitraEditFormState {
  return {
    name: mitra.name,
    phone_number: mitra.phone_number,
    wa_number: mitra.wa_number ?? '',
  };
}

export function CmoDaftarMitraPage({
  companyOwnerId,
}: CmoDaftarMitraPageProps = {}) {
  const { companyId: routeCompanyId } = useParams();
  const activeCompanyOwnerId = resolveCompanyOwnerId(
    routeCompanyId,
    companyOwnerId
  );

  const [paymentTypeFilter, setPaymentTypeFilter] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search);
  const [sort, setSort] = useState<{
    key: 'mitra_code' | 'name' | 'payment_type' | 'paid_at' | 'contract_signed_at';
    direction: 'asc' | 'desc';
  } | null>(null);

  const [detailMitra, setDetailMitra] = useState<Mitra | null>(null);
  const [editingMitra, setEditingMitra] = useState<Mitra | null>(null);
  const [editForm, setEditForm] = useState<MitraEditFormState | null>(null);
  const [pendingSavePayload, setPendingSavePayload] =
    useState<Partial<MitraPayload> | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Mitra | null>(null);

  const sortParam = sort
    ? `${sort.direction === 'desc' ? '-' : ''}${sort.key},-id`
    : '-created_at,-id';

  const {
    mitras,
    pageQuery,
    loading,
    mutating,
    error,
    clearError,
    patchMitra,
    removeMitra,
  } = useMitraCrudResource(
    true,
    activeCompanyOwnerId,
    paymentTypeFilter || null,
    debouncedSearch,
    sortParam
  );

  useEffect(() => {
    setDetailMitra(null);
    setEditingMitra(null);
    setEditForm(null);
    setPendingSavePayload(null);
    setPendingDelete(null);
    clearError();
  }, [activeCompanyOwnerId, clearError]);

  const handleSort = (key: string) => {
    if (
      key !== 'mitra_code' &&
      key !== 'name' &&
      key !== 'payment_type' &&
      key !== 'paid_at' &&
      key !== 'contract_signed_at'
    ) {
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

  const openEditModal = (mitra: Mitra) => {
    clearError();
    setEditingMitra(mitra);
    setEditForm(buildEditFormState(mitra));
  };

  const closeEditModal = () => {
    setEditingMitra(null);
    setEditForm(null);
    setPendingSavePayload(null);
  };

  const handleSubmitEdit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingMitra || !editForm) {
      return;
    }
    setPendingSavePayload({
      name: editForm.name.trim(),
      phone_number: editForm.phone_number.trim(),
      wa_number: editForm.wa_number.trim() || null,
    });
  };

  const columns: DataTableColumn<Mitra>[] = useMemo(
    () => [
      {
        key: 'mitra_code',
        header: 'Kode Mitra',
        sortable: true,
        render: (row) => (
          <div className="text-left">
            <code className="block text-xs font-semibold text-foreground">
              {row.mitra_code}
            </code>
            <span className="block text-[11px] text-muted-foreground">
              Paket #{row.payment_packet_id}
            </span>
          </div>
        ),
      },
      {
        key: 'name',
        header: 'Identitas Mitra',
        sortable: true,
        render: (row) => (
          <div className="text-left">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-foreground">{row.name}</span>
              {row.is_reorder && (
                <Badge variant="info" className="text-[10px]">
                  Reorder
                </Badge>
              )}
            </div>
            <span className="block text-xs text-muted-foreground">
              NIK: {row.nik} · {row.jenis_kelamin}
            </span>
            {row.email && (
              <span className="block text-xs text-muted-foreground">
                {row.email}
              </span>
            )}
          </div>
        ),
      },
      {
        key: 'contact',
        header: 'Kontak & Wilayah',
        render: (row) => (
          <div className="text-left">
            <span className="block text-xs font-medium text-foreground">
              {row.phone_number}
              {row.wa_number ? ` (WA: ${row.wa_number})` : ''}
            </span>
            <span className="line-clamp-1 text-xs text-muted-foreground">
              {row.send_address}
            </span>
            <span className="block text-[11px] text-muted-foreground">
              {[
                row.kelurahan?.name,
                row.kecamatan?.name,
                row.kabupaten_kota?.name,
                row.provinsi?.name,
              ]
                .filter(Boolean)
                .join(', ') || '-'}
            </span>
          </div>
        ),
      },
      {
        key: 'payment_type',
        header: 'Brand & Tipe',
        sortable: true,
        render: (row) => (
          <div className="text-left">
            <span className="block text-xs font-medium text-foreground">
              {row.default_package?.brand_name ?? '-'}
            </span>
            <Badge variant="ok" className="mt-1 text-[10px]">
              {row.payment_type}
            </Badge>
          </div>
        ),
      },
      {
        key: 'contract_signed_at',
        header: 'Invoice & Kontrak',
        sortable: true,
        render: (row) => (
          <div className="text-left text-xs">
            <span className="block font-medium text-foreground">
              {row.payment_packet_invoice?.order_id ?? '-'}
            </span>
            <span className="block text-[11px] text-muted-foreground">
              Lunas:{' '}
              {row.paid_at ? formatDateValue(row.paid_at) : '-'}
            </span>
            <span className="block text-[11px] text-muted-foreground">
              Kontrak:{' '}
              {row.payment_packet_contract?.contract_code ?? '-'} (
              {row.contract_signed_at
                ? formatDateValue(row.contract_signed_at)
                : '-'}
              )
            </span>
          </div>
        ),
      },
      {
        key: 'actions',
        header: 'Aksi',
        render: (row) => (
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="secondary"
              className="h-8 whitespace-nowrap px-2 text-xs"
              onClick={() => setDetailMitra(row)}
            >
              Detail
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="h-8 w-8 p-0"
              aria-label={`Edit mitra ${row.name}`}
              onClick={() => openEditModal(row)}
            >
              <Pencil className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="h-8 w-8 p-0 text-destructive hover:bg-destructive/10"
              aria-label={`Hapus mitra ${row.name}`}
              onClick={() => setPendingDelete(row)}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        ),
      },
    ],
    []
  );

  return (
    <div className="mx-auto max-w-[1360px] space-y-4 px-4 py-4 sm:px-6">
      <Card className="p-4 sm:p-5">
        <CardHeader
          title="Daftar Mitra Resmi"
          subtitle="Identitas mitra otomatis tercatat dari transaksi baru (non-reorder) Pelunasan atau Langsung Lunas yang invoice-nya sudah lunas dan kontraknya telah ditandatangani."
          actions={
            <div className="flex flex-wrap items-center gap-1.5">
              {PAYMENT_TYPE_FILTERS.map((option) => (
                <Button
                  key={option.value || 'ALL'}
                  type="button"
                  variant={
                    paymentTypeFilter === option.value ? 'primary' : 'secondary'
                  }
                  className="h-8 px-3 text-xs"
                  onClick={() => setPaymentTypeFilter(option.value)}
                >
                  {option.label}
                </Button>
              ))}
            </div>
          }
        />

        {error && (
          <div
            role="alert"
            className="mb-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            {error}
          </div>
        )}

        <DataTable
          columns={columns}
          data={mitras}
          rowKey={(row) => row.id}
          emptyMessage="Belum ada mitra resmi yang memenuhi syarat (non-reorder, Pelunasan / Langsung Lunas, invoice lunas, dan kontrak ditandatangani)."
          searchValue={search}
          onSearchChange={setSearch}
          onSearchSubmit={submitSearch}
          searchPlaceholder="Cari kode mitra, nama, NIK, email, atau nomor HP..."
          searchTestId="mitra-table-search"
          sortKey={sort?.key ?? null}
          sortDirection={sort?.direction}
          onSort={handleSort}
          stickyHeader
          scrollTestId="mitra-table-scroll"
          scrollContainerClassName="max-h-[calc(100dvh-19rem)]"
          hasMore={Boolean(pageQuery.hasNextPage)}
          onLoadMore={() => {
            if (pageQuery.hasNextPage && !pageQuery.isFetchingNextPage) {
              void pageQuery.fetchNextPage();
            }
          }}
          isLoadingMore={pageQuery.isFetchingNextPage}
          loadMoreError={
            pageQuery.isFetchNextPageError
              ? 'Gagal memuat daftar mitra berikutnya.'
              : null
          }
          onRetryLoadMore={() => {
            void (pageQuery.isFetchNextPageError
              ? pageQuery.fetchNextPage()
              : pageQuery.refetch());
          }}
        />

        {loading && mitras.length === 0 && (
          <p className="py-4 text-center text-xs text-muted-foreground">
            Memuat daftar mitra...
          </p>
        )}
      </Card>

      <Modal
        isOpen={detailMitra !== null}
        title={detailMitra ? `Detail Mitra — ${detailMitra.name}` : 'Detail Mitra'}
        onClose={() => setDetailMitra(null)}
        maxWidthClass="max-w-2xl"
      >
        {detailMitra && (
          <div className="space-y-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Kode Mitra</p>
                <p className="font-mono font-semibold text-foreground">
                  {detailMitra.mitra_code}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Tipe Pembayaran</p>
                <div className="flex items-center gap-2">
                  <Badge variant="ok">{detailMitra.payment_type}</Badge>
                  {detailMitra.is_reorder && (
                    <Badge variant="info">Reorder</Badge>
                  )}
                </div>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">NIK</p>
                <p className="font-medium text-foreground">{detailMitra.nik}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Jenis Kelamin</p>
                <p className="font-medium text-foreground">
                  {detailMitra.jenis_kelamin}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">No. HP / WhatsApp</p>
                <p className="font-medium text-foreground">
                  {detailMitra.phone_number}
                  {detailMitra.wa_number ? ` · WA: ${detailMitra.wa_number}` : ''}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Email</p>
                <p className="font-medium text-foreground">
                  {detailMitra.email || '-'}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs text-muted-foreground">Alamat Pengiriman</p>
                <p className="font-medium text-foreground">
                  {detailMitra.send_address}
                </p>
                <p className="text-xs text-muted-foreground">
                  {[
                    detailMitra.kelurahan?.name,
                    detailMitra.kecamatan?.name,
                    detailMitra.kabupaten_kota?.name,
                    detailMitra.provinsi?.name,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Brand & Paket</p>
                <p className="font-medium text-foreground">
                  {detailMitra.default_package?.brand_name ?? '-'}{' '}
                  {detailMitra.default_package?.packet?.name
                    ? `(${detailMitra.default_package.packet.name})`
                    : ''}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Koordinat</p>
                <p className="font-mono text-xs text-foreground">
                  {detailMitra.latitude_longitude || '-'}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Invoice Lunas</p>
                <p className="font-medium text-foreground">
                  {detailMitra.payment_packet_invoice?.order_id ?? '-'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {detailMitra.paid_at
                    ? formatDateValue(detailMitra.paid_at)
                    : '-'}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Kontrak Resmi</p>
                <p className="font-medium text-foreground">
                  {detailMitra.payment_packet_contract?.contract_code ?? '-'}
                </p>
                <p className="text-xs text-muted-foreground">
                  Ditandatangani:{' '}
                  {detailMitra.contract_signed_at
                    ? formatDateValue(detailMitra.contract_signed_at)
                    : '-'}
                </p>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={editingMitra !== null && editForm !== null}
        title={
          editingMitra ? `Edit Identitas Mitra — ${editingMitra.mitra_code}` : 'Edit Mitra'
        }
        onClose={closeEditModal}
        maxWidthClass="max-w-lg"
      >
        {editForm && (
          <form onSubmit={handleSubmitEdit} className="space-y-3">
            <TextInput
              id="mitra-edit-name"
              label="Nama Mitra"
              value={editForm.name}
              onChange={(e) =>
                setEditForm((prev) =>
                  prev ? { ...prev, name: e.target.value } : prev
                )
              }
              required
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <TextInput
                id="mitra-edit-phone"
                label="No. HP"
                value={editForm.phone_number}
                onChange={(e) =>
                  setEditForm((prev) =>
                    prev ? { ...prev, phone_number: e.target.value } : prev
                  )
                }
                required
              />
              <TextInput
                id="mitra-edit-wa"
                label="No. WhatsApp"
                value={editForm.wa_number}
                onChange={(e) =>
                  setEditForm((prev) =>
                    prev ? { ...prev, wa_number: e.target.value } : prev
                  )
                }
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={closeEditModal}
                disabled={mutating}
              >
                Batal
              </Button>
              <Button type="submit" disabled={mutating}>
                Perbarui Mitra
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={pendingSavePayload !== null && editingMitra !== null}
        nested
        title="Konfirmasi Perbarui Mitra"
        message={`Simpan perubahan identitas mitra "${editingMitra?.name ?? ''}"?`}
        confirmLabel="Ya, Perbarui"
        cancelLabel="Batal"
        loading={mutating}
        onConfirm={async () => {
          if (editingMitra && pendingSavePayload) {
            const updated = await patchMitra(editingMitra.id, pendingSavePayload);
            if (updated) {
              closeEditModal();
            } else {
              setPendingSavePayload(null);
            }
          }
        }}
        onCancel={() => setPendingSavePayload(null)}
      />

      <ConfirmDialog
        isOpen={pendingDelete !== null}
        nested
        title="Konfirmasi Hapus Mitra"
        message={`Apakah Anda yakin ingin menghapus data mitra "${pendingDelete?.name ?? ''}"?`}
        confirmLabel="Ya, Hapus"
        cancelLabel="Batal"
        loading={mutating}
        onConfirm={async () => {
          if (pendingDelete) {
            await removeMitra(pendingDelete.id);
            setPendingDelete(null);
          }
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}

export default CmoDaftarMitraPage;
