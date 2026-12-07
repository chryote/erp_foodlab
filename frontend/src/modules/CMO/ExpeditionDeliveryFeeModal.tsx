import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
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
  SelectInput,
  TextInput,
} from '@/components/ui';
import {
  useExpeditionDeliveryFeeCrudResource,
  useWilayahCascadingResource,
} from '@/lib/cmoResources';
import { useDebouncedSearch } from '@/lib/useDebouncedValue';
import { formatCapitalIdr } from '@/modules/CFO/CapitalCompanyCrudModal';

export interface ExpeditionDeliveryFeeModalProps {
  expedition: Expedition | null;
  onClose: () => void;
}

function formatWeightRange(minWeight: number, maxWeight?: number | null): string {
  const fmt = (n: number) =>
    Number(n).toLocaleString('id-ID', { maximumFractionDigits: 2 });
  if (maxWeight == null) {
    return `> ${fmt(minWeight)} kg`;
  }
  return `${fmt(minWeight)}–${fmt(maxWeight)} kg`;
}

export const ExpeditionDeliveryFeeModal: React.FC<
  ExpeditionDeliveryFeeModalProps
> = ({ expedition, onClose }) => {
  const isOpen = expedition !== null;

  const [filterProvinsiId, setFilterProvinsiId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search);

  const [editingFee, setEditingFee] = useState<ExpeditionDeliveryFee | null>(
    null
  );
  const [provinsiId, setProvinsiId] = useState('');
  const [kabupatenKotaId, setKabupatenKotaId] = useState('');
  const [minWeight, setMinWeight] = useState('0');
  const [maxWeight, setMaxWeight] = useState('');
  const [deliveryFee, setDeliveryFee] = useState('0');
  const [estimasi, setEstimasi] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [pendingDelete, setPendingDelete] =
    useState<ExpeditionDeliveryFee | null>(null);

  const parsedFormProvinsiId = provinsiId ? Number(provinsiId) : null;
  const parsedFilterProvinsiId = filterProvinsiId
    ? Number(filterProvinsiId)
    : null;

  const {
    provinsiList,
    kabupatenList,
    loadingProvinsi,
    loadingKabupaten,
  } = useWilayahCascadingResource(parsedFormProvinsiId, null, null, isOpen);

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
    debouncedSearch
  );

  const resetForm = () => {
    setEditingFee(null);
    setProvinsiId('');
    setKabupatenKotaId('');
    setMinWeight('0');
    setMaxWeight('');
    setDeliveryFee('0');
    setEstimasi('');
    setLocalError(null);
    setConfirmSaveOpen(false);
  };

  useEffect(() => {
    if (!isOpen) {
      setFilterProvinsiId('');
      setSearch('');
      setPendingDelete(null);
      resetForm();
      clearError();
    }
  }, [isOpen, clearError]);

  const startEdit = (row: ExpeditionDeliveryFee) => {
    clearError();
    setLocalError(null);
    setEditingFee(row);
    setProvinsiId(String(row.provinsi_id));
    setKabupatenKotaId(
      row.kabupaten_kota_id != null ? String(row.kabupaten_kota_id) : ''
    );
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

  const handleRequestSave = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearError();
    if (!buildPayload()) {
      return;
    }
    setConfirmSaveOpen(true);
  };

  const handleConfirmSave = async () => {
    setConfirmSaveOpen(false);
    const payload = buildPayload();
    if (!payload) {
      return;
    }

    const result = editingFee
      ? await updateDeliveryFee(editingFee.id, payload)
      : await createDeliveryFee(payload);

    if (result) {
      resetForm();
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) {
      return;
    }
    const ok = await removeDeliveryFee(pendingDelete.id);
    if (ok && editingFee?.id === pendingDelete.id) {
      resetForm();
    }
    setPendingDelete(null);
  };

  const columns = useMemo<DataTableColumn<ExpeditionDeliveryFee>[]>(
    () => [
      {
        key: 'wilayah',
        header: 'Tujuan',
        render: (row) => (
          <div className="min-w-0 text-xs">
            <div className="font-medium text-foreground">
              {row.provinsi?.name ?? `Provinsi #${row.provinsi_id}`}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {row.kabupaten_kota?.name ?? 'Semua Kab/Kota (Default Provinsi)'}
            </div>
          </div>
        ),
      },
      {
        key: 'weight_range',
        header: 'Rentang Berat',
        render: (row) => (
          <Badge variant="neutral">
            {formatWeightRange(row.min_weight, row.max_weight)}
          </Badge>
        ),
      },
      {
        key: 'delivery_fee',
        header: 'Ongkos Kirim',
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
        render: (row) => (
          <div className="flex flex-nowrap items-center gap-1 whitespace-nowrap">
            <Button
              type="button"
              variant="secondary"
              className="h-7 w-7 p-0"
              aria-label="Edit Tarif"
              data-testid={`edit-fee-row-${row.id}`}
              onClick={() => startEdit(row)}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-7 w-7 p-0 text-destructive"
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

  return (
    <>
      <Modal
        isOpen={isOpen}
        title={`Tarif Ongkir Ekspedisi — ${expedition?.name ?? ''}`}
        subtitle="Atur ongkos kirim berdasarkan provinsi, kabupaten/kota, dan rentang berat paket (kg)"
        testId="expedition-delivery-fee-modal"
        maxWidthClass="max-w-6xl"
        onClose={onClose}
        footer={
          <Button type="button" variant="secondary" onClick={onClose}>
            Tutup
          </Button>
        }
      >
        {displayError && (
          <div
            role="alert"
            data-testid="expedition-delivery-fee-error"
            className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {displayError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          <form
            onSubmit={handleRequestSave}
            data-testid="expedition-delivery-fee-form"
            className="flex flex-col gap-3 rounded-xl border border-border bg-muted/20 p-4"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-foreground">
                {editingFee ? 'Edit Tarif Ongkir' : 'Tambah Tarif Ongkir'}
              </h4>
              {editingFee && (
                <Button
                  type="button"
                  variant="ghost"
                  className="h-6 px-2 text-[11px]"
                  onClick={resetForm}
                >
                  Batal Edit
                </Button>
              )}
            </div>

            <SelectInput
              id="edf-provinsi_id-select"
              data-testid="edf-provinsi_id-select"
              label="Provinsi"
              placeholder={
                loadingProvinsi ? 'Memuat provinsi...' : 'Pilih provinsi...'
              }
              options={provinsiList.map((p) => ({
                value: String(p.id),
                label: p.name,
              }))}
              value={provinsiId}
              onChange={(e) => {
                setLocalError(null);
                setProvinsiId(e.target.value);
                setKabupatenKotaId('');
              }}
            />

            <SelectInput
              id="edf-kabupaten_kota_id-select"
              data-testid="edf-kabupaten_kota_id-select"
              label="Kabupaten / Kota (Opsional)"
              disabled={!provinsiId || loadingKabupaten}
              placeholder={
                !provinsiId
                  ? 'Pilih provinsi dahulu...'
                  : loadingKabupaten
                    ? 'Memuat kab/kota...'
                    : 'Semua Kab/Kota (Default Provinsi)'
              }
              options={kabupatenList.map((k) => ({
                value: String(k.id),
                label: k.name,
              }))}
              value={kabupatenKotaId}
              onChange={(e) => {
                setLocalError(null);
                setKabupatenKotaId(e.target.value);
              }}
            />

            <div className="grid grid-cols-2 gap-2.5">
              <DecimalInput
                id="edf-min_weight-input"
                data-testid="edf-min_weight-input"
                label="Berat Min (kg)"
                value={minWeight}
                onChange={(val) => {
                  setLocalError(null);
                  setMinWeight(val);
                }}
              />
              <DecimalInput
                id="edf-max_weight-input"
                data-testid="edf-max_weight-input"
                label="Berat Max (kg)"
                placeholder="Kosong = tanpa batas"
                value={maxWeight}
                onChange={(val) => {
                  setLocalError(null);
                  setMaxWeight(val);
                }}
              />
            </div>

            <DecimalInput
              id="edf-delivery_fee-input"
              data-testid="edf-delivery_fee-input"
              label="Ongkos Kirim (Rp)"
              value={deliveryFee}
              onChange={(val) => {
                setLocalError(null);
                setDeliveryFee(val);
              }}
            />

            <TextInput
              id="edf-estimasi-input"
              data-testid="edf-estimasi-input"
              label="Estimasi Hari (Opsional)"
              placeholder="Contoh: 1-3"
              value={estimasi}
              onChange={(e) => {
                setLocalError(null);
                setEstimasi(e.target.value);
              }}
            />

            <Button
              type="submit"
              disabled={loading}
              data-testid="edf-submit-btn"
            >
              {loading
                ? 'Menyimpan...'
                : editingFee
                  ? 'Perbarui Tarif'
                  : 'Tambah Tarif'}
            </Button>
          </form>

          <div className="flex min-w-0 flex-col gap-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[220px_minmax(0,1fr)]">
              <SelectInput
                id="edf-filter-provinsi-select"
                data-testid="edf-filter-provinsi-select"
                placeholder="Semua Provinsi"
                options={provinsiList.map((p) => ({
                  value: String(p.id),
                  label: p.name,
                }))}
                value={filterProvinsiId}
                onChange={(e) => setFilterProvinsiId(e.target.value)}
              />
              <DataTableSearch
                searchValue={search}
                searchPlaceholder="Cari provinsi, kab/kota, atau estimasi..."
                onSearchChange={setSearch}
                onSearchSubmit={() => submitSearch()}
              />
            </div>

            <DataTable
              columns={columns}
              data={fees}
              rowKey={(row) => row.id}
              emptyMessage={
                loading && fees.length === 0
                  ? 'Memuat tarif ongkir...'
                  : 'Belum ada tarif ongkir terdaftar untuk ekspedisi ini.'
              }
              emptyTestId="expedition-delivery-fees-empty"
            />

            {pageQuery.hasNextPage && (
              <div className="flex justify-center pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={pageQuery.isFetchingNextPage}
                  onClick={() => void pageQuery.fetchNextPage()}
                >
                  {pageQuery.isFetchingNextPage
                    ? 'Memuat...'
                    : 'Muat Lebih Banyak'}
                </Button>
              </div>
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={confirmSaveOpen}
        nested
        title={
          editingFee ? 'Konfirmasi Perbarui Tarif' : 'Konfirmasi Tambah Tarif'
        }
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
