import React, { useEffect, useMemo, useState } from 'react';
import type {
  Company,
  Item,
  ItemPayload,
  ItemType,
  PacketVendor,
} from '@/api/client';
import { type CrudFieldConfig, CrudModal } from '@/components/ui';
import { getActiveCompanyId } from '@/lib/activeCompanyStorage';
import { DEFAULT_CPO_ENUMS, useItemCrudResource } from '@/lib/cpoResources';
import { cn } from '@/lib/utils';

export type MasterItemTabKey = 'vendor' | 'internal';

export const MASTER_ITEM_TABS: Array<{
  key: MasterItemTabKey;
  label: string;
}> = [
  { key: 'vendor', label: 'Item Vendor' },
  { key: 'internal', label: 'Item Internal' },
];

export interface MasterItemCrudModalProps {
  isOpen: boolean;
  pageMode?: boolean;
  company?: Company | null;
  companies?: Company[];
  onClose: () => void;
}

export const MasterItemCrudModal: React.FC<MasterItemCrudModalProps> = ({
  isOpen,
  pageMode = false,
  company = null,
  companies,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<MasterItemTabKey>('vendor');

  const activeCompany = useMemo<Company | null>(() => {
    if (company) {
      return company;
    }
    const activeCompanyId = getActiveCompanyId();
    if (activeCompanyId !== null && companies && companies.length > 0) {
      return companies.find((c) => c.id === activeCompanyId) ?? null;
    }
    return null;
  }, [companies, company]);

  const {
    enums,
    allItems,
    allPacketVendors,
    loading,
    error,
    clearError,
    createItem,
    updateItem,
    removeItem,
    pageQuery,
  } = useItemCrudResource(
    isOpen,
    pageMode,
    activeTab === 'internal' ? (activeCompany?.id ?? getActiveCompanyId()) : null
  );

  useEffect(() => {
    if (!isOpen) {
      setActiveTab('vendor');
      clearError();
    }
  }, [isOpen, clearError]);

  const itemTypes = useMemo(
    () =>
      enums.item_type.length > 0
        ? enums.item_type
        : DEFAULT_CPO_ENUMS.item_type,
    [enums.item_type]
  );

  const defaultItemType: ItemType = itemTypes[0]?.value ?? 'Bahan';

  const itemTypeOptions = useMemo(
    () =>
      itemTypes.map((opt) => ({
        value: opt.value,
        label: opt.nama,
      })),
    [itemTypes]
  );

  const itemTypeLabelMap = useMemo(
    () => new Map(itemTypes.map((opt) => [opt.value, opt.nama])),
    [itemTypes]
  );

  const packetVendorsById = useMemo(() => {
    const map = new Map<number, PacketVendor>();
    for (const vendor of allPacketVendors) {
      map.set(Number(vendor.id), vendor);
    }
    return map;
  }, [allPacketVendors]);

  const vendorOptions = useMemo(
    () =>
      allPacketVendors.map((vendor) => ({
        value: String(vendor.id),
        label: vendor.name,
      })),
    [allPacketVendors]
  );

  const renderVendorName = useMemo(
    () =>
      (
        packetVendorId: number | null | undefined,
        fallbackVendor?: PacketVendor | null
      ) =>
        packetVendorsById.get(Number(packetVendorId))?.name ??
        fallbackVendor?.name ??
        String(packetVendorId ?? ''),
    [packetVendorsById]
  );

  const availableCompanies = useMemo<Company[]>(() => {
    if (companies && companies.length > 0) {
      return companies;
    }
    return activeCompany ? [activeCompany] : [];
  }, [companies, activeCompany]);

  const companiesById = useMemo(() => {
    const map = new Map<number, Company>();
    for (const item of availableCompanies) {
      map.set(Number(item.id), item);
    }
    return map;
  }, [availableCompanies]);

  const defaultCompanyId = activeCompany ? String(activeCompany.id) : '';

  const companyOptions = useMemo(
    () =>
      activeCompany
        ? [{ value: String(activeCompany.id), label: activeCompany.name }]
        : [],
    [activeCompany]
  );

  const renderCompanyName = useMemo(
    () =>
      (companyId: number | null | undefined, fallbackCompany?: Company | null) =>
        companiesById.get(Number(companyId))?.name ??
        fallbackCompany?.name ??
        String(companyId ?? ''),
    [companiesById]
  );

  const vendorItems = useMemo<Item[]>(
    () => allItems.filter((item) => item.packet_vendor_id != null),
    [allItems]
  );

  const internalItems = useMemo<Item[]>(
    () =>
      allItems.filter(
        (item) => item.company_id != null && item.packet_vendor_id == null
      ),
    [allItems]
  );

  const typeField = useMemo<CrudFieldConfig<Item>>(
    () => ({
      key: 'type',
      label: 'Tipe Item',
      type: 'select',
      placeholder: 'Pilih tipe item...',
      defaultValue: defaultItemType,
      options: itemTypeOptions,
      renderValue: (row) => itemTypeLabelMap.get(row.type) ?? row.type,
    }),
    [defaultItemType, itemTypeLabelMap, itemTypeOptions]
  );

  const sharedItemFields = useMemo<CrudFieldConfig<Item>[]>(
    () => [
      {
        key: 'code',
        label: 'Kode Item',
        optional: true,
        placeholder: 'Contoh: ITM-001',
        renderValue: (row) => row.code || '-',
      },
      {
        key: 'name',
        label: 'Nama Item',
        placeholder:
          activeTab === 'vendor'
            ? 'Contoh: Kardus Kemasan 30x20'
            : 'Contoh: Tepung Terigu 1kg',
      },
    ],
    [activeTab]
  );

  const vendorFields = useMemo<CrudFieldConfig<Item>[]>(
    () => [
      {
        key: 'packet_vendor_id',
        label: 'Pilih Vendor',
        type: 'select',
        placeholder: 'Pilih vendor...',
        defaultValue: '',
        options: vendorOptions,
        renderValue: (row) =>
          renderVendorName(row.packet_vendor_id, row.packet_vendor),
      },
      typeField,
      ...sharedItemFields,
    ],
    [renderVendorName, sharedItemFields, typeField, vendorOptions]
  );

  const internalFields = useMemo<CrudFieldConfig<Item>[]>(
    () => [
      {
        key: 'company_id',
        label: 'Pilih Perusahaan',
        type: 'select',
        placeholder: 'Pilih perusahaan...',
        defaultValue: defaultCompanyId,
        disabled: true,
        options: companyOptions,
        renderValue: (row) => renderCompanyName(row.company_id, row.company),
      },
      typeField,
      ...sharedItemFields,
    ],
    [
      companyOptions,
      defaultCompanyId,
      renderCompanyName,
      sharedItemFields,
      typeField,
    ]
  );

  const parseItemPayload = (
    values: Record<string, string>
  ): ItemPayload | null => {
    const code = (values.code ?? '').trim();
    const name = (values.name ?? '').trim();
    const rawType = (values.type ?? '').trim();
    const type: ItemType =
      itemTypes.find((opt) => opt.value === rawType)?.value ?? defaultItemType;

    if (!name) {
      return null;
    }

    if (activeTab === 'vendor') {
      const packetVendorId = parseInt(values.packet_vendor_id ?? '', 10);
      if (!Number.isFinite(packetVendorId)) {
        return null;
      }
      return {
        packet_vendor_id: packetVendorId,
        code: code || null,
        name,
        type,
      };
    }

    const companyId = activeCompany?.id ?? parseInt(values.company_id ?? '', 10);
    if (!Number.isFinite(companyId)) {
      return null;
    }
    return {
      company_id: companyId,
      code: code || null,
      name,
      type,
    };
  };

  const tabsBar = (
    <div
      role="tablist"
      aria-label="Tab Master Item"
      data-testid="master-item-tabs"
      className="flex flex-wrap items-end gap-1 border-b border-border pl-1"
    >
      {MASTER_ITEM_TABS.map((tab) => {
        const isSelected = tab.key === activeTab;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={isSelected}
            data-testid={`master-item-tab-${tab.key}`}
            onClick={() => {
              clearError();
              setActiveTab(tab.key);
            }}
            className={cn(
              'cursor-pointer rounded-t-lg border px-4 py-1.5 text-xs transition-colors',
              isSelected
                ? 'relative z-10 -mb-px border-border border-b-card bg-card font-bold text-primary shadow-2xs'
                : 'border-transparent bg-muted/60 font-medium text-muted-foreground hover:bg-muted hover:text-foreground'
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );

  const displayedItems = activeTab === 'vendor' ? vendorItems : internalItems;

  return (
    <CrudModal
      isOpen={isOpen}
      pageMode={pageMode}
      title="Master Item"
      subtitle="Kelola item vendor dan item internal berdasarkan tipe item"
      testId="master-item-crud-modal"
      tabs={tabsBar}
      resetKey={`${activeTab}-${activeCompany?.id ?? 0}`}
      layout="split"
      labelPlacement="left"
      modalSize="expanded"
      pageSize={10}
      fields={activeTab === 'vendor' ? vendorFields : internalFields}
      emptyMessage={
        activeTab === 'vendor'
          ? 'Belum ada data item vendor.'
          : 'Belum ada data item internal.'
      }
      items={displayedItems}
      displayItems={pageMode ? displayedItems : undefined}
      hasMore={pageMode && Boolean(pageQuery.hasNextPage)}
      onLoadMore={
        pageMode
          ? () => {
              if (pageQuery.hasNextPage && !pageQuery.isFetchingNextPage) {
                void pageQuery.fetchNextPage();
              }
            }
          : undefined
      }
      isLoadingMore={pageMode && pageQuery.isFetchingNextPage}
      loadMoreError={
        pageMode && pageQuery.isFetchNextPageError
          ? 'Gagal memuat item berikutnya.'
          : null
      }
      onRetryLoadMore={
        pageMode
          ? () => {
              if (pageQuery.isFetchNextPageError) {
                void pageQuery.fetchNextPage();
              }
            }
          : undefined
      }
      loading={loading}
      error={error}
      onClose={onClose}
      onCreate={async (values) => {
        const payload = parseItemPayload(values);
        if (payload) {
          await createItem(payload);
        }
      }}
      onUpdate={async (id, values) => {
        const payload = parseItemPayload(values);
        if (payload) {
          await updateItem(id, payload);
        }
      }}
      onDelete={async (id) => {
        await removeItem(id);
      }}
    />
  );
};
