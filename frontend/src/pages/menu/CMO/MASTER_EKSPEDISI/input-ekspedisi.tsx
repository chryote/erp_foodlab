import { useEffect, useMemo, useState } from 'react';
import type { Expedition, ExpeditionPayload } from '@/api/client';
import { CardHeader, type CrudFieldConfig, CrudModal } from '@/components/ui';
import { useDebouncedSearch } from '@/lib/useDebouncedValue';
import { useExpeditionCrudResource } from '@/lib/cmoResources';
import { useMenuCompany } from '@/lib/useMenuCompany';
import { ExpeditionDeliveryFeeModal } from '@/modules/CMO/ExpeditionDeliveryFeeModal';
import './input-ekspedisi.css';

type ExpeditionSortKey = 'name';

export default function CmoInputEkspedisiPage() {
  const { company, loading: companyLoading, error: companyError } =
    useMenuCompany();
  const [search, setSearch] = useState('');
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search);
  const [managingFeesExpedition, setManagingFeesExpedition] =
    useState<Expedition | null>(null);
  const [sort, setSort] = useState<{
    key: ExpeditionSortKey;
    direction: 'asc' | 'desc';
  } | null>(null);
  const sortParam = sort
    ? `${sort.direction === 'desc' ? '-' : ''}${sort.key},id`
    : 'name,id';

  const {
    expeditions,
    pageQuery,
    loading,
    error,
    clearError,
    createExpedition,
    updateExpedition,
    removeExpedition,
  } = useExpeditionCrudResource(
    true,
    true,
    company?.id ?? null,
    debouncedSearch,
    sortParam
  );

  useEffect(() => {
    setSearch('');
    setSort(null);
    setManagingFeesExpedition(null);
    clearError();
  }, [clearError, company?.id]);

  const fields = useMemo<CrudFieldConfig<Expedition>[]>(
    () => [
      {
        key: 'name',
        label: 'Nama Ekspedisi',
        placeholder: 'Contoh: JNE Express',
        sortable: true,
      },
    ],
    []
  );

  const parsePayload = (
    values: Record<string, string>
  ): ExpeditionPayload | null => {
    const name = values.name?.trim();
    if (!name) {
      return null;
    }

    return {
      ...(company ? { company_owner_id: company.id } : {}),
      name,
    };
  };

  const handleSort = (key: string) => {
    if (key !== 'name') return;
    setSort((current) =>
      current?.key === key
        ? {
            key,
            direction: current.direction === 'asc' ? 'desc' : 'asc',
          }
        : { key, direction: 'asc' }
    );
  };

  if (companyLoading) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Memuat data perusahaan...
      </p>
    );
  }
  if (companyError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {companyError}
      </p>
    );
  }

  return (
    <div className="cmo-ekspedisi-page">
      <nav aria-label="Breadcrumb" className="mb-3">
        <CardHeader eyebrow="CMO / Master Ekspedisi" />
      </nav>
      <CrudModal
        isOpen
        pageMode
        title="Input Ekspedisi"
        testId="input-ekspedisi-crud-modal"
        resetKey={String(company?.id ?? 0)}
        layout="split"
        labelPlacement="left"
        modalSize="expanded"
        pageSize={10}
        fields={fields}
        rowActions={[
          {
            key: 'manage-fees',
            label: 'Tarif Ongkir',
            variant: 'secondary',
            testId: (row) => `manage-fees-row-${row.id}`,
            onClick: (row) => setManagingFeesExpedition(row),
          },
        ]}
        emptyMessage="Belum ada data ekspedisi."
        items={expeditions}
        displayItems={expeditions}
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
            ? 'Gagal memuat ekspedisi berikutnya.'
            : null
        }
        onRetryLoadMore={() => {
          void (pageQuery.isFetchNextPageError
            ? pageQuery.fetchNextPage()
            : pageQuery.refetch());
        }}
        loading={loading}
        error={error}
        onClose={() => undefined}
        onCreate={async (values) => {
          const payload = parsePayload(values);
          if (payload) await createExpedition(payload);
        }}
        onUpdate={async (id, values) => {
          const payload = parsePayload(values);
          if (payload) await updateExpedition(id, payload);
        }}
        onDelete={async (id) => {
          await removeExpedition(id);
        }}
      />
      <ExpeditionDeliveryFeeModal
        expedition={managingFeesExpedition}
        onClose={() => setManagingFeesExpedition(null)}
      />
    </div>
  );
}
