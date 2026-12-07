import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type {
  Expedition,
  ExpeditionDeliveryFee,
  ExpeditionDeliveryFeePayload,
} from '@/api/client';
import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  DataTableSearch,
  type DataTableColumn,
  DecimalInput,
  Modal,
  TextInput,
} from '@/components/ui';
import {
  useExpeditionDeliveryFeeCrudResource,
  useInfiniteKabupatenKotasQuery,
  useInfiniteProvinsiQuery,
} from '@/lib/cmoResources';
import { getApiErrorMessage } from '@/lib/apiErrors';
import { useDebouncedSearch, useDebouncedValue } from '@/lib/useDebouncedValue';
import { formatCapitalIdr } from '@/modules/CFO/CapitalCompanyCrudModal';
import {
  WilayahCombobox,
  type WilayahOption,
} from '@/pages/menu/CPO/MASTER_EKSPEDISI/WilayahCombobox';

export interface ExpeditionDeliveryFeeModalProps {
  expedition: Expedition | null;
  onClose: () => void;
  presentation?: 'dialog' | 'inline';
  closeOnCancelEdit?: boolean;
}

type FeeSortKey =
  | 'provinsi_id'
  | 'kabupaten_kota_id'
  | 'min_weight'
  | 'max_weight'
  | 'delivery_fee';

function formatWeightRange(minWeight: number, maxWeight?: number | null): string {
  const fmt = (n: number) =>
    Number(n).toLocaleString('id-ID', { maximumFractionDigits: 2 });
  if (maxWeight == null) {
    return `> ${fmt(minWeight)} kg`;
  }
  return `${fmt(minWeight)}–${fmt(maxWeight)} kg`;
}

function toWilayahOptions<T extends { id: number; name: string }>(
  pages: { data: T[] }[] | undefined
): WilayahOption[] {
  return (
    pages?.flatMap((page) =>
      page.data.map((item) => ({
        value: String(item.id),
        label: item.name,
      }))
    ) ?? []
  );
}

function getQueryError(error: unknown, fallback: string): string | null {
  return getApiErrorMessage(error, fallback);
}

export const ExpeditionDeliveryFeeModal: React.FC<
  ExpeditionDeliveryFeeModalProps
> = ({
  expedition,
  onClose,
  presentation = 'dialog',
  closeOnCancelEdit = false,
}) => {
  const isInline = presentation === 'inline';
  const isOpen = isInline || expedition !== null;

  const [filterProvinsiId, setFilterProvinsiId] = useState('');
  const [filterProvinsiLabel, setFilterProvinsiLabel] = useState('');
  const [filterKabupatenKotaId, setFilterKabupatenKotaId] = useState('');
  const [filterKabupatenKotaLabel, setFilterKabupatenKotaLabel] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search);
  const [sort, setSort] = useState<{
    key: FeeSortKey;
    direction: 'asc' | 'desc';
  } | null>(null);

  const [editingFee, setEditingFee] = useState<ExpeditionDeliveryFee | null>(
    null
  );
  const [provinsiId, setProvinsiId] = useState('');
  const [provinsiLabel, setProvinsiLabel] = useState('');
  const [kabupatenKotaId, setKabupatenKotaId] = useState('');
  const [kabupatenKotaLabel, setKabupatenKotaLabel] = useState('');
  const [minWeight, setMinWeight] = useState('0');
  const [maxWeight, setMaxWeight] = useState('');
  const [deliveryFee, setDeliveryFee] = useState('0');
  const [estimasi, setEstimasi] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [pendingDelete, setPendingDelete] =
    useState<ExpeditionDeliveryFee | null>(null);

  const [formProvinceOpen, setFormProvinceOpen] = useState(false);
  const [formProvinceSearch, setFormProvinceSearch] = useState('');
  const [formCityOpen, setFormCityOpen] = useState(false);
  const [formCitySearch, setFormCitySearch] = useState('');
  const [filterProvinceOpen, setFilterProvinceOpen] = useState(false);
  const [filterProvinceSearch, setFilterProvinceSearch] = useState('');
  const [filterCityOpen, setFilterCityOpen] = useState(false);
  const [filterCitySearch, setFilterCitySearch] = useState('');

  const debouncedFormProvinceSearch = useDebouncedValue(formProvinceSearch, 300);
  const debouncedFormCitySearch = useDebouncedValue(formCitySearch, 300);
  const debouncedFilterProvinceSearch = useDebouncedValue(
    filterProvinceSearch,
    300
  );
  const debouncedFilterCitySearch = useDebouncedValue(filterCitySearch, 300);
  const parsedFormProvinsiId = provinsiId ? Number(provinsiId) : null;
  const parsedFilterProvinsiId = filterProvinsiId
    ? Number(filterProvinsiId)
    : null;
  const parsedFilterKabupatenKotaId = filterKabupatenKotaId
    ? Number(filterKabupatenKotaId)
    : null;

  const formProvinceQuery = useInfiniteProvinsiQuery(
    debouncedFormProvinceSearch,
    isOpen && formProvinceOpen
  );
  const formCityQuery = useInfiniteKabupatenKotasQuery(
    parsedFormProvinsiId,
    debouncedFormCitySearch,
    isOpen && formCityOpen && parsedFormProvinsiId !== null
  );
  const filterProvinceQuery = useInfiniteProvinsiQuery(
    debouncedFilterProvinceSearch,
    isOpen && filterProvinceOpen
  );
  const filterCityQuery = useInfiniteKabupatenKotasQuery(
    parsedFilterProvinsiId,
    debouncedFilterCitySearch,
    isOpen && filterCityOpen
  );
  const formProvinces = useMemo(
    () => toWilayahOptions(formProvinceQuery.data?.pages),
    [formProvinceQuery.data]
  );
  const formCities = useMemo(
    () => toWilayahOptions(formCityQuery.data?.pages),
    [formCityQuery.data]
  );
  const filterProvinces = useMemo(
    () => toWilayahOptions(filterProvinceQuery.data?.pages),
    [filterProvinceQuery.data]
  );
  const filterCities = useMemo(
    () => toWilayahOptions(filterCityQuery.data?.pages),
    [filterCityQuery.data]
  );

  const sortParam = sort
    ? `${sort.direction === 'desc' ? '-' : ''}${sort.key},id`
    : 'provinsi_id,kabupaten_kota_id,min_weight,id';
  const {
    fees,
    pageQuery,
    loading,
    error,
    clearError,
    createDeliveryFee,
    updateDeliveryFee,
    removeDeliveryFee,
  } = useExpeditionDeliveryFeeCrudResource(
    expedition?.id ?? null,
    isOpen,
    parsedFilterProvinsiId,
    debouncedSearch,
    parsedFilterKabupatenKotaId,
    sortParam
  );

  const resetForm = useCallback(() => {
    setEditingFee(null);
    setProvinsiId('');
    setProvinsiLabel('');
    setKabupatenKotaId('');
    setKabupatenKotaLabel('');
    setMinWeight('0');
    setMaxWeight('');
    setDeliveryFee('0');
    setEstimasi('');
    setLocalError(null);
    setConfirmSaveOpen(false);
  }, []);

  const resetPanel = useCallback(() => {
    setFilterProvinsiId('');
    setFilterProvinsiLabel('');
    setFilterKabupatenKotaId('');
    setFilterKabupatenKotaLabel('');
    setSearch('');
    setSort(null);
    setPendingDelete(null);
    resetForm();
    clearError();
  }, [clearError, resetForm]);

  useEffect(() => {
    if (!isOpen) {
      resetPanel();
    }
  }, [isOpen, resetPanel]);

  useEffect(() => {
    resetPanel();
  }, [expedition?.id, resetPanel]);

  const startEdit = (row: ExpeditionDeliveryFee) => {
    clearError();
    setLocalError(null);
    setEditingFee(row);
    setProvinsiId(String(row.provinsi_id));
    setProvinsiLabel(row.provinsi?.name ?? `Provinsi #${row.provinsi_id}`);
    setKabupatenKotaId(
      row.kabupaten_kota_id != null ? String(row.kabupaten_kota_id) : ''
    );
    setKabupatenKotaLabel(row.kabupaten_kota?.name ?? '');
    setMinWeight(String(row.min_weight ?? 0));
    setMaxWeight(row.max_weight != null ? String(row.max_weight) : '');
    setDeliveryFee(String(row.delivery_fee ?? 0));
    setEstimasi(row.estimasi ?? '');
  };

  const buildPayload = (): ExpeditionDeliveryFeePayload | null => {
    if (!expedition) {
      return null;
    }
    const provId = Number(provinsiId);
    if (!provId) {
      setLocalError('Provinsi tujuan wajib dipilih.');
      return null;
    }
    const minW = minWeight.trim() === '' ? 0 : parseFloat(minWeight);
    if (!Number.isFinite(minW) || minW < 0) {
      setLocalError('Berat minimal (kg) tidak valid.');
      return null;
    }
    const maxW = maxWeight.trim() === '' ? null : parseFloat(maxWeight);
    if (maxW !== null && (!Number.isFinite(maxW) || maxW <= minW)) {
      setLocalError('Berat maksimal harus lebih besar dari berat minimal.');
      return null;
    }
    const feeVal = deliveryFee.trim() === '' ? 0 : parseFloat(deliveryFee);
    if (!Number.isFinite(feeVal) || feeVal < 0) {
      setLocalError('Ongkos kirim (Rp) tidak valid.');
      return null;
    }

    return {
      expedition_id: expedition.id,
      provinsi_id: provId,
      kabupaten_kota_id: kabupatenKotaId ? Number(kabupatenKotaId) : null,
      min_weight: Math.round(minW * 100) / 100,
      max_weight: maxW !== null ? Math.round(maxW * 100) / 100 : null,
      delivery_fee: Math.round(feeVal * 100) / 100,
      estimasi: estimasi.trim() || null,
    };
  };

  const handleRequestSave = (event: React.FormEvent) => {
    event.preventDefault();
    setLocalError(null);
    clearError();
    if (!buildPayload()) return;
    setConfirmSaveOpen(true);
  };

  const handleConfirmSave = async () => {
    setConfirmSaveOpen(false);
    const payload = buildPayload();
    if (!payload) return;

    const result = editingFee
      ? await updateDeliveryFee(editingFee.id, payload)
      : await createDeliveryFee(payload);

    if (result) resetForm();
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    const ok = await removeDeliveryFee(pendingDelete.id);
    if (ok && editingFee?.id === pendingDelete.id) resetForm();
    setPendingDelete(null);
  };

  const toggleSort = (key: string) => {
    if (
      key !== 'provinsi_id' &&
      key !== 'kabupaten_kota_id' &&
      key !== 'min_weight' &&
      key !== 'max_weight' &&
      key !== 'delivery_fee'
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

  const columns = useMemo<DataTableColumn<ExpeditionDeliveryFee>[]>(
    () => [
      {
        key: 'provinsi_id',
        header: 'Tujuan',
        sortable: true,
        render: (row) => (
          <div className="min-w-0 text-xs">
            <div className="font-medium text-foreground">
              {row.provinsi?.name ?? `Provinsi #${row.provinsi_id}`}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {row.kabupaten_kota?.name ?? 'Semua Kab/Kota'}
            </div>
          </div>
        ),
      },
      {
        key: 'min_weight',
        header: 'Rentang berat',
        sortable: true,
        render: (row) => (
          <Badge variant="neutral">
            {formatWeightRange(row.min_weight, row.max_weight)}
          </Badge>
        ),
      },
      {
        key: 'delivery_fee',
        header: 'Ongkos kirim',
        sortable: true,
        render: (row) => (
          <span className="font-medium">
            {formatCapitalIdr(Number(row.delivery_fee ?? 0))}
          </span>
        ),
      },
      {
        key: 'estimasi',
        header: 'Estimasi',
        render: (row) => (
          <span className="text-xs text-muted-foreground">
            {row.estimasi ? `${row.estimasi} hari` : '-'}
          </span>
        ),
      },
      {
        key: 'actions',
        header: 'Aksi',
        sticky: true,
        render: (row) => (
          <div className="flex flex-nowrap items-center gap-1">
            <Button
              type="button"
              variant="secondary"
              className="h-9 w-9 p-0"
              aria-label="Edit Tarif"
              data-testid={`edit-fee-row-${row.id}`}
              onClick={() => startEdit(row)}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="h-9 w-9 p-0"
              aria-label="Hapus Tarif"
              data-testid={`delete-fee-row-${row.id}`}
              onClick={() => setPendingDelete(row)}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        ),
      },
    ],
    []
  );

  const displayError = localError || error;
  const content = (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col gap-1.5">
      {displayError && (
        <p
          role="alert"
          data-testid="expedition-delivery-fee-error"
          className="text-sm text-destructive"
        >
          {displayError}
        </p>
      )}
      <form
        onSubmit={handleRequestSave}
        data-testid="expedition-delivery-fee-form"
        className="flex flex-col gap-3 border-b border-border pb-4"
      >
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <h3 className="min-w-0 flex-1 basis-48 break-words text-lg font-semibold text-foreground">
            Kelola tarif {editingFee ? <span>{expedition?.name}</span> : null}
          </h3>
          <div className="flex max-w-full flex-wrap items-center gap-2">
            {editingFee && (
              <Button
                type="button"
                className="shrink-0 gap-2"
                onClick={() => {
                  resetForm();
                  if (closeOnCancelEdit) onClose();
                }}
              >
                Batal edit
              </Button>
            )}
            <Button
              type="submit"
              variant="primary"
              disabled={loading || !expedition}
              data-testid="edf-submit-btn"
              className="shrink-0 gap-2"
            >
              {editingFee ? (
                <Pencil className="size-4" aria-hidden="true" />
              ) : (
                <Plus className="size-4" aria-hidden="true" />
              )}
              {loading
                ? 'Menyimpan...'
                : editingFee
                  ? 'Perbarui tarif'
                  : 'Tambah tarif ongkir'}
            </Button>
          </div>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          <WilayahCombobox
            id="edf-provinsi_id-select"
            testId="edf-provinsi_id-select"
            label="Provinsi tujuan"
            placeholder="Pilih provinsi..."
            value={provinsiId}
            selectedLabel={provinsiLabel}
            options={formProvinces}
            loading={formProvinceQuery.isLoading}
            loadingMore={formProvinceQuery.isFetchingNextPage}
            hasMore={Boolean(formProvinceQuery.hasNextPage)}
            error={getQueryError(
              formProvinceQuery.error,
              'Gagal memuat provinsi.'
            )}
            nextPageError={formProvinceQuery.isFetchNextPageError}
            onOpenChange={setFormProvinceOpen}
            onSearchChange={setFormProvinceSearch}
            onLoadMore={() => void formProvinceQuery.fetchNextPage()}
            onRetry={() => {
              if (formProvinceQuery.isFetchNextPageError) {
                void formProvinceQuery.fetchNextPage();
              } else {
                void formProvinceQuery.refetch();
              }
            }}
            onChange={(value, option) => {
              setLocalError(null);
              setProvinsiId(value);
              setProvinsiLabel(option.label);
              setKabupatenKotaId('');
              setKabupatenKotaLabel('');
              setFormCityOpen(false);
              setFormCitySearch('');
            }}
            onClear={() => {
              setLocalError(null);
              setProvinsiId('');
              setProvinsiLabel('');
              setKabupatenKotaId('');
              setKabupatenKotaLabel('');
              setFormCityOpen(false);
              setFormCitySearch('');
            }}
          />
          <WilayahCombobox
            key={provinsiId}
            id="edf-kabupaten_kota_id-select"
            testId="edf-kabupaten_kota_id-select"
            label="Kabupaten / kota"
            placeholder={
              provinsiId ? 'Pilih kabupaten / kota...' : 'Pilih provinsi dahulu...'
            }
            value={kabupatenKotaId}
            selectedLabel={kabupatenKotaLabel}
            options={formCities}
            disabled={!provinsiId}
            loading={formCityQuery.isLoading}
            loadingMore={formCityQuery.isFetchingNextPage}
            hasMore={Boolean(formCityQuery.hasNextPage)}
            error={getQueryError(
              formCityQuery.error,
              'Gagal memuat kabupaten/kota.'
            )}
            nextPageError={formCityQuery.isFetchNextPageError}
            onOpenChange={setFormCityOpen}
            onSearchChange={setFormCitySearch}
            onLoadMore={() => void formCityQuery.fetchNextPage()}
            onRetry={() => {
              if (formCityQuery.isFetchNextPageError) {
                void formCityQuery.fetchNextPage();
              } else {
                void formCityQuery.refetch();
              }
            }}
            onChange={(value, option) => {
              setLocalError(null);
              setKabupatenKotaId(value);
              setKabupatenKotaLabel(option.label);
            }}
            onClear={() => {
              setLocalError(null);
              setKabupatenKotaId('');
              setKabupatenKotaLabel('');
            }}
          />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <DecimalInput
            id="edf-min_weight-input"
            data-testid="edf-min_weight-input"
            label="Berat min (kg)"
            value={minWeight}
            onChange={(value) => {
              setLocalError(null);
              setMinWeight(value);
            }}
          />
          <DecimalInput
            id="edf-max_weight-input"
            data-testid="edf-max_weight-input"
            label="Berat maks (kg)"
            placeholder="Tanpa batas"
            value={maxWeight}
            onChange={(value) => {
              setLocalError(null);
              setMaxWeight(value);
            }}
          />
          <DecimalInput
            id="edf-delivery_fee-input"
            data-testid="edf-delivery_fee-input"
            label="Ongkos kirim (Rp)"
            value={deliveryFee}
            onChange={(value) => {
              setLocalError(null);
              setDeliveryFee(value);
            }}
          />
          <TextInput
            id="edf-estimasi-input"
            data-testid="edf-estimasi-input"
            label="Estimasi hari"
            placeholder="Contoh: 1-3"
            value={estimasi}
            onChange={(event) => {
              setLocalError(null);
              setEstimasi(event.target.value);
            }}
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            Berat maks kosong berarti tanpa batas; kabupaten/kota kosong
            berlaku untuk seluruh provinsi.
          </p>
        </div>
      </form>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
        <div className="grid min-w-0 grid-cols-1 items-center gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div
            className="relative z-30 flex min-w-0 items-center rounded-lg border border-input bg-background focus-within:ring-2 focus-within:ring-ring"
            data-testid="expedition-wilayah-filter-box"
          >
            <div className="min-w-0 flex-1">
              <WilayahCombobox
                id="edf-filter-provinsi-select"
                testId="edf-filter-provinsi-select"
                label="Filter provinsi"
                showLabel={false}
                grouped
                placeholder="Semua provinsi"
                value={filterProvinsiId}
                selectedLabel={filterProvinsiLabel}
                options={filterProvinces}
                loading={filterProvinceQuery.isLoading}
                loadingMore={filterProvinceQuery.isFetchingNextPage}
                hasMore={Boolean(filterProvinceQuery.hasNextPage)}
                error={getQueryError(
                  filterProvinceQuery.error,
                  'Gagal memuat provinsi.'
                )}
                nextPageError={filterProvinceQuery.isFetchNextPageError}
                onOpenChange={setFilterProvinceOpen}
                onSearchChange={setFilterProvinceSearch}
                onLoadMore={() => void filterProvinceQuery.fetchNextPage()}
                onRetry={() => {
                  if (filterProvinceQuery.isFetchNextPageError) {
                    void filterProvinceQuery.fetchNextPage();
                  } else {
                    void filterProvinceQuery.refetch();
                  }
                }}
                onChange={(value, option) => {
                  setFilterProvinsiId(value);
                  setFilterProvinsiLabel(option.label);
                  setFilterKabupatenKotaId('');
                  setFilterKabupatenKotaLabel('');
                  setFilterCityOpen(false);
                  setFilterCitySearch('');
                }}
                onClear={() => {
                  setFilterProvinsiId('');
                  setFilterProvinsiLabel('');
                  setFilterKabupatenKotaId('');
                  setFilterKabupatenKotaLabel('');
                  setFilterCityOpen(false);
                  setFilterCitySearch('');
                }}
              />
            </div>
            <div
              className="h-6 shrink-0 border-l border-input"
              role="separator"
              aria-orientation="vertical"
            />
            <div className="min-w-0 flex-1">
              <WilayahCombobox
                key={filterProvinsiId}
                id="edf-filter-kabupaten-kota-select"
                testId="edf-filter-kabupaten-kota-select"
                label="Filter kabupaten / kota"
                showLabel={false}
                grouped
                placeholder="Semua kota/kabupaten"
                value={filterKabupatenKotaId}
                selectedLabel={filterKabupatenKotaLabel}
                options={filterCities}
                loading={filterCityQuery.isLoading}
                loadingMore={filterCityQuery.isFetchingNextPage}
                hasMore={Boolean(filterCityQuery.hasNextPage)}
                error={getQueryError(
                  filterCityQuery.error,
                  'Gagal memuat kabupaten/kota.'
                )}
                nextPageError={filterCityQuery.isFetchNextPageError}
                onOpenChange={setFilterCityOpen}
                onSearchChange={setFilterCitySearch}
                onLoadMore={() => void filterCityQuery.fetchNextPage()}
                onRetry={() => {
                  if (filterCityQuery.isFetchNextPageError) {
                    void filterCityQuery.fetchNextPage();
                  } else {
                    void filterCityQuery.refetch();
                  }
                }}
                onChange={(value, option) => {
                  setFilterKabupatenKotaId(value);
                  setFilterKabupatenKotaLabel(option.label);
                }}
                onClear={() => {
                  setFilterKabupatenKotaId('');
                  setFilterKabupatenKotaLabel('');
                }}
              />
            </div>
          </div>
          <div className="min-w-0">
            <DataTableSearch
              className="pb-0"
              searchValue={search}
              searchLabel="Cari tarif ongkir"
              searchPlaceholder="Cari provinsi, kab/kota, atau estimasi..."
              searchTestId="expedition-delivery-fee-search"
              onSearchChange={setSearch}
              onSearchSubmit={() => submitSearch()}
            />
          </div>
        </div>

        <DataTable
          columns={columns}
          data={fees}
          rowKey={(row) => row.id}
          stickyHeader
          showSearch={false}
          scrollTestId="expedition-delivery-fees-table-scroll"
          scrollContainerClassName="min-h-[12rem] max-h-[60dvh] md:max-h-none"
          hasMore={
            Boolean(pageQuery.hasNextPage) &&
            !pageQuery.isFetchNextPageError
          }
          onLoadMore={() => {
            if (pageQuery.hasNextPage && !pageQuery.isFetchingNextPage) {
              void pageQuery.fetchNextPage();
            }
          }}
          isLoadingMore={pageQuery.isFetchingNextPage}
          loadMoreError={
            pageQuery.isFetchNextPageError
              ? getQueryError(pageQuery.error, 'Gagal memuat tarif berikutnya.')
              : null
          }
          onRetryLoadMore={() => {
            if (pageQuery.isFetchNextPageError) {
              void pageQuery.fetchNextPage();
            } else {
              void pageQuery.refetch();
            }
          }}
          sortKey={sort?.key ?? null}
          sortDirection={sort?.direction}
          onSort={toggleSort}
          emptyMessage={
            loading && fees.length === 0
              ? 'Memuat tarif ongkir...'
              : expedition
                ? 'Belum ada tarif ongkir terdaftar untuk ekspedisi ini.'
                : 'Pilih ekspedisi untuk melihat tarif ongkir.'
          }
          emptyTestId="expedition-delivery-fees-empty"
        />
      </div>
    </div>
  );

  return (
    <>
      {isInline ? (
        <section
          className="flex h-full min-h-0 min-w-0 flex-1 flex-col gap-3"
          data-testid="expedition-delivery-fee-panel"
        >
          {expedition ? content : null}
        </section>
      ) : (
        <Modal
          isOpen={isOpen}
          title={`Tarif Ongkir Ekspedisi — ${expedition?.name ?? ''}`}
          subtitle="Atur tarif berdasarkan tujuan dan rentang berat paket."
          testId="expedition-delivery-fee-modal"
          maxWidthClass="max-w-6xl"
          onClose={onClose}
          footer={
            <Button type="button" variant="secondary" onClick={onClose}>
              Tutup
            </Button>
          }
        >
          {content}
        </Modal>
      )}

      <ConfirmDialog
        isOpen={confirmSaveOpen}
        nested
        title={editingFee ? 'Konfirmasi Perbarui Tarif' : 'Konfirmasi Tambah Tarif'}
        message={
          editingFee
            ? 'Simpan perubahan tarif ongkos kirim ekspedisi ini?'
            : 'Tambahkan tarif ongkos kirim baru untuk ekspedisi ini?'
        }
        confirmLabel={editingFee ? 'Ya, Perbarui' : 'Ya, Tambah'}
        cancelLabel="Batal"
        loading={loading}
        onConfirm={handleConfirmSave}
        onCancel={() => setConfirmSaveOpen(false)}
      />

      <ConfirmDialog
        isOpen={pendingDelete !== null}
        nested
        title="Konfirmasi Hapus Tarif"
        message={`Hapus tarif ongkos kirim untuk ${pendingDelete?.kabupaten_kota?.name ?? pendingDelete?.provinsi?.name ?? 'wilayah ini'}?`}
        confirmLabel="Ya, Hapus"
        cancelLabel="Batal"
        loading={loading}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
};
