import React, { useMemo, useState } from 'react';
import type { Competitor, CompetitorPayload } from '@/api/client';
import {
  type CrudComputedColumnConfig,
  type CrudFieldConfig,
  CrudModal,
} from '@/components/ui';
import { useCompetitorCrudResource } from '@/lib/cmoResources';
import { useDebouncedSearch } from '@/lib/useDebouncedValue';

type CompetitorSortKey = 'name' | 'places_count';
type SortDirection = 'asc' | 'desc';

export const MasterCompetitorTab: React.FC = () => {
  const [search, setSearch] = useState('');
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search);
  const [sort, setSort] = useState<{
    key: CompetitorSortKey;
    direction: SortDirection;
  } | null>(null);

  const sortParam = sort
    ? `${sort.direction === 'desc' ? '-' : ''}${sort.key},id`
    : 'name,id';

  const {
    competitors,
    pageQuery,
    loading,
    error,
    clearError,
    createCompetitor,
    updateCompetitor,
    removeCompetitor,
  } = useCompetitorCrudResource(true, true, debouncedSearch, sortParam);

  const fields = useMemo<CrudFieldConfig<Competitor>[]>(
    () => [
      {
        key: 'name',
        label: 'Nama Kompetitor',
        placeholder: 'Contoh: Nescafe',
        sortable: true,
      },
    ],
    []
  );

  const computedColumns = useMemo<CrudComputedColumnConfig<Competitor>[]>(
    () => [
      {
        key: 'places_count',
        label: 'Lokasi Tersimpan',
        sortable: true,
        render: (row) => (row.places_count ?? 0).toLocaleString('id-ID'),
      },
    ],
    []
  );

  const parsePayload = (
    values: Record<string, string>
  ): CompetitorPayload | null => {
    const name = (values.name ?? '').trim();
    if (!name) {
      return null;
    }
    return { name };
  };

  const handleSort = (key: string) => {
    if (key !== 'name' && key !== 'places_count') {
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
    <section role="tabpanel" aria-label="Master Kompetitor">
      <CrudModal
        isOpen
        pageMode
        title="Master Kompetitor"
        subtitle="Kelola daftar merek kompetitor untuk pencarian dan penyimpanan lokasi Google Places."
        testId="master-competitor-crud"
        layout="split"
        labelPlacement="left"
        pageSize={10}
        fields={fields}
        computedColumns={computedColumns}
        emptyMessage="Belum ada data kompetitor."
        items={competitors}
        displayItems={competitors}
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
            ? 'Gagal memuat kompetitor berikutnya.'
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
            await createCompetitor(payload);
          }
        }}
        onUpdate={async (id, values) => {
          const payload = parsePayload(values);
          if (payload) {
            await updateCompetitor(id, payload);
          }
        }}
        onDelete={async (id) => {
          await removeCompetitor(id);
        }}
      />
    </section>
  );
};
