import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Eye, Pencil, Trash2 } from 'lucide-react';
import type { Expedition, ExpeditionPayload } from '@/api/client';
import {
  Button,
  CardHeader,
  ConfirmDialog,
  DataTable,
  DataTableSearch,
  type DataTableColumn,
  Modal,
  TextInput,
} from '@/components/ui';
import { useDebouncedSearch } from '@/lib/useDebouncedValue';
import { useExpeditionCrudResource } from '@/lib/cmoResources';
import { useMenuCompany } from '@/lib/useMenuCompany';
import { ExpeditionDeliveryFeeModal } from '@/modules/cmo/ExpeditionDeliveryFeeModal';
import './masterEkspedisi.css';

type ExpeditionSortKey = 'name';
type ExpeditionSortDirection = 'asc' | 'desc';

type PendingExpeditionAction =
  | { type: 'create'; name: string }
  | { type: 'update'; id: number; name: string }
  | { type: 'delete'; expedition: Expedition };

function getExpeditionConfirmation(action: PendingExpeditionAction | null) {
  if (!action) {
    return { title: '', message: '', confirmLabel: 'Konfirmasi' };
  }
  if (action.type === 'create') {
    return {
      title: 'Konfirmasi tambah ekspedisi',
      message: `Tambahkan ekspedisi "${action.name}"?`,
      confirmLabel: 'Ya, tambah',
    };
  }
  if (action.type === 'update') {
    return {
      title: 'Konfirmasi perbarui ekspedisi',
      message: `Simpan perubahan nama ekspedisi menjadi "${action.name}"?`,
      confirmLabel: 'Ya, perbarui',
    };
  }
  return {
    title: 'Konfirmasi hapus ekspedisi',
    message: `Hapus ekspedisi "${action.expedition.name}"?`,
    confirmLabel: 'Ya, hapus',
  };
}

function useMediumUp() {
  const [matches, setMatches] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return true;
    }
    return window.matchMedia('(min-width: 768px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mediaQuery = window.matchMedia('(min-width: 768px)');
    const update = () => setMatches(mediaQuery.matches);
    update();
    mediaQuery.addEventListener('change', update);
    return () => mediaQuery.removeEventListener('change', update);
  }, []);

  return matches;
}

export default function CpoEkspedisiPage() {
  const { company, loading: companyLoading, error: companyError } =
    useMenuCompany();
  const isMediumUp = useMediumUp();
  const [search, setSearch] = useState('');
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search);
  const [name, setName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [editingExpedition, setEditingExpedition] =
    useState<Expedition | null>(null);
  const [selectedExpedition, setSelectedExpedition] =
    useState<Expedition | null>(null);
  const [mobileFeeDialogOpen, setMobileFeeDialogOpen] = useState(false);
  const [pendingAction, setPendingAction] =
    useState<PendingExpeditionAction | null>(null);
  const [sort, setSort] = useState<{
    key: ExpeditionSortKey;
    direction: ExpeditionSortDirection;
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
    setName('');
    setFormError(null);
    setEditingExpedition(null);
    setSelectedExpedition(null);
    setMobileFeeDialogOpen(false);
    setPendingAction(null);
    setSort(null);
    clearError();
  }, [clearError, company?.id]);

  const confirmation = useMemo(
    () => getExpeditionConfirmation(pendingAction),
    [pendingAction]
  );

  const handleExpeditionSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('Nama ekspedisi wajib diisi.');
      return;
    }
    setFormError(null);
    setPendingAction(
      editingExpedition
        ? { type: 'update', id: editingExpedition.id, name: trimmedName }
        : { type: 'create', name: trimmedName }
    );
  };

  const handleConfirmExpeditionAction = async () => {
    if (!pendingAction || !company) return;
    const action = pendingAction;
    setPendingAction(null);

    if (action.type === 'create') {
      const payload: ExpeditionPayload = {
        company_owner_id: company.id,
        name: action.name,
      };
      const created = await createExpedition(payload);
      if (created) {
        setSelectedExpedition(created);
        setName('');
      }
      return;
    }

    if (action.type === 'update') {
      const payload: ExpeditionPayload = {
        company_owner_id: company.id,
        name: action.name,
      };
      const updated = await updateExpedition(action.id, payload);
      if (updated) {
        setEditingExpedition(null);
        setSelectedExpedition(updated);
        setName('');
      }
      return;
    }

    const wasSelected = selectedExpedition?.id === action.expedition.id;
    const nextExpedition = wasSelected
      ? expeditions.find((item) => item.id !== action.expedition.id) ?? null
      : null;
    const removed = await removeExpedition(action.expedition.id);
    if (removed) {
      setEditingExpedition(null);
      setName('');
      if (wasSelected) {
        setSelectedExpedition(nextExpedition);
        setMobileFeeDialogOpen(false);
      }
    }
  };

  const handleStartEdit = (expedition: Expedition) => {
    setSelectedExpedition(expedition);
    setEditingExpedition(expedition);
    setName(expedition.name);
    setFormError(null);
    clearError();
  };

  const handleCancelEdit = () => {
    setEditingExpedition(null);
    setName('');
    setFormError(null);
  };

  const handleViewFees = (expedition: Expedition) => {
    setSelectedExpedition(expedition);
    if (!isMediumUp) setMobileFeeDialogOpen(true);
  };

  const columns: DataTableColumn<Expedition>[] = [
    {
      key: 'name',
      header: 'Nama ekspedisi',
      sortable: true,
      render: (expedition) => (
        <button
          type="button"
          className="max-w-full truncate text-left font-medium text-foreground hover:text-primary"
          data-testid={`expedition-row-${expedition.id}`}
          onClick={() => handleViewFees(expedition)}
        >
          {expedition.name}
        </button>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      sticky: true,
      render: (expedition) => (
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="secondary"
            className="h-9 w-9 p-0"
            aria-label={`Lihat tarif ${expedition.name}`}
            title="Lihat tarif"
            data-testid={`view-fees-row-${expedition.id}`}
            onClick={() => handleViewFees(expedition)}
          >
            <Eye className="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="h-9 w-9 p-0"
            aria-label={`Edit ${expedition.id}`}
            data-testid={`edit-row-${expedition.id}`}
            onClick={() => handleStartEdit(expedition)}
          >
            <Pencil className="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="h-9 w-9 p-0"
            aria-label={`Hapus ${expedition.id}`}
            data-testid={`delete-row-${expedition.id}`}
            onClick={() => setPendingAction({ type: 'delete', expedition })}
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      ),
    },
  ];

  if (companyLoading) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Memuat data perusahaan...
      </p>
    );
  }
  if (companyError || !company) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {companyError ?? 'Perusahaan pemilik tidak ditemukan.'}
      </p>
    );
  }

  return (
    <main className="cpo-ekspedisi-page mx-auto flex w-full max-w-340 flex-col gap-4">
      <div className="grid min-h-0 grid-cols-1 gap-3 md:h-[calc(100dvh-12rem)] md:grid-cols-[minmax(0,3fr)_minmax(0,7fr)] md:items-stretch">
        <section
          className="min-w-0 border-b border-border md:flex md:h-full md:min-h-0 md:flex-col md:overflow-hidden md:border-b-0 md:px-1"
          data-testid="expedition-crud-section"
        >
          <CardHeader
            eyebrow="CPO / Pengiriman"
            title="Kelola ekspedisi"
          />
          <div>
            {error && (
              <p className="mb-4 text-sm text-red-600" role="alert">
                {error}
              </p>
            )}
            <form
              onSubmit={handleExpeditionSubmit}
              className="grid gap-1 md:grid-cols-[minmax(0,1fr)_auto] md:items-end"
            >
              <TextInput
                id="expedition-name"
                data-testid="expedition-name-input"
                label="Nama ekspedisi"
                placeholder="Contoh: JNE Express"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setFormError(null);
                }}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  variant="primary"
                  disabled={loading}
                  data-testid="expedition-submit"
                  className="gap-2"
                >
                  {editingExpedition && (
                    <Pencil className="size-4" aria-hidden="true" />
                  )}
                  {editingExpedition ? '' : 'Tambah'}
                </Button>
                {editingExpedition && (
                  <Button type="button" onClick={handleCancelEdit}>
                    Batal
                  </Button>
                )}
              </div>
            </form>
            {formError && (
              <p role="alert" className="text-xs text-destructive">
                {formError}
              </p>
            )}
          </div>

          <div className="flex min-h-0 min-w-0 mt-1 flex-1 flex-col">
            <DataTableSearch
              searchValue={search}
              searchLabel="Cari ekspedisi"
              searchPlaceholder="Cari ekspedisi..."
              searchTestId="input-ekspedisi-crud-modal-search"
              onSearchChange={setSearch}
              onSearchSubmit={submitSearch}
            />
            {loading && expeditions.length === 0 ? (
              <p
                role="status"
                className="py-8 text-center text-sm text-muted-foreground"
              >
                Memuat ekspedisi...
              </p>
            ) : (
              <DataTable
                columns={columns}
                data={expeditions}
                rowKey={(row) => row.id}
                stickyHeader
                showSearch={false}
                scrollTestId="expedition-list-scroll"
                scrollContainerClassName="max-h-[calc(100dvh-24rem)] md:max-h-none"
                hasMore={
                  Boolean(pageQuery.hasNextPage) &&
                  !pageQuery.isFetchNextPageError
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
                  if (pageQuery.isFetchNextPageError) {
                    void pageQuery.fetchNextPage();
                  } else {
                    void pageQuery.refetch();
                  }
                }}
                sortKey={sort?.key ?? null}
                sortDirection={sort?.direction}
                onSort={(key) => {
                  if (key !== 'name') return;
                  setSort((current) =>
                    current?.key === key
                      ? {
                          key,
                          direction:
                            current.direction === 'asc' ? 'desc' : 'asc',
                        }
                      : { key, direction: 'asc' }
                  );
                }}
                emptyMessage="Belum ada data ekspedisi."
                emptyTestId="expedition-empty"
              />
            )}
          </div>
        </section>

        {isMediumUp && (
          <section
            className="hidden min-w-0 md:flex md:h-full md:min-h-0 md:flex-col md:overflow-hidden"
            data-testid="expedition-fees-desktop"
          >
            <ExpeditionDeliveryFeeModal
              expedition={selectedExpedition}
              presentation="inline"
              onClose={() => setSelectedExpedition(null)}
            />
          </section>
        )}
      </div>

      {!isMediumUp && selectedExpedition && (
        <Modal
          isOpen={mobileFeeDialogOpen}
          title={`Tarif ongkir — ${selectedExpedition.name}`}
          hideHeaderText
          testId="mobile-expedition-fees-modal"
          maxWidthClass="max-w-7xl"
          dialogClassName="h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)]"
          bodyClassName="min-h-0 flex-1 overflow-y-auto"
          onClose={() => setMobileFeeDialogOpen(false)}
        >
          <ExpeditionDeliveryFeeModal
            expedition={selectedExpedition}
            presentation="inline"
            closeOnCancelEdit
            onClose={() => setMobileFeeDialogOpen(false)}
          />
        </Modal>
      )}

      <ConfirmDialog
        isOpen={pendingAction !== null}
        title={confirmation.title}
        message={confirmation.message}
        confirmLabel={confirmation.confirmLabel}
        cancelLabel="Batal"
        loading={loading}
        testId="expedition-confirm-dialog"
        onConfirm={handleConfirmExpeditionAction}
        onCancel={() => setPendingAction(null)}
      />
    </main>
  );
}
