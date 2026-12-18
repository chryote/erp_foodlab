import { useMemo } from 'react';
import type { Item, ItemPayload, ItemType } from '@/api/client';
import { CrudModal, type CrudFieldConfig } from '@/components/ui';
import {
  DEFAULT_CPO_ENUMS,
  formatWeightKg,
  parseWeightKgInput,
  useItemCrudResource,
} from '@/lib/cpoResources';
import { useMenuCompany } from '@/lib/useMenuCompany';
import { PacketVendorCombobox } from '@/modules/CPO/PacketVendorCombobox';
import '../../cpoPage.css';

export default function CpoMasterItemPage() {
  const { loading: companyLoading, error: companyError } = useMenuCompany();
  const {
    enums,
    allItems,
    loading,
    error,
    createItem,
    updateItem,
    removeItem,
    pageQuery,
  } = useItemCrudResource(true, true, null, false);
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
  const fields = useMemo<CrudFieldConfig<Item>[]>(
    () => [
      {
        key: 'packet_vendor_id',
        label: 'Pilih Vendor',
        placeholder: 'Pilih vendor...',
        renderValue: (row) =>
          row.packet_vendor?.name ??
          String(row.packet_vendor_id ?? '-'),
        renderControl: ({
          id,
          value,
          disabled,
          placeholder,
          editingItem,
          onChange,
        }) => (
          <PacketVendorCombobox
            id={id}
            value={value ? `vendor:${value}` : ''}
            selectedLabel={editingItem?.packet_vendor?.name}
            disabled={disabled}
            placeholder={placeholder}
            onChange={(selection) =>
              onChange(
                selection.startsWith('vendor:')
                  ? selection.slice('vendor:'.length)
                  : ''
              )
            }
          />
        ),
      },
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
    [defaultItemType, itemTypeOptions, typeNames]
  );
  const items = useMemo(
    () => allItems.filter((item) => item.packet_vendor_id != null),
    [allItems]
  );

  const parsePayload = (values: Record<string, string>): ItemPayload | null => {
    const name = values.name?.trim();
    if (!name) return null;
    const vendorId = Number(values.packet_vendor_id);
    if (!Number.isSafeInteger(vendorId)) return null;
    const weight = parseWeightKgInput(values.weight);
    if (weight === null) return null;
    const payload: ItemPayload = {
      packet_vendor_id: vendorId,
      code: values.code?.trim() || null,
      name,
      type:
        itemTypes.find((option) => option.value === values.type)?.value ??
        defaultItemType,
      weight,
    };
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
      <CrudModal
        isOpen
        pageMode
        eyebrow="CPO / Kelola item"
        title="Master Item"
        testId="master-item-crud-modal"
        resetKey="vendor"
        layout="split"
        labelPlacement="left"
        modalSize="expanded"
        pageSize={10}
        fields={fields}
        items={items}
        displayItems={items}
        emptyMessage="Belum ada data item vendor."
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
