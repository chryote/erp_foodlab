import { useMemo } from 'react';
import type { Item, ItemPayload, ItemType, PacketVendor } from '@/api/client';
import { CardHeader, CrudModal, type CrudFieldConfig } from '@/components/ui';
import { DEFAULT_CPO_ENUMS, useItemCrudResource } from '@/lib/cpoResources';
import { useMenuCompany } from '@/lib/useMenuCompany';
import '../cpo-page.css';

export default function CpoKelolaVendorPage() {
  const { company, loading: companyLoading, error: companyError } =
    useMenuCompany();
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
  } = useItemCrudResource(true, true, null);
  const itemTypes =
    enums.item_type.length > 0
      ? enums.item_type
      : DEFAULT_CPO_ENUMS.item_type;
  const itemTypeOptions = useMemo(
    () => itemTypes.map((option) => ({ value: option.value, label: option.nama })),
    [itemTypes]
  );
  const defaultItemType: ItemType = itemTypes[0]?.value ?? 'Bahan';
  const vendorsById = useMemo(() => {
    const map = new Map<number, PacketVendor>();
    allPacketVendors.forEach((vendor) => map.set(vendor.id, vendor));
    return map;
  }, [allPacketVendors]);

  const fields = useMemo<CrudFieldConfig<Item>[]>(
    () => [
      {
        key: 'packet_vendor_id',
        label: 'Pilih Vendor',
        type: 'select',
        placeholder: 'Pilih vendor...',
        options: allPacketVendors.map((vendor) => ({
          value: String(vendor.id),
          label: vendor.name,
        })),
        renderValue: (row) =>
          vendorsById.get(Number(row.packet_vendor_id))?.name ??
          row.packet_vendor?.name ??
          String(row.packet_vendor_id ?? '-'),
      },
      {
        key: 'type',
        label: 'Tipe Item',
        type: 'select',
        defaultValue: defaultItemType,
        options: itemTypeOptions,
        renderValue: (row) =>
          itemTypes.find((option) => option.value === row.type)?.nama ??
          row.type,
      },
      {
        key: 'code',
        label: 'Kode Item',
        optional: true,
        placeholder: 'Contoh: ITM-001',
        renderValue: (row) => row.code || '-',
      },
      { key: 'name', label: 'Nama Item', placeholder: 'Contoh: Kardus Kemasan 30x20' },
    ],
    [allPacketVendors, defaultItemType, itemTypeOptions, itemTypes, vendorsById]
  );

  const parsePayload = (values: Record<string, string>): ItemPayload | null => {
    const packetVendorId = Number(values.packet_vendor_id);
    const name = values.name?.trim();
    if (!Number.isSafeInteger(packetVendorId) || !name) return null;
    return {
      packet_vendor_id: packetVendorId,
      code: values.code?.trim() || null,
      name,
      type:
        itemTypes.find((option) => option.value === values.type)?.value ??
        defaultItemType,
    };
  };
  const vendorItems = useMemo(
    () => allItems.filter((item) => item.packet_vendor_id != null),
    [allItems]
  );

  if (companyLoading) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Memuat data perusahaan...</p>;
  }
  if (companyError) {
    return <p role="alert" className="text-sm text-destructive">{companyError}</p>;
  }

  return (
    <div className="cpo-page">
      <CardHeader
        eyebrow={`CPO / Kelola vendor${company ? ` / ${company.name}` : ''}`}
        title="Kelola vendor"
      />
      <CrudModal
        isOpen
        pageMode
        title="Item Vendor"
        subtitle="Kelola item yang disediakan oleh vendor"
        testId="master-item-crud-modal"
        resetKey="vendor"
        layout="split"
        labelPlacement="left"
        modalSize="expanded"
        pageSize={10}
        fields={fields}
        items={vendorItems}
        displayItems={vendorItems}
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
