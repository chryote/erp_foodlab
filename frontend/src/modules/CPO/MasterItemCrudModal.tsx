import React, { useMemo } from 'react';
import type {
  Company,
  Item,
  ItemPayload,
  ItemType,
  PacketVendor,
} from '@/api/client';
import { type CrudFieldConfig, CrudModal } from '@/components/ui';
import {
  DEFAULT_CPO_ENUMS,
  formatWeightKg,
  parseWeightKgInput,
  useItemCrudResource,
} from '@/lib/cpoResources';
import { cn } from '@/lib/utils';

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
  onClose,
}) => {
  const {
    enums,
    allItems,
    allPacketVendors,
    loading,
    error,
    createItem,
    updateItem,
    removeItem,
    pageQuery,
  } = useItemCrudResource(isOpen, pageMode, null);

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

  const vendorItems = useMemo<Item[]>(
    () => allItems.filter((item) => item.packet_vendor_id != null),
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
        placeholder: 'Contoh: Kardus Kemasan 30x20',
      },
      {
        key: 'weight',
        label: 'Berat (kg)',
        type: 'decimal',
        optional: true,
        defaultValue: '0',
        placeholder: 'Contoh: 0,5',
        renderValue: (row) => formatWeightKg(row.weight),
      },
    ],
    []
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

    const packetVendorId = parseInt(values.packet_vendor_id ?? '', 10);
    if (!Number.isFinite(packetVendorId)) {
      return null;
    }

    const weight = parseWeightKgInput(values.weight);
    if (weight === null) {
      return null;
    }

    return {
      packet_vendor_id: packetVendorId,
      code: code || null,
      name,
      type,
      weight,
    };
  };

  const tabsBar = (
    <div
      role="tablist"
      aria-label="Tab Master Item"
      data-testid="master-item-tabs"
      className="flex flex-wrap items-end gap-1 border-b border-border pl-1"
    >
      <button
        type="button"
        role="tab"
        aria-selected="true"
        data-testid="master-item-tab-vendor"
        className={cn(
          'cursor-pointer rounded-t-lg border px-4 py-1.5 text-xs transition-colors',
          'relative z-10 -mb-px border-border border-b-card bg-card font-bold text-primary shadow-2xs'
        )}
      >
        Item Vendor
      </button>
    </div>
  );

  return (
    <CrudModal
      isOpen={isOpen}
      pageMode={pageMode}
      title="Master Item"
      testId="master-item-crud-modal"
      tabs={tabsBar}
      resetKey="vendor"
      layout="split"
      labelPlacement="left"
      modalSize="expanded"
      pageSize={10}
      fields={vendorFields}
      emptyMessage="Belum ada data item vendor."
      items={vendorItems}
      displayItems={pageMode ? vendorItems : undefined}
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
