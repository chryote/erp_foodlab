import React, { useEffect, useMemo, useState } from 'react';
import type { Company, Expedition, ExpeditionPayload } from '@/api/client';
import { type CrudFieldConfig, CrudModal } from '@/components/ui';
import { getActiveCompanyId } from '@/lib/activeCompanyStorage';
import { useExpeditionCrudResource } from '@/lib/cmoResources';
import { useDebouncedSearch } from '@/lib/useDebouncedValue';
import { formatCapitalIdr } from '@/modules/CFO/CapitalCompanyCrudModal';

type ExpeditionSortKey = 'name' | 'delivery_fee';
type SortDirection = 'asc' | 'desc';

export interface InputEkspedisiCrudModalProps {
  isOpen: boolean;
  pageMode?: boolean;
  company?: Company | null;
  companies?: Company[];
  onClose: () => void;
}

export const InputEkspedisiCrudModal: React.FC<
  InputEkspedisiCrudModalProps
> = ({ isOpen, pageMode = false, company = null, companies = [], onClose }) => {
  const activeCompany = useMemo<Company | null>(() => {
    if (company) {
      return company;
    }
    const activeId = getActiveCompanyId();
    if (activeId !== null) {
      return companies.find((c) => c.id === activeId) ?? null;
    }
    return null;
  }, [companies, company]);

  const [search, setSearch] = useState('');
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search);
  const [sort, setSort] = useState<{
    key: ExpeditionSortKey;
    direction: SortDirection;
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
    isOpen,
    pageMode,
    activeCompany?.id ?? null,
    debouncedSearch,
    sortParam
  );

  useEffect(() => {
    if (!isOpen) {
      setSearch('');
      setSort(null);
      clearError();
    }
  }, [isOpen, clearError]);

  useEffect(() => {
    setSearch('');
    setSort(null);
    clearError();
  }, [activeCompany?.id, clearError]);

  const expeditionFields = useMemo<CrudFieldConfig<Expedition>[]>(
    () => [
      {
        key: 'name',
        label: 'Nama Ekspedisi',
        placeholder: 'Contoh: JNE Express',
        sortable: true,
      },
      {
        key: 'delivery_fee',
        label: 'Biaya Pengiriman (Rp)',
        type: 'decimal',
        placeholder: 'Contoh: 15.000',
        defaultValue: '0',
        optional: true,
        sortable: true,
        renderValue: (row) => formatCapitalIdr(Number(row.delivery_fee ?? 0)),
        filterText: (row) =>
          `${row.delivery_fee ?? 0} ${formatCapitalIdr(Number(row.delivery_fee ?? 0))}`,
      },
    ],
    []
  );

  const parseExpeditionPayload = (
    values: Record<string, string>
  ): ExpeditionPayload | null => {
    const name = (values.name ?? '').trim();
    const rawFee = (values.delivery_fee ?? '').trim();
    const parsedFee = rawFee === '' ? 0 : Number(rawFee);

    if (!name || !Number.isFinite(parsedFee) || parsedFee < 0) {
      return null;
    }

    return {
      ...(activeCompany ? { company_owner_id: activeCompany.id } : {}),
      name,
      delivery_fee: Math.round(parsedFee * 100) / 100,
    };
  };

  const handleSort = (key: string) => {
    if (key !== 'name' && key !== 'delivery_fee') {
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
    <CrudModal
      isOpen={isOpen}
      pageMode={pageMode}
      title="Input Ekspedisi"
      subtitle={
        activeCompany
          ? `Kelola master ekspedisi dan biaya pengiriman untuk ${activeCompany.name}`
          : 'Kelola master ekspedisi dan biaya pengiriman'
      }
      testId="input-ekspedisi-crud-modal"
      resetKey={String(activeCompany?.id ?? 0)}
      layout="split"
      labelPlacement="left"
      modalSize="expanded"
      pageSize={10}
      fields={expeditionFields}
      emptyMessage="Belum ada data ekspedisi."
      items={expeditions}
      displayItems={pageMode ? expeditions : undefined}
      searchValue={pageMode ? search : undefined}
      onSearchChange={pageMode ? setSearch : undefined}
      onSearchSubmit={pageMode ? submitSearch : undefined}
      sortKey={pageMode ? (sort?.key ?? null) : undefined}
      sortDirection={pageMode ? sort?.direction : undefined}
      onSort={pageMode ? handleSort : undefined}
      hasMore={
        pageMode &&
        Boolean(pageQuery.hasNextPage) &&
        !pageQuery.isFetchNextPageError
      }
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
          ? 'Gagal memuat ekspedisi berikutnya.'
          : null
      }
      onRetryLoadMore={
        pageMode
          ? () => {
              void (pageQuery.isFetchNextPageError
                ? pageQuery.fetchNextPage()
                : pageQuery.refetch());
            }
          : undefined
      }
      loading={loading}
      error={error}
      onClose={onClose}
      onCreate={async (values) => {
        const payload = parseExpeditionPayload(values);
        if (payload) {
          await createExpedition(payload);
        }
      }}
      onUpdate={async (id, values) => {
        const payload = parseExpeditionPayload(values);
        if (payload) {
          await updateExpedition(id, payload);
        }
      }}
      onDelete={async (id) => {
        await removeExpedition(id);
      }}
    />
  );
};
