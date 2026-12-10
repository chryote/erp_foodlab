import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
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
  DecimalInput,
  SelectInput,
  type DataTableColumn,
  TextInput,
} from '@/components/ui';
import { DEFAULT_CPO_ENUMS, useMasterPaketCrudResource } from '@/lib/cpoResources';
import { getActiveCompanyId } from '@/lib/activeCompanyStorage';
import { cn } from '@/lib/utils';
import { useMenuCompany } from '@/lib/useMenuCompany';
import { PacketVendorCombobox } from '@/modules/CPO/PacketVendorCombobox';
import '../../cpoPage.css';
import './masterPaketPages.css';

type MasterTab = 'vendor' | 'default-package';
type PackageItemDraft = { item_id: number; quantity: string; price: string };
type DefaultPackageSortField =
  | 'brand_name'
  | 'packet_id'
  | 'packet_vendor_id'
  | 'price'
  | 'weight';
type DefaultPackageSort = {
  field: DefaultPackageSortField;
  direction: 'asc' | 'desc';
};
type TruncatedItemTextProps = {
  text: string;
  lineClamp: 1 | 2;
  testId: string;
  className?: string;
};

function isDefaultPackageSortField(
  key: string
): key is DefaultPackageSortField {
  return (
    key === 'brand_name' ||
    key === 'packet_id' ||
    key === 'packet_vendor_id' ||
    key === 'price' ||
    key === 'weight'
  );
}

function TruncatedItemText({
  text,
  lineClamp,
  testId,
  className,
}: TruncatedItemTextProps) {
  const textRef = useRef<HTMLSpanElement>(null);
  const containerRef = useRef<HTMLSpanElement>(null);
  const tooltipId = useId();
  const [isOverflowing, setIsOverflowing] = useState(false);
  const [isTooltipOpen, setIsTooltipOpen] = useState(false);

  useEffect(() => {
    const element = textRef.current;
    if (!element) return;

    const measureOverflow = () => {
      const overflowing =
        lineClamp === 1
          ? element.scrollWidth > element.clientWidth
          : element.scrollHeight > element.clientHeight;
      setIsOverflowing(overflowing);
      if (!overflowing) setIsTooltipOpen(false);
    };

    measureOverflow();
    const resizeObserver =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(measureOverflow);
    resizeObserver?.observe(element);
    window.addEventListener('resize', measureOverflow);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', measureOverflow);
    };
  }, [lineClamp, text]);

  useEffect(() => {
    if (!isTooltipOpen) return;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !containerRef.current?.contains(event.target)
      ) {
        setIsTooltipOpen(false);
      }
    };

    document.addEventListener('pointerdown', closeOnOutsidePointer);
    return () =>
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
  }, [isTooltipOpen]);

  return (
    <span
      ref={containerRef}
      className="relative block min-w-0"
      onMouseEnter={() => {
        if (isOverflowing) setIsTooltipOpen(true);
      }}
      onMouseLeave={() => setIsTooltipOpen(false)}
    >
      <span
        ref={textRef}
        role={isOverflowing ? 'button' : undefined}
        tabIndex={isOverflowing ? 0 : undefined}
        aria-describedby={
          isOverflowing && isTooltipOpen ? tooltipId : undefined
        }
        data-testid={testId}
        className={cn(
          lineClamp === 1
            ? 'block min-w-0 truncate'
            : 'line-clamp-2 min-w-0 break-words',
          className
        )}
        onClick={() => {
          if (isOverflowing) setIsTooltipOpen(true);
        }}
        onFocus={() => {
          if (isOverflowing) setIsTooltipOpen(true);
        }}
        onBlur={() => setIsTooltipOpen(false)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setIsTooltipOpen(false);
          } else if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            if (isOverflowing) setIsTooltipOpen(true);
          }
        }}
      >
        {text}
      </span>
      {isOverflowing && isTooltipOpen && (
        <span
          id={tooltipId}
          role="tooltip"
          className="absolute left-0 top-full z-50 mt-1 block w-max max-w-[min(20rem,80vw)] whitespace-normal break-words rounded-md border border-border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-lg"
        >
          {text}
        </span>
      )}
    </span>
  );
}

export function MasterPaketPageContent({
  initialTab = 'vendor',
}: {
  initialTab?: MasterTab;
}) {
  const { company, loading: companyLoading, error: companyError } =
    useMenuCompany();
  const [activeTab, setActiveTab] = useState<MasterTab>(initialTab);
  const [packageSort, setPackageSort] =
    useState<DefaultPackageSort | null>(null);
  const [packetName, setPacketName] = useState('');
  const [categoryName, setCategoryName] = useState('');
  const [brandName, setBrandName] = useState('');
  const [ownerKey, setOwnerKey] = useState('');
  const [selectedPacketVendor, setSelectedPacketVendor] =
    useState<PacketVendor | null>(null);
  const [packagePrice, setPackagePrice] = useState('0');
  const [packageWeight, setPackageWeight] = useState('0');
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [itemId, setItemId] = useState('');
  const [items, setItems] = useState<PackageItemDraft[]>([]);
  const [editing, setEditing] = useState<DefaultPackage | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DefaultPackage | null>(null);
  const [confirmSave, setConfirmSave] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const packageSortParam = packageSort
    ? `${packageSort.direction === 'desc' ? '-' : ''}${packageSort.field}`
    : undefined;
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
  } = useMasterPaketCrudResource(
    true,
    true,
    activeTab,
    false,
    packageSortParam
  );

  const handlePackageSort = (key: string) => {
    if (!isDefaultPackageSortField(key)) return;
    setPackageSort((current) => ({
      field: key,
      direction:
        current?.field === key && current.direction === 'asc'
          ? 'desc'
          : 'asc',
    }));
  };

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
  const selectedOwner = useMemo(() => {
    if (!ownerKey.startsWith('vendor:')) return undefined;
    const vendorId = Number(ownerKey.slice('vendor:'.length));
    return Number.isSafeInteger(vendorId)
      ? { packet_vendor_id: vendorId }
      : undefined;
  }, [ownerKey]);
  const eligibleItems = useMemo(
    () =>
      allItems.filter((item) => {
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
      {
        key: 'brand_name',
        header: 'Nama Brand',
        sortable: true,
        render: (row) => row.brand_name,
      },
      {
        key: 'packet_id',
        header: 'Nama Paket',
        sortable: true,
        render: (row) =>
          allPackets.find((packet) => packet.id === Number(row.packet_id))?.name ??
          row.packet?.name ??
          String(row.packet_id),
      },
      {
        key: 'packet_vendor_id',
        header: 'Vendor Paket',
        sortable: true,
        render: (row) =>
          row.company?.name ??
          row.packet_vendor?.name ??
          (selectedPacketVendor?.id === Number(row.packet_vendor_id)
            ? selectedPacketVendor.name
            : null) ??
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
        sortable: true,
        render: (row) =>
          new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            maximumFractionDigits: 0,
          }).format(Number(row.price ?? 0)),
      },
      {
        key: 'weight',
        header: 'Berat (kg)',
        sortable: true,
        render: (row) =>
          `${Number(row.weight ?? 0).toLocaleString('id-ID', {
            maximumFractionDigits: 2,
          })} kg`,
      },
      {
        key: 'actions',
        header: 'Aksi',
        sticky: true,
        render: (row) => (
          <div className="flex items-center gap-1">
            <Button
              variant="secondary"
              className="h-9 w-9 p-0"
              aria-label={`Edit ${String(row.id)}`}
              data-testid={`edit-row-${row.id}`}
              onClick={() => {
                clearError();
                setFormError(null);
                setEditing(row);
                setWizardStep(1);
                setPacketName(row.packet?.name ?? String(row.packet_id ?? ''));
                setCategoryName(row.packet_category?.name ?? String(row.packet_category_id ?? ''));
                setBrandName(row.brand_name);
                setOwnerKey(`vendor:${row.packet_vendor_id ?? ''}`);
                setSelectedPacketVendor(row.packet_vendor ?? null);
                setPackagePrice(String(row.price ?? 0));
                setPackageWeight(String(row.weight ?? 0));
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
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              variant="secondary"
              className="h-9 w-9 p-0"
              aria-label={`Hapus ${String(row.id)}`}
              data-testid={`delete-row-${row.id}`}
              onClick={() => setPendingDelete(row)}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        ),
      },
    ],
    [
      allIngredients,
      allItemPackets,
      allPacketCategories,
      allPackets,
      clearError,
      selectedPacketVendor,
    ]
  );

  const resetForm = () => {
    setEditing(null);
    setPacketName('');
    setCategoryName('');
    setBrandName('');
    setOwnerKey('');
    setSelectedPacketVendor(null);
    setPackagePrice('0');
    setPackageWeight('0');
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
    const weight = Number(packageWeight);
    if (!Number.isFinite(weight) || weight < 0) {
      setFormError('Berat paket harus bernilai 0 atau lebih.');
      return null;
    }
    return {
      packet_name: packetName.trim(),
      packet_category: categoryName.trim(),
      brand_name: brandName.trim(),
      packet_vendor_id: selectedOwner.packet_vendor_id,
      price: Math.round(price * 100) / 100,
      weight: Math.round(weight * 100) / 100,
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
          eyebrow="CPO / Kelola paket awal"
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
              className="grid min-h-0 min-w-0 grid-cols-1 gap-6 md:grid-cols-[30%_minmax(0,1fr)] xl:grid-cols-[40%_minmax(0,1fr)]"
            >
              <section
                data-testid="master-paket-crud-modal-form-panel"
                className="flex min-h-0 min-w-0 max-w-full flex-col gap-3"
              >
                <div className="flex items-center justify-between border-b border-border pb-2">
                  <div>
                    <h2 className="text-sm font-semibold">{editing ? 'Edit Paket Awal' : 'Input Paket Awal'}</h2>
                    <p className="text-xs text-muted-foreground">Langkah {wizardStep} dari 3</p>
                  </div>
                  <span data-testid="paket-awal-wizard-step-badge" className="rounded-full bg-muted px-2 py-1 text-xs">Screen {wizardStep}/3</span>
                </div>
                <div data-testid={`paket-awal-wizard-step-${wizardStep}`} className="flex min-w-0 max-w-full flex-col gap-3">
                  {wizardStep === 1 && (
                    <>
                      <TextInput
                        id="cpo-packet-names"
                        label="Nama Paket"
                        labelPlacement="left"
                        list="cpo-packet-names-list"
                        placeholder="Pilih atau masukkan nama paket..."
                        value={packetName}
                        className="min-w-0 max-w-full"
                        onChange={(event) => setPacketName(event.target.value)}
                      />
                      <datalist id="cpo-packet-names-list">{allPackets.map((packet) => <option key={packet.id} value={packet.name} />)}</datalist>
                      <TextInput
                        id="cpo-packet-categories"
                        label="Kategori Paket"
                        labelPlacement="left"
                        list="cpo-packet-categories-list"
                        placeholder="Pilih atau masukkan kategori paket..."
                        value={categoryName}
                        className="min-w-0 max-w-full"
                        onChange={(event) => setCategoryName(event.target.value)}
                      />
                      <datalist id="cpo-packet-categories-list">{allPacketCategories.map((category) => <option key={category.id} value={category.name} />)}</datalist>
                      <TextInput
                        id="cpo-package-brand-name"
                        label="Nama Brand"
                        labelPlacement="left"
                        placeholder="Masukkan nama brand..."
                        value={brandName}
                        className="min-w-0 max-w-full"
                        onChange={(event) => setBrandName(event.target.value)}
                      />
                      <PacketVendorCombobox
                        id="cpo-package-owner"
                        label="Vendor Paket"
                        labelPlacement="left"
                        placeholder="Pilih vendor..."
                        companyOwnerId={company?.id ?? getActiveCompanyId()}
                        value={ownerKey}
                        selectedLabel={
                          selectedPacketVendor?.name ??
                          editing?.packet_vendor?.name
                        }
                        onChange={(value, vendor) => {
                          setOwnerKey(value);
                          setSelectedPacketVendor(vendor ?? null);
                          setItems([]);
                        }}
                      />
                    </>
                  )}
                  {wizardStep === 2 && (
                    <>
                      <div className="flex min-w-0 max-w-full items-center gap-1">
                        <div className="min-w-0 max-w-full flex-1">
                          <SelectInput
                            id="cpo-package-item"
                            label="Pilih Item"
                            labelPlacement="left"
                            placeholder="Pilih item..."
                            options={eligibleItems
                              .filter((item) => !items.some((entry) => entry.item_id === item.id))
                              .map((item) => ({
                                value: String(item.id),
                                label: item.name,
                              }))}
                            value={itemId}
                            className="min-w-0 max-w-full"
                            onChange={(event) => setItemId(event.target.value)}
                          />
                        </div>
                        <Button
                          type="button"
                          variant="secondary"
                          className="h-9 w-9 shrink-0 p-0"
                          aria-label="Tambah Item"
                          title="Tambah Item"
                          onClick={() => {
                            if (!itemId.trim()) return;
                            const id = Number(itemId);
                            if (Number.isSafeInteger(id) && !items.some((entry) => entry.item_id === id)) {
                              setItems((previous) => [...previous, { item_id: id, quantity: '1', price: '0' }]);
                              setItemId('');
                            }
                          }}
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                      {items.length > 0 && (
                        <div
                          className="grid min-w-0 max-w-full grid-cols-[minmax(0,1fr)_36px_40px_54px_28px] items-center gap-1 px-1 text-xs font-medium text-muted-foreground"
                          aria-hidden="true"
                        >
                          <span>Nama Bahan</span>
                          <span>Kode</span>
                          <span>Qty</span>
                          <span>Harga</span>
                          <span />
                        </div>
                      )}
                      {items.map((item) => {
                        const detail = allItems.find((candidate) => candidate.id === item.item_id);
                        const itemName = detail?.name ?? `Item #${item.item_id}`;
                        return (
                          <div
                            key={item.item_id}
                            className="grid min-w-0 max-w-full grid-cols-[minmax(0,1fr)_36px_40px_54px_28px] items-center gap-1 px-1 text-sm"
                          >
                            <TruncatedItemText
                              text={itemName}
                              lineClamp={2}
                              testId={`paket-awal-item-name-${item.item_id}`}
                            />
                            <TruncatedItemText
                              text={detail?.code || '-'}
                              lineClamp={1}
                              testId={`paket-awal-item-code-${item.item_id}`}
                              className="text-xs text-muted-foreground"
                            />
                            <TextInput
                              aria-label={`Qty ${itemName}`}
                              type="number"
                              min="1"
                              value={item.quantity}
                              className="h-7 min-w-0 max-w-full px-1 text-xs"
                              onChange={(event) => setItems((previous) => previous.map((entry) => entry.item_id === item.item_id ? { ...entry, quantity: event.target.value } : entry))}
                            />
                            <DecimalInput
                              aria-label={`Harga ${itemName}`}
                              value={item.price}
                              className="h-7 min-w-0 max-w-full px-1 text-xs"
                              onChange={(value) => setItems((previous) => previous.map((entry) => entry.item_id === item.item_id ? { ...entry, price: value } : entry))}
                            />
                            <Button
                              type="button"
                              variant="secondary"
                              className="h-7 w-7 p-0"
                              aria-label={`Hapus ${itemName}`}
                              data-testid={`paket-awal-remove-item-${item.item_id}`}
                              onClick={() => setItems((previous) => previous.filter((entry) => entry.item_id !== item.item_id))}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          </div>
                        );
                      })}
                    </>
                  )}
                  {wizardStep === 3 && (
                    <>
                      <DecimalInput
                        id="cpo-package-total-price"
                        data-testid="cpo-package-total-price"
                        label="Total Harga Paket Awal"
                        labelPlacement="left"
                        value={packagePrice}
                        className="min-w-0 max-w-full"
                        onChange={setPackagePrice}
                      />
                      <DecimalInput
                        id="cpo-package-weight"
                        data-testid="cpo-package-weight"
                        label="Berat Paket (kg)"
                        labelPlacement="left"
                        value={packageWeight}
                        className="min-w-0 max-w-full"
                        onChange={setPackageWeight}
                      />
                    </>
                  )}
                </div>
                {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
                <div className="flex gap-2">
                  {wizardStep > 1 && <Button type="button" variant="secondary" onClick={() => setWizardStep((step) => (step - 1) as 1 | 2 | 3)}>Kembali</Button>}
                  {wizardStep < 3
                    ? <Button type="button" data-testid={`paket-awal-wizard-next-${wizardStep}`} onClick={advanceWizard}>Next</Button>
                    : <Button type="button" variant="primary" onClick={requestSavePackage} disabled={loading}>{editing ? 'Perbarui' : 'Simpan'}</Button>}
                  {editing && <Button type="button" variant="secondary" data-testid="paket-awal-wizard-cancel-edit" onClick={resetForm}>Batal Edit</Button>}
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
                  sortKey={packageSort?.field ?? null}
                  sortDirection={packageSort?.direction}
                  onSort={handlePackageSort}
                  stickyHeader
                  scrollContainerClassName="landscape:max-[900px]:!max-h-[calc(100dvh-8rem)] landscape:max-[900px]:min-h-32"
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
