import React, { useMemo, useState } from 'react';
import type { Brand, BrandPayload } from '@/api/client';
import {
  type CrudComputedColumnConfig,
  type CrudFieldConfig,
  CrudModal,
} from '@/components/ui';
import { useBrandCrudResource } from '@/lib/cmoResources';
import { useDebouncedSearch } from '@/lib/useDebouncedValue';

type BrandSortKey = 'name' | 'outlets_count';
type SortDirection = 'asc' | 'desc';

export const CmoMasterBrandPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search);
  const [sort, setSort] = useState<{
    key: BrandSortKey;
    direction: SortDirection;
  } | null>(null);

  const sortParam = sort
    ? `${sort.direction === 'desc' ? '-' : ''}${sort.key},id`
    : 'name,id';

  const {
    brands,
    pageQuery,
    loading,
    error,
    clearError,
    createBrand,
    updateBrand,
    removeBrand,
  } = useBrandCrudResource(true, true, debouncedSearch, sortParam);

  const fields = useMemo<CrudFieldConfig<Brand>[]>(
    () => [
      {
        key: 'name',
        label: 'Nama Brand',
        placeholder: 'Contoh: Ossitea, Kopiko',
        sortable: true,
      },
    ],
    []
  );

  const computedColumns = useMemo<CrudComputedColumnConfig<Brand>[]>(
    () => [
      {
        key: 'outlets_count',
        label: 'Jumlah Outlet',
        sortable: true,
        render: (row) => (row.outlets_count ?? 0).toLocaleString('id-ID'),
      },
    ],
    []
  );

  const parsePayload = (
    values: Record<string, string>
  ): BrandPayload | null => {
    const name = (values.name ?? '').trim();
    if (!name) {
      return null;
    }
    return { name };
  };

  const handleSort = (key: string) => {
    if (key !== 'name' && key !== 'outlets_count') {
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

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Master Brand</h1>
        <p className="text-sm text-muted-foreground">
          Kelola daftar brand resmi (contoh: Ossitea, Kopiko) untuk outlet dan POS.
        </p>
      </div>

      <CrudModal
        isOpen
        pageMode
        title="Master Brand"
        subtitle="Daftar brand aktif yang disinkronkan otomatis ke sistem POS."
        testId="master-brand-crud"
        layout="split"
        labelPlacement="left"
        pageSize={10}
        fields={fields}
        computedColumns={computedColumns}
        emptyMessage="Belum ada data brand."
        items={brands}
        displayItems={brands}
        searchValue={search}
        onSearchChange={setSearch}
        onSearchSubmit={submitSearch}
        sortKey={sort?.key ?? null}
        sortDirection={sort?.direction}
        onSort={handleSort}
        hasMore={
          Boolean(pageQuery.hasNextPage) && !pageQuery.isFetchNextPageError
        }
        onLoadMore={() => {
          if (pageQuery.hasNextPage && !pageQuery.isFetchingNextPage) {
            void pageQuery.fetchNextPage();
          }
        }}
        isLoadingMore={pageQuery.isFetchingNextPage}
        loadMoreError={
          pageQuery.isFetchNextPageError
            ? 'Gagal memuat brand berikutnya.'
            : null
        }
        onRetryLoadMore={() => {
          void (pageQuery.isFetchNextPageError
            ? pageQuery.fetchNextPage()
            : pageQuery.refetch());
        }}
        loading={loading}
        error={error}
        onClose={() => {
          clearError();
        }}
        onCreate={async (values) => {
          const payload = parsePayload(values);
          if (payload) {
            await createBrand(payload);
          }
        }}
        onUpdate={async (id, values) => {
          const payload = parsePayload(values);
          if (payload) {
            await updateBrand(id, payload);
          }
        }}
        onDelete={async (id) => {
          await removeBrand(id);
        }}
      />
    </div>
  );
};

export default CmoMasterBrandPage;
