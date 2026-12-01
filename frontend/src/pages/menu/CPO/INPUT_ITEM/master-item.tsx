import { useMemo, useState } from 'react';
import type { Item, ItemPayload, ItemType, PacketVendor } from '@/api/client';
import { CardHeader, CrudModal, type CrudFieldConfig } from '@/components/ui';
import { getActiveCompanyId } from '@/lib/activeCompanyStorage';
import { DEFAULT_CPO_ENUMS, useItemCrudResource } from '@/lib/cpoResources';
import { cn } from '@/lib/utils';
import { useMenuCompany } from '@/lib/useMenuCompany';
import '../cpo-page.css';

type ItemTab = 'vendor' | 'internal';

export default function CpoMasterItemPage() {
  const { company, loading: companyLoading, error: companyError } =
    useMenuCompany();
  const [activeTab, setActiveTab] = useState<ItemTab>('vendor');
  const companyId = company?.id ?? getActiveCompanyId();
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
    true,
    true,
    activeTab === 'internal' ? companyId : null
  );
  const itemTypes =
    enums.item_type.length > 0
      ? enums.item_type
      : DEFAULT_CPO_ENUMS.item_type;
  const defaultItemType: ItemType = itemTypes[0]?.value ?? 'Bahan';
  const itemTypeOptions = useMemo(
    () => itemTypes.map(({ value, nama }) => ({ value, label: nama })),
    [itemTypes]
  );
  const typeNames = useMemo(
    () => new Map(itemTypes.map(({ value, nama }) => [value, nama])),
    [itemTypes]
  );
  const vendorNames = useMemo(() => {
    const map = new Map<number, string>();
    allPacketVendors.forEach((vendor: PacketVendor) => {
      map.set(Number(vendor.id), vendor.name);
    });
    return map;
  }, [allPacketVendors]);

  const fields = useMemo<CrudFieldConfig<Item>[]>(
    () => [
      ...(activeTab === 'vendor'
        ? [
            {
              key: 'packet_vendor_id' as const,
              label: 'Pilih Vendor',
              type: 'select' as const,
              placeholder: 'Pilih vendor...',
              options: allPacketVendors.map((vendor) => ({
                value: String(vendor.id),
                label: vendor.name,
              })),
              renderValue: (row: Item) =>
                vendorNames.get(Number(row.packet_vendor_id)) ??
                row.packet_vendor?.name ??
                String(row.packet_vendor_id ?? '-'),
            },
          ]
        : [
            {
              key: 'company_id' as const,
              label: 'Pilih Perusahaan',
              type: 'select' as const,
              defaultValue: companyId ? String(companyId) : '',
              disabled: true,
              options: company
                ? [{ value: String(company.id), label: company.name }]
                : [],
              renderValue: (row: Item) => row.company?.name ?? company?.name ?? '-',
            },
          ]),
      {
        key: 'type',
        label: 'Tipe Item',
        type: 'select',
        defaultValue: defaultItemType,
        options: itemTypeOptions,
        renderValue: (row) => typeNames.get(row.type) ?? row.type,
      },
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
    [
      activeTab,
      allPacketVendors,
      company,
      companyId,
      defaultItemType,
      itemTypeOptions,
      typeNames,
      vendorNames,
    ]
  );
  const items = useMemo(
    () =>
      allItems.filter((item) =>
        activeTab === 'vendor'
          ? item.packet_vendor_id != null
          : item.company_id != null && item.packet_vendor_id == null
      ),
    [activeTab, allItems]
  );

  const parsePayload = (values: Record<string, string>): ItemPayload | null => {
    const name = values.name?.trim();
    if (!name) return null;
    const payload: ItemPayload = {
      code: values.code?.trim() || null,
      name,
      type:
        itemTypes.find((option) => option.value === values.type)?.value ??
        defaultItemType,
    };
    if (activeTab === 'vendor') {
      const vendorId = Number(values.packet_vendor_id);
      if (!Number.isSafeInteger(vendorId)) return null;
      payload.packet_vendor_id = vendorId;
    } else {
      if (!companyId) return null;
      payload.company_id = companyId;
    }
    return payload;
  };

  if (companyLoading) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Memuat data perusahaan...</p>;
  }
  if (companyError) {
    return <p role="alert" className="text-sm text-destructive">{companyError}</p>;
  }

  return (
    <div className="cpo-page">
      <CardHeader
        eyebrow={`CPO / Master item${company ? ` / ${company.name}` : ''}`}
        title="Master Item"
      />
      <CrudModal
        isOpen
        pageMode
        title="Master Item"
        subtitle="Kelola item vendor dan item internal berdasarkan tipe item"
        testId="master-item-crud-modal"
        resetKey={`${activeTab}-${companyId ?? 0}`}
        tabs={
          <div
            role="tablist"
            aria-label="Tab Master Item"
            data-testid="master-item-tabs"
            className="flex flex-wrap items-end gap-1 border-b border-border pl-1"
          >
            {([
              ['vendor', 'Item Vendor'],
              ['internal', 'Item Internal'],
            ] as const).map(([tab, label]) => {
              const selected = tab === activeTab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-testid={`master-item-tab-${tab}`}
                  onClick={() => {
                    clearError();
                    setActiveTab(tab);
                  }}
                  className={cn(
                    'cursor-pointer rounded-t-lg border px-4 py-1.5 text-xs transition-colors',
                    selected
                      ? 'relative z-10 -mb-px border-border border-b-card bg-card font-bold text-primary shadow-2xs'
                      : 'border-transparent bg-muted/60 font-medium text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        }
        layout="split"
        labelPlacement="left"
        modalSize="expanded"
        pageSize={10}
        fields={fields}
        items={items}
        displayItems={items}
        emptyMessage={
          activeTab === 'vendor'
            ? 'Belum ada data item vendor.'
            : 'Belum ada data item internal.'
        }
        loading={loading}
        error={error}
        hasMore={Boolean(pageQuery.hasNextPage)}
        onLoadMore={() => {
          if (pageQuery.hasNextPage && !pageQuery.isFetchingNextPage) {
            void pageQuery.fetchNextPage();
          }
        }}
        isLoadingMore={pageQuery.isFetchingNextPage}
        loadMoreError={pageQuery.isFetchNextPageError ? 'Gagal memuat item berikutnya.' : null}
        onRetryLoadMore={() => {
          if (pageQuery.isFetchNextPageError) void pageQuery.fetchNextPage();
        }}
        onClose={() => undefined}
        onCreate={async (values) => {
          const payload = parsePayload(values);
          if (payload) await createItem(payload);
        }}
        onUpdate={async (id, values) => {
          const payload = parsePayload(values);
          if (payload) await updateItem(id, payload);
        }}
        onDelete={async (id) => {
          await removeItem(id);
        }}
      />
    </div>
  );
}
