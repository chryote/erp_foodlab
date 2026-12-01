import { useMemo, useState } from 'react';
import type { Company, DefaultPackage, Ingredient, Item } from '@/api/client';
import {
  Badge,
  Button,
  CardHeader,
  DataTable,
  type DataTableColumn,
  Modal,
  SummaryBanner,
} from '@/components/ui';
import { useIngredientCrudResource } from '@/lib/cpoResources';
import { useMenuCompany } from '@/lib/useMenuCompany';
import '../cpo-page.css';

type DetailRow = {
  id: string;
  code: string;
  name: string;
  type: string;
  quantity: number;
  price: number;
};

const formatIdr = (value: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);

export default function CpoViewPaketAwalPage() {
  const { companies, loading: companyLoading, error: companyError } =
    useMenuCompany();
  const {
    allIngredients,
    allDefaultPackages,
    allItemPackets,
    allItems,
    pageQuery,
    loading,
    error,
  } = useIngredientCrudResource(true, true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const itemsById = useMemo(() => new Map<number, Item>(
    allItems.map((item) => [Number(item.id), item])
  ), [allItems]);
  const companiesById = useMemo(() => new Map<number, Company>(
    companies.map((company) => [Number(company.id), company])
  ), [companies]);
  const ingredientsByPackage = useMemo(() => {
    const map = new Map<number, Ingredient[]>();
    for (const ingredient of allIngredients) {
      const packageId = Number(ingredient.default_package_id);
      map.set(packageId, [...(map.get(packageId) ?? []), ingredient]);
    }
    return map;
  }, [allIngredients]);
  const resolveOwner = (row: DefaultPackage) => {
    if (row.company_id != null) {
      return row.company?.name ??
        companiesById.get(Number(row.company_id))?.name ??
        `Perusahaan #${row.company_id}`;
    }
    if (row.packet_vendor_id != null) {
      return row.packet_vendor?.name ?? `Vendor #${row.packet_vendor_id}`;
    }
    return '-';
  };
  const detailFor = (row: DefaultPackage): DetailRow[] => {
    const ingredients = ingredientsByPackage.get(Number(row.id)) ?? [];
    if (ingredients.length) {
      return ingredients.map((ingredient) => {
        const item = itemsById.get(Number(ingredient.item_id)) ?? ingredient.item;
        const assignment = allItemPackets.find(
          (entry) =>
            Number(entry.item_id) === Number(ingredient.item_id) &&
            (row.packet_id == null || Number(entry.packet_id) === Number(row.packet_id)) &&
            (row.company_id != null
              ? Number(entry.company_id) === Number(row.company_id)
              : row.packet_vendor_id != null
                ? Number(entry.packet_vendor_id) === Number(row.packet_vendor_id)
                : true)
        );
        return {
          id: `ingredient-${ingredient.id}`,
          code: item?.code || '-',
          name: item?.name ?? `Item #${ingredient.item_id}`,
          type: item?.type ?? '-',
          quantity: Number(assignment?.quantity ?? 1),
          price: Number(ingredient.price ?? 0),
        };
      });
    }
    if (row.item_packet) {
      const item = itemsById.get(Number(row.item_packet.item_id)) ?? row.item_packet.item;
      return [{
        id: `item-packet-${row.item_packet.id}`,
        code: item?.code || '-',
        name: item?.name ?? `Item #${row.item_packet.item_id}`,
        type: item?.type ?? '-',
        quantity: Number(row.item_packet.quantity ?? 1),
        price: Number(row.price ?? 0),
      }];
    }
    return [];
  };
  const selectedPackage = allDefaultPackages.find(
    (row) => Number(row.id) === selectedId
  ) ?? null;
  const detailRows = selectedPackage ? detailFor(selectedPackage) : [];
  const total = allDefaultPackages.reduce(
    (sum, row) => sum + (Number(row.price) || 0),
    0
  );
  const columns = useMemo<DataTableColumn<DefaultPackage>[]>(
    () => [
      { key: 'no', header: 'No', render: (_row, index) => <code>{index + 1}</code> },
      { key: 'brand', header: 'Nama Brand', render: (row) => row.brand_name },
      {
        key: 'packet',
        header: 'Nama Paket',
        render: (row) =>
          row.packet?.name ?? row.item_packet?.packet?.name ?? String(row.packet_id ?? '-'),
      },
      {
        key: 'category',
        header: 'Kategori Paket',
        render: (row) => row.packet_category?.name ?? String(row.packet_category_id),
      },
      { key: 'owner', header: 'Pemilik', render: (row) => resolveOwner(row) },
      {
        key: 'items',
        header: 'Jumlah Item',
        render: (row) => <Badge variant="neutral">{detailFor(row).length} item</Badge>,
      },
      { key: 'price', header: 'Harga Paket Awal', render: (row) => formatIdr(Number(row.price ?? 0)) },
      {
        key: 'actions',
        header: 'Aksi',
        render: (row) => (
          <Button
            variant="secondary"
            data-testid={`detail-paket-awal-row-${row.id}`}
            onClick={() => setSelectedId(row.id)}
          >
            Detail
          </Button>
        ),
      },
    ],
    [allItemPackets, companiesById, ingredientsByPackage, itemsById]
  );
  const detailColumns = useMemo<DataTableColumn<DetailRow>[]>(
    () => [
      { key: 'no', header: 'No', render: (_row, index) => <code>{index + 1}</code> },
      { key: 'code', header: 'Kode Item', render: (row) => row.code },
      { key: 'name', header: 'Nama Item', render: (row) => row.name },
      { key: 'type', header: 'Tipe', render: (row) => row.type },
      { key: 'quantity', header: 'Qty', render: (row) => row.quantity },
      { key: 'price', header: 'Harga', render: (row) => formatIdr(row.price) },
    ],
    []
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
        eyebrow="CPO / Kelola paket awal"
        title="Daftar paket awal"
      />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <SummaryBanner
        label={`Nilai Paket Awal Dimuat (${allDefaultPackages.length} Paket)`}
        value={formatIdr(total)}
        testId="view-paket-awal-total-banner"
      />
      <DataTable
        columns={columns}
        data={allDefaultPackages}
        emptyMessage={loading ? 'Memuat data paket awal...' : 'Belum ada data paket awal.'}
        rowKey={(row) => row.id}
        stickyHeader
        scrollTestId="view-paket-awal-modal-table-scroll"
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
      <Modal
        isOpen={selectedPackage !== null}
        title={selectedPackage?.brand_name ?? 'Detail Paket Awal'}
        subtitle={selectedPackage ? `${resolveOwner(selectedPackage)} · ${detailRows.length} item` : undefined}
        testId="view-paket-awal-detail-modal"
        maxWidthClass="max-w-4xl"
        onClose={() => setSelectedId(null)}
      >
        {selectedPackage && (
          <div className="flex flex-col gap-4">
            <div className="grid gap-3 rounded-xl border border-border bg-muted/25 p-4 sm:grid-cols-2">
              <div><span className="text-muted-foreground">Nama Paket: </span>{selectedPackage.packet?.name ?? selectedPackage.item_packet?.packet?.name ?? '-'}</div>
              <div><span className="text-muted-foreground">Kategori: </span>{selectedPackage.packet_category?.name ?? '-'}</div>
              <div><span className="text-muted-foreground">Pemilik: </span>{resolveOwner(selectedPackage)}</div>
              <div><span className="text-muted-foreground">Jumlah Item: </span>{detailRows.length}</div>
            </div>
            <SummaryBanner
              label={`Total Harga Paket Awal (${detailRows.length} item)`}
              value={formatIdr(Number(selectedPackage.price ?? 0))}
              testId="view-paket-awal-detail-total-banner"
            />
            <DataTable
              columns={detailColumns}
              data={detailRows}
              rowKey={(row) => row.id}
              emptyMessage="Belum ada rincian item pada paket awal ini."
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
