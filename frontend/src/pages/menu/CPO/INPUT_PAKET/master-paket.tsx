import { useMemo, useState } from 'react';
import type {
  DefaultPackage,
  DefaultPackageWizardPayload,
  PacketVendor,
  PacketVendorPayload,
  PacketVendorType,
} from '@/api/client';
import {
  Button,
  CardHeader,
  ConfirmDialog,
  CrudModal,
  type CrudFieldConfig,
  DataTable,
  type DataTableColumn,
} from '@/components/ui';
import { DEFAULT_CPO_ENUMS, useMasterPaketCrudResource } from '@/lib/cpoResources';
import { getActiveCompanyId } from '@/lib/activeCompanyStorage';
import { cn } from '@/lib/utils';
import { useMenuCompany } from '@/lib/useMenuCompany';
import '../cpo-page.css';
import './master-paket-pages.css';

type MasterTab = 'vendor' | 'default-package';
type PackageItemDraft = { item_id: number; quantity: string; price: string };

export function MasterPaketPageContent({
  initialTab = 'vendor',
}: {
  initialTab?: MasterTab;
}) {
  const { company, companies, loading: companyLoading, error: companyError } =
    useMenuCompany();
  const [activeTab, setActiveTab] = useState<MasterTab>(initialTab);
  const [packetName, setPacketName] = useState('');
  const [categoryName, setCategoryName] = useState('');
  const [brandName, setBrandName] = useState('');
  const [ownerKey, setOwnerKey] = useState('');
  const [packagePrice, setPackagePrice] = useState('0');
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [itemId, setItemId] = useState('');
  const [items, setItems] = useState<PackageItemDraft[]>([]);
  const [editing, setEditing] = useState<DefaultPackage | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DefaultPackage | null>(null);
  const [confirmSave, setConfirmSave] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    enums,
    allPackets,
    allPacketVendors,
    allPacketCategories,
    allItems,
    allItemPackets,
    allDefaultPackages,
    allIngredients,
    pageQuery,
    loading,
    error,
    clearError,
    createPacketVendor,
    updatePacketVendor,
    removePacketVendor,
    createDefaultPackageWizard,
    updateDefaultPackageWizard,
    removeDefaultPackage,
  } = useMasterPaketCrudResource(true, true, activeTab);

  const vendorTypes =
    enums.packet_vendor_type?.length
      ? enums.packet_vendor_type
      : (DEFAULT_CPO_ENUMS.packet_vendor_type ?? []);
  const defaultVendorType: PacketVendorType =
    vendorTypes[0]?.value ?? 'Bahan';
  const vendorFields = useMemo<CrudFieldConfig<PacketVendor>[]>(
    () => [
      { key: 'name', label: 'Nama Vendor', placeholder: 'Contoh: PT. Vendor Utama' },
      {
        key: 'type',
        label: 'Tipe Vendor',
        type: 'select',
        defaultValue: defaultVendorType,
        options: vendorTypes.map(({ value, nama }) => ({ value, label: nama })),
        renderValue: (row) =>
          vendorTypes.find((option) => option.value === row.type)?.nama ??
          row.type ??
          defaultVendorType,
      },
    ],
    [defaultVendorType, vendorTypes]
  );
  const ownerOptions = useMemo(() => {
    const activeId = company?.id ?? getActiveCompanyId();
    const vendors = activeId
      ? allPacketVendors.filter(
          (vendor) => Number(vendor.company_owner_id) === Number(activeId)
        )
      : allPacketVendors;
    const companyOptions = activeId
      ? companies.filter((candidate) => Number(candidate.id) === Number(activeId))
      : companies;
    return [
      ...vendors.map((vendor) => ({
        key: `vendor:${vendor.id}`,
        label: `${vendor.name} (Vendor)`,
        company_id: null as number | null,
        packet_vendor_id: vendor.id,
      })),
      ...companyOptions.map((candidate) => ({
        key: `company:${candidate.id}`,
        label: `${candidate.name} (Perusahaan)`,
        company_id: candidate.id,
        packet_vendor_id: null as number | null,
      })),
    ];
  }, [allPacketVendors, companies, company?.id]);
  const selectedOwner = ownerOptions.find((option) => option.key === ownerKey);
  const eligibleItems = useMemo(
    () =>
      allItems.filter((item) => {
        if (selectedOwner?.company_id != null) {
          return Number(item.company_id) === Number(selectedOwner.company_id) &&
            item.packet_vendor_id == null;
        }
        if (selectedOwner?.packet_vendor_id != null) {
          return Number(item.packet_vendor_id) === Number(selectedOwner.packet_vendor_id) &&
            item.company_id == null;
        }
        return false;
      }),
    [allItems, selectedOwner]
  );
  const packageColumns = useMemo<DataTableColumn<DefaultPackage>[]>(
    () => [
      { key: 'no', header: 'No', render: (_row, index) => <code>{index + 1}</code> },
      { key: 'brand', header: 'Nama Brand', render: (row) => row.brand_name },
      {
        key: 'packet',
        header: 'Nama Paket',
        render: (row) =>
          allPackets.find((packet) => packet.id === Number(row.packet_id))?.name ??
          row.packet?.name ??
          String(row.packet_id),
      },
      {
        key: 'owner',
        header: 'Vendor Paket',
        render: (row) =>
          row.company?.name ??
          row.packet_vendor?.name ??
          ownerOptions.find(
            (option) =>
              Number(option.company_id) === Number(row.company_id) ||
              Number(option.packet_vendor_id) === Number(row.packet_vendor_id)
          )?.label ??
          '-',
      },
      {
        key: 'category',
        header: 'Kategori Paket',
        render: (row) =>
          allPacketCategories.find(
            (category) => category.id === Number(row.packet_category_id)
          )?.name ??
          row.packet_category?.name ??
          String(row.packet_category_id),
      },
      {
        key: 'price',
        header: 'Harga (Rp)',
        render: (row) =>
          new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            maximumFractionDigits: 0,
          }).format(Number(row.price ?? 0)),
      },
      {
        key: 'actions',
        header: 'Aksi',
        render: (row) => (
          <div className="flex items-center gap-1">
            <Button
              variant="secondary"
              data-testid={`edit-row-${row.id}`}
              onClick={() => {
                clearError();
                setFormError(null);
                setEditing(row);
                setWizardStep(1);
                setPacketName(row.packet?.name ?? String(row.packet_id ?? ''));
                setCategoryName(row.packet_category?.name ?? String(row.packet_category_id ?? ''));
                setBrandName(row.brand_name);
                setOwnerKey(
                  row.company_id != null
                    ? `company:${row.company_id}`
                    : `vendor:${row.packet_vendor_id}`
                );
                setPackagePrice(String(row.price ?? 0));
                const ingredientRows = allIngredients
                  .filter((ingredient) => Number(ingredient.default_package_id) === Number(row.id))
                  .map((ingredient) => {
                    const assignment = allItemPackets.find(
                      (candidate) =>
                        Number(candidate.item_id) === Number(ingredient.item_id) &&
                        (row.packet_id == null || Number(candidate.packet_id) === Number(row.packet_id))
                    );
                    return {
                      item_id: Number(ingredient.item_id),
                      quantity: String(assignment?.quantity ?? 1),
                      price: String(ingredient.price ?? 0),
                    };
                  });
                setItems(ingredientRows);
                setActiveTab('default-package');
              }}
            >
              Edit
            </Button>
            <Button
              variant="ghost"
              data-testid={`delete-row-${row.id}`}
              onClick={() => setPendingDelete(row)}
            >
              Hapus
            </Button>
          </div>
        ),
      },
    ],
    [allIngredients, allItemPackets, allPacketCategories, allPackets, clearError, ownerOptions]
  );

  const resetForm = () => {
    setEditing(null);
    setPacketName('');
    setCategoryName('');
    setBrandName('');
    setOwnerKey('');
    setPackagePrice('0');
    setItems([]);
    setItemId('');
    setFormError(null);
    setWizardStep(1);
  };
  const advanceWizard = () => {
    setFormError(null);
    if (wizardStep === 1) {
      if (!packetName.trim() || !categoryName.trim() || !brandName.trim() || !selectedOwner) {
        setFormError('Nama paket, kategori, nama brand, dan pemilik wajib diisi.');
        return;
      }
      setWizardStep(2);
      return;
    }
    if (
      wizardStep === 2 &&
      (!items.length ||
        items.some((item) =>
          !Number.isInteger(Number(item.quantity)) ||
          Number(item.quantity) < 1 ||
          !Number.isFinite(Number(item.price)) ||
          Number(item.price) < 0
        ))
    ) {
      setFormError('Tambahkan minimal satu item dengan quantity dan harga yang valid.');
      return;
    }
    setWizardStep(3);
  };
  const buildPackagePayload = (): DefaultPackageWizardPayload | null => {
    setFormError(null);
    if (!packetName.trim() || !categoryName.trim() || !brandName.trim() || !selectedOwner) {
      setFormError('Nama paket, kategori, nama brand, dan pemilik wajib diisi.');
      return null;
    }
    if (!items.length || items.some((item) =>
      !Number.isInteger(Number(item.quantity)) ||
      Number(item.quantity) < 1 ||
      !Number.isFinite(Number(item.price)) ||
      Number(item.price) < 0
    )) {
      setFormError('Tambahkan minimal satu item dengan quantity dan harga yang valid.');
      return null;
    }
    const price = Number(packagePrice);
    if (!Number.isFinite(price) || price < 0) {
      setFormError('Harga paket harus bernilai 0 atau lebih.');
      return null;
    }
    return {
      packet_name: packetName.trim(),
      packet_category: categoryName.trim(),
      brand_name: brandName.trim(),
      ...(selectedOwner.company_id != null
        ? { company_id: selectedOwner.company_id }
        : { packet_vendor_id: selectedOwner.packet_vendor_id }),
      price: Math.round(price * 100) / 100,
      items: items.map((item) => ({
        item_id: item.item_id,
        quantity: Math.floor(Number(item.quantity)),
        price: Math.round(Number(item.price) * 100) / 100,
      })),
    };
  };
  const requestSavePackage = () => {
    if (buildPackagePayload()) setConfirmSave(true);
  };
  const savePackage = async () => {
    const payload = buildPackagePayload();
    if (!payload) return;
    const result = editing
      ? await updateDefaultPackageWizard(editing.id, payload)
      : await createDefaultPackageWizard(payload);
    setConfirmSave(false);
    if (result) resetForm();
  };
  const parseVendor = (values: Record<string, string>): PacketVendorPayload | null => {
    const name = values.name?.trim();
    if (!name) return null;
    return {
      name,
      type: vendorTypes.find((option) => option.value === values.type)?.value ?? defaultVendorType,
    };
  };

  if (companyLoading) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Memuat data perusahaan...</p>;
  }
  if (companyError) {
    return <p role="alert" className="text-sm text-destructive">{companyError}</p>;
  }

  return (
    <>
      <div className="cpo-page cpo-master-paket-page">
        <CardHeader
          eyebrow={`CPO / Kelola paket awal${company ? ` / ${company.name}` : ''}`}
          title="Kelola paket awal"
        />
        <div
          role="tablist"
          aria-label="Master Paket Tabs"
          data-testid="master-paket-tabs"
          className="flex shrink-0 flex-wrap items-end gap-1 border-b border-border pl-1"
        >
          {([
            ['vendor', 'Vendor'],
            ['default-package', 'Paket Awal'],
          ] as const).map(([tab, label]) => {
            const selected = tab === activeTab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={selected}
                data-testid={`master-paket-tab-${tab}`}
                onClick={() => {
                  clearError();
                  setActiveTab(tab);
                  if (tab !== 'default-package') resetForm();
                }}
                className={cn(
                  'cursor-pointer rounded-t-lg border px-4 py-1.5 text-xs transition-colors',
                  selected
                    ? 'relative z-10 -mb-px border-border border-b-card bg-card font-bold text-primary shadow-2xs'
                    : 'border-transparent bg-slate-200/60 font-medium text-muted-foreground hover:bg-slate-200 hover:text-foreground'
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
        {activeTab === 'vendor' ? (
          <CrudModal
            isOpen
            pageMode
            title="Master Paket"
            subtitle="Kelola vendor paket dan paket awal"
            testId="master-paket-crud-modal"
            tabs={null}
            layout="split"
            labelPlacement="left"
            modalSize="expanded"
            pageSize={10}
            fields={vendorFields}
            items={allPacketVendors}
            displayItems={allPacketVendors}
            emptyMessage="Belum ada data vendor."
            loading={loading}
            error={error}
            hasMore={Boolean(pageQuery.hasNextPage)}
            onLoadMore={() => {
              if (pageQuery.hasNextPage && !pageQuery.isFetchingNextPage) void pageQuery.fetchNextPage();
            }}
            isLoadingMore={pageQuery.isFetchingNextPage}
            loadMoreError={pageQuery.isFetchNextPageError ? 'Gagal memuat vendor berikutnya.' : null}
            onRetryLoadMore={() => {
              if (pageQuery.isFetchNextPageError) void pageQuery.fetchNextPage();
            }}
            onClose={() => undefined}
            onCreate={async (values) => {
              const payload = parseVendor(values);
              if (payload) await createPacketVendor(payload);
            }}
            onUpdate={async (id, values) => {
              const payload = parseVendor(values);
              if (payload) await updatePacketVendor(id, payload);
            }}
            onDelete={async (id) => {
              await removePacketVendor(id);
            }}
          />
        ) : (
          <>
            {error && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</div>}
            <div
              data-testid="master-paket-crud-modal-split-layout"
              className="grid min-h-0 grid-cols-1 gap-6 lg:grid-cols-[440px_minmax(0,1fr)] xl:grid-cols-[480px_minmax(0,1fr)]"
            >
              <section
                data-testid="master-paket-crud-modal-form-panel"
                className="flex min-h-0 flex-col gap-3"
              >
                <div className="flex items-center justify-between border-b border-border pb-2">
                  <div>
                    <h2 className="text-sm font-semibold">{editing ? 'Edit Paket Awal' : 'Input Paket Awal'}</h2>
                    <p className="text-xs text-muted-foreground">Langkah {wizardStep} dari 3</p>
                  </div>
                  <span data-testid="paket-awal-wizard-step-badge" className="rounded-full bg-muted px-2 py-1 text-xs">Screen {wizardStep}/3</span>
                </div>
                <div data-testid={`paket-awal-wizard-step-${wizardStep}`} className="flex flex-col gap-3">
                  {wizardStep === 1 && (
                    <>
                      <label className="flex flex-col gap-1 text-sm">
                        Nama Paket
                        <input list="cpo-packet-names" value={packetName} onChange={(event) => setPacketName(event.target.value)} className="rounded-md border bg-background px-3 py-2" />
                      </label>
                      <datalist id="cpo-packet-names">{allPackets.map((packet) => <option key={packet.id} value={packet.name} />)}</datalist>
                      <label className="flex flex-col gap-1 text-sm">
                        Kategori Paket
                        <input list="cpo-packet-categories" value={categoryName} onChange={(event) => setCategoryName(event.target.value)} className="rounded-md border bg-background px-3 py-2" />
                      </label>
                      <datalist id="cpo-packet-categories">{allPacketCategories.map((category) => <option key={category.id} value={category.name} />)}</datalist>
                      <label className="flex flex-col gap-1 text-sm">
                        Nama Brand
                        <input value={brandName} onChange={(event) => setBrandName(event.target.value)} className="rounded-md border bg-background px-3 py-2" />
                      </label>
                      <label className="flex flex-col gap-1 text-sm">
                        Vendor Paket
                        <select value={ownerKey} onChange={(event) => { setOwnerKey(event.target.value); setItems([]); }} className="rounded-md border bg-background px-3 py-2">
                          <option value="">Pilih vendor atau perusahaan...</option>
                          {ownerOptions.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
                        </select>
                      </label>
                    </>
                  )}
                  {wizardStep === 2 && (
                    <>
                      <div className="flex gap-2">
                        <select aria-label="Pilih item" value={itemId} onChange={(event) => setItemId(event.target.value)} className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2">
                          <option value="">Pilih item...</option>
                          {eligibleItems.filter((item) => !items.some((entry) => entry.item_id === item.id)).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                        </select>
                        <Button type="button" variant="secondary" onClick={() => {
                          const id = Number(itemId);
                          if (Number.isSafeInteger(id) && !items.some((entry) => entry.item_id === id)) {
                            setItems((previous) => [...previous, { item_id: id, quantity: '1', price: '0' }]);
                            setItemId('');
                          }
                        }}>Tambah Item</Button>
                      </div>
                      {items.map((item) => {
                        const detail = allItems.find((candidate) => candidate.id === item.item_id);
                        return (
                          <div key={item.item_id} className="grid grid-cols-[minmax(0,1fr)_70px_100px_auto] items-center gap-2 text-sm">
                            <span className="truncate">{detail?.name ?? `Item #${item.item_id}`}</span>
                            <input aria-label={`Quantity ${detail?.name ?? item.item_id}`} type="number" min="1" value={item.quantity} onChange={(event) => setItems((previous) => previous.map((entry) => entry.item_id === item.item_id ? { ...entry, quantity: event.target.value } : entry))} className="rounded-md border bg-background px-2 py-1" />
                            <input aria-label={`Harga ${detail?.name ?? item.item_id}`} type="number" min="0" step="0.01" value={item.price} onChange={(event) => setItems((previous) => previous.map((entry) => entry.item_id === item.item_id ? { ...entry, price: event.target.value } : entry))} className="rounded-md border bg-background px-2 py-1" />
                            <Button type="button" variant="ghost" onClick={() => setItems((previous) => previous.filter((entry) => entry.item_id !== item.item_id))}>Hapus</Button>
                          </div>
                        );
                      })}
                    </>
                  )}
                  {wizardStep === 3 && (
                    <label className="flex flex-col gap-1 text-sm">
                      Total Harga Paket Awal
                      <input type="number" min="0" step="0.01" value={packagePrice} onChange={(event) => setPackagePrice(event.target.value)} className="rounded-md border bg-background px-3 py-2" />
                    </label>
                  )}
                </div>
                {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
                <div className="flex gap-2">
                  {wizardStep > 1 && <Button type="button" variant="secondary" onClick={() => setWizardStep((step) => (step - 1) as 1 | 2 | 3)}>Kembali</Button>}
                  {wizardStep < 3
                    ? <Button type="button" data-testid={`paket-awal-wizard-next-${wizardStep}`} onClick={advanceWizard}>Next</Button>
                    : <Button type="button" onClick={requestSavePackage} disabled={loading}>{editing ? 'Perbarui' : 'Simpan'}</Button>}
                  {editing && <Button type="button" variant="ghost" onClick={resetForm}>Batal Edit</Button>}
                </div>
              </section>
              <section
                data-testid="master-paket-crud-modal-table-panel"
                className="flex min-h-0 min-w-0 flex-col gap-4"
              >
                <DataTable
                  columns={packageColumns}
                  data={allDefaultPackages}
                  emptyMessage="Belum ada data paket awal."
                  rowKey={(row) => row.id}
                  stickyHeader
                  scrollTestId="master-paket-default-packages-scroll"
                  hasMore={Boolean(pageQuery.hasNextPage)}
                  onLoadMore={() => {
                    if (pageQuery.hasNextPage && !pageQuery.isFetchingNextPage) void pageQuery.fetchNextPage();
                  }}
                  isLoadingMore={pageQuery.isFetchingNextPage}
                  loadMoreError={pageQuery.isFetchNextPageError ? 'Gagal memuat paket berikutnya.' : null}
                  onRetryLoadMore={() => {
                    if (pageQuery.isFetchNextPageError) void pageQuery.fetchNextPage();
                  }}
                />
              </section>
            </div>
          </>
        )}
      </div>
      <ConfirmDialog
        isOpen={confirmSave}
        title={editing ? 'Konfirmasi Perbarui Paket Awal' : 'Konfirmasi Simpan Paket Awal'}
        message={`Apakah Anda yakin ingin ${editing ? 'memperbarui' : 'menyimpan'} paket awal "${brandName}"?`}
        confirmLabel={editing ? 'Ya, Perbarui' : 'Ya, Simpan'}
        cancelLabel="Batal"
        loading={loading}
        onConfirm={savePackage}
        onCancel={() => setConfirmSave(false)}
      />
      <ConfirmDialog
        isOpen={pendingDelete !== null}
        title="Konfirmasi Hapus Data"
        message={`Apakah Anda yakin ingin menghapus paket awal "${pendingDelete?.brand_name ?? ''}"?`}
        confirmLabel="Ya, Hapus"
        cancelLabel="Batal"
        loading={loading}
        onConfirm={async () => {
          if (!pendingDelete) return;
          const ok = await removeDefaultPackage(pendingDelete.id);
          if (ok && editing?.id === pendingDelete.id) resetForm();
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}

export default function CpoMasterPaketPage() {
  return <MasterPaketPageContent />;
}
