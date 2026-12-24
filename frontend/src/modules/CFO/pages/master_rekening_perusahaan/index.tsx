import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { CompanyBankAccount } from '@/api/client';
import {
  Button,
  CardHeader,
  ConfirmDialog,
  DataTable,
  DataTableSearch,
  Modal,
  SelectInput,
  TextInput,
  type DataTableColumn,
} from '@/components/ui';
import {
  DEFAULT_CFO_ENUMS,
  useCfoEnumsResource,
  useCompanyBankAccountMutationResource,
  useCompanyCrudResource,
  useInfiniteCompanyBankAccountsQuery,
} from '@/lib/cfoResources';
import { getActiveCompanyId } from '@/lib/activeCompanyStorage';
import { useDebouncedSearch } from '@/lib/useDebouncedValue';

type SortDirection = 'asc' | 'desc';
type BankAccountSortKey = 'bank_provider' | 'account_number';

interface BankAccountFormValues {
  companyId: string;
  bankProvider: string;
  accountNumber: string;
}

interface BankAccountInput {
  companyId: number;
  bankProvider: string;
  accountNumber: string;
}

type PendingAction =
  | { kind: 'save'; id?: number; values: BankAccountInput }
  | { kind: 'delete'; id: number; label: string };

function getEmptyForm(
  companyId: number | null,
  defaultProvider: string
): BankAccountFormValues {
  return {
    companyId: companyId ? String(companyId) : '',
    bankProvider: defaultProvider,
    accountNumber: '',
  };
}

export default function CfoMasterRekeningPerusahaanPage() {
  const { companyId: routeCompanyId } = useParams();
  const parsedCompanyId = Number(routeCompanyId);
  const selectedCompanyId =
    Number.isSafeInteger(parsedCompanyId) && parsedCompanyId > 0
      ? parsedCompanyId
      : getActiveCompanyId();
  const companyResource = useCompanyCrudResource(true);
  const enumsResource = useCfoEnumsResource(true);
  const bankProviderOptions = useMemo(
    () =>
      (
        enumsResource.enums.bank_provider ??
        DEFAULT_CFO_ENUMS.bank_provider ??
        []
      ).map((opt) => ({
        value: opt.value,
        label: opt.nama,
      })),
    [enumsResource.enums.bank_provider]
  );
  const defaultProvider = bankProviderOptions[0]?.value ?? 'BCA';

  const selectedCompany =
    companyResource.companies.find(
      (company) => company.id === selectedCompanyId
    ) ?? null;
  const bankAccountMutations =
    useCompanyBankAccountMutationResource(selectedCompany);

  const [search, setSearch] = useState('');
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search);
  const [accountSort, setAccountSort] = useState<{
    key: BankAccountSortKey;
    direction: SortDirection;
  } | null>(null);
  const [formValues, setFormValues] = useState<BankAccountFormValues>(() =>
    getEmptyForm(selectedCompanyId, defaultProvider)
  );
  const [editingAccount, setEditingAccount] =
    useState<CompanyBankAccount | null>(null);
  const [mobileFormOpen, setMobileFormOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(
    null
  );
  const [isActionLoading, setIsActionLoading] = useState(false);

  const sortParam = accountSort
    ? `${accountSort.direction === 'desc' ? '-' : ''}${accountSort.key},-id`
    : '-id';
  const accountListQuery = useInfiniteCompanyBankAccountsQuery(
    selectedCompany?.id ?? null,
    debouncedSearch,
    sortParam,
    Boolean(selectedCompany)
  );
  const accounts = useMemo(
    () =>
      (accountListQuery.data?.pages.flatMap((page) => page.data) ?? []).filter(
        (account) =>
          selectedCompany !== null &&
          Number(account.company_id) === selectedCompany.id
      ),
    [accountListQuery.data, selectedCompany]
  );

  useEffect(() => {
    setFormValues(getEmptyForm(selectedCompanyId, defaultProvider));
    setEditingAccount(null);
    setSearch('');
    setAccountSort(null);
    bankAccountMutations.clearError();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCompanyId]);

  const resetForm = () => {
    setEditingAccount(null);
    setFormValues(getEmptyForm(selectedCompanyId, defaultProvider));
  };

  const submitForm = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const companyId = selectedCompanyId;
    const bankProvider = formValues.bankProvider.trim();
    const accountNumber = formValues.accountNumber.trim();

    if (
      companyId === null ||
      !Number.isSafeInteger(companyId) ||
      companyId <= 0 ||
      !bankProvider ||
      !accountNumber
    ) {
      return;
    }

    setPendingAction({
      kind: 'save',
      ...(editingAccount ? { id: editingAccount.id } : {}),
      values: { companyId, bankProvider, accountNumber },
    });
  };

  const confirmPendingAction = async () => {
    if (!pendingAction || isActionLoading) return;
    const action = pendingAction;
    setIsActionLoading(true);

    try {
      let success = false;
      if (action.kind === 'delete') {
        success = await bankAccountMutations.removeBankAccount(action.id);
      } else {
        const saved = action.id
          ? await bankAccountMutations.updateBankAccount(
              action.id,
              action.values
            )
          : await bankAccountMutations.createBankAccount(action.values);
        success = saved !== null;
      }

      if (success) {
        resetForm();
        setMobileFormOpen(false);
      }
      setPendingAction(null);
    } finally {
      setIsActionLoading(false);
    }
  };

  const beginEditing = (account: CompanyBankAccount) => {
    setEditingAccount(account);
    setFormValues({
      companyId: String(selectedCompanyId),
      bankProvider: account.bank_provider,
      accountNumber: account.account_number,
    });
    if (window.matchMedia?.('(max-width: 1023px)').matches) {
      setMobileFormOpen(true);
    }
  };

  const columns = useMemo<DataTableColumn<CompanyBankAccount>[]>(
    () => [
      {
        key: 'bank_provider',
        header: 'Provider Bank',
        sortable: true,
        render: (account) => account.bank_provider,
      },
      {
        key: 'account_number',
        header: 'Nomor Rekening',
        sortable: true,
        render: (account) => account.account_number,
      },
      {
        key: 'actions',
        header: 'Aksi',
        sticky: true,
        render: (account) => (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              className="h-9 w-9 p-0"
              aria-label={`Ubah rekening ${account.bank_provider} ${account.account_number}`}
              title={`Ubah rekening ${account.bank_provider} ${account.account_number}`}
              onClick={() => beginEditing(account)}
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="secondary"
              className="h-9 w-9 p-0"
              aria-label={`Hapus rekening ${account.bank_provider} ${account.account_number}`}
              title={`Hapus rekening ${account.bank_provider} ${account.account_number}`}
              onClick={() =>
                setPendingAction({
                  kind: 'delete',
                  id: account.id,
                  label: `${account.bank_provider} - ${account.account_number}`,
                })
              }
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedCompanyId]
  );

  const renderForm = (formId: string) => (
    <form id={formId} className="flex flex-col gap-4" onSubmit={submitForm}>
      <SelectInput
        id={`${formId}-bank-provider`}
        label="Provider Bank"
        placeholder="Pilih provider bank..."
        options={bankProviderOptions}
        value={formValues.bankProvider}
        onChange={(event) =>
          setFormValues((current) => ({
            ...current,
            bankProvider: event.target.value,
          }))
        }
        required
      />
      <TextInput
        id={`${formId}-account-number`}
        label="Nomor Rekening"
        placeholder="Contoh: 1234567890"
        maxLength={50}
        value={formValues.accountNumber}
        onChange={(event) =>
          setFormValues((current) => ({
            ...current,
            accountNumber: event.target.value,
          }))
        }
        required
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={bankAccountMutations.mutationLoading}>
          {editingAccount ? 'Perbarui' : 'Tambah'}
        </Button>
        {editingAccount && (
          <Button
            type="button"
            variant="secondary"
            onClick={resetForm}
            disabled={bankAccountMutations.mutationLoading}
          >
            Batal Ubah
          </Button>
        )}
      </div>
    </form>
  );

  const listErrorMessage =
    accountListQuery.error instanceof Error
      ? accountListQuery.error.message
      : accountListQuery.error
        ? 'Gagal memuat data rekening perusahaan.'
        : null;
  const errorMessage =
    bankAccountMutations.error ?? companyResource.error ?? listErrorMessage;

  return (
    <div className="flex flex-col gap-5">
      <CardHeader
        eyebrow="CFO / Master Rekening Perusahaan"
        title="Master Rekening Perusahaan"
      />

      {errorMessage && (
        <div
          role="alert"
          className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm text-primary"
        >
          {errorMessage}
        </div>
      )}

      {companyResource.loading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Memuat data perusahaan...
        </p>
      ) : !selectedCompany ? (
        <div className="flex min-h-64 items-center justify-center rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Perusahaan tidak ditemukan.
        </div>
      ) : (
        <>
          <div className="lg:hidden">
            <Button
              onClick={() => setMobileFormOpen(true)}
              data-testid="master-rekening-open-form"
            >
              <Plus className="mr-2 h-4 w-4" />
              Tambah Rekening
            </Button>
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <section
              className="hidden min-w-0 lg:block lg:border-r lg:border-border lg:pr-6"
              aria-label="Form rekening perusahaan"
              data-testid="master-rekening-form-panel"
            >
              <h2 className="mb-4 text-base font-semibold">
                {editingAccount
                  ? 'Perbarui Rekening Perusahaan'
                  : 'Tambah Rekening Perusahaan'}
              </h2>
              {renderForm('master-rekening-desktop-form')}
            </section>

            <section className="min-w-0" aria-label="Daftar rekening perusahaan">
              <DataTableSearch
                searchValue={search}
                onSearchChange={setSearch}
                searchLabel="Cari rekening perusahaan"
                searchPlaceholder="Cari provider bank atau nomor rekening..."
                searchTestId="master-rekening-search"
                onSearchSubmit={submitSearch}
              />
              <div className="mt-4">
                {accountListQuery.isLoading && accounts.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    Memuat data rekening perusahaan...
                  </p>
                ) : accountListQuery.isError && accounts.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 py-8 text-sm text-muted-foreground">
                    <p>Data rekening perusahaan belum dapat dimuat.</p>
                    <Button
                      variant="secondary"
                      onClick={() => void accountListQuery.refetch()}
                    >
                      Coba lagi
                    </Button>
                  </div>
                ) : (
                  <DataTable
                    columns={columns}
                    data={accounts}
                    rowKey={(account) => account.id}
                    stickyHeader
                    showSearch={false}
                    searchValue={search}
                    onSearchChange={setSearch}
                    scrollTestId="master-rekening-table-scroll"
                    hasMore={
                      Boolean(accountListQuery.hasNextPage) &&
                      !accountListQuery.isFetchNextPageError
                    }
                    onLoadMore={() => {
                      if (
                        accountListQuery.hasNextPage &&
                        !accountListQuery.isFetchingNextPage
                      ) {
                        void accountListQuery.fetchNextPage();
                      }
                    }}
                    isLoadingMore={accountListQuery.isFetchingNextPage}
                    loadMoreError={
                      accountListQuery.isFetchNextPageError
                        ? listErrorMessage ?? 'Gagal memuat data berikutnya.'
                        : null
                    }
                    onRetryLoadMore={() => {
                      void (accountListQuery.isFetchNextPageError
                        ? accountListQuery.fetchNextPage()
                        : accountListQuery.refetch());
                    }}
                    sortKey={accountSort?.key ?? null}
                    sortDirection={accountSort?.direction}
                    onSort={(key) => {
                      if (
                        key !== 'bank_provider' &&
                        key !== 'account_number'
                      ) {
                        return;
                      }
                      setAccountSort((current) =>
                        current?.key === key
                          ? {
                              key,
                              direction:
                                current.direction === 'asc' ? 'desc' : 'asc',
                            }
                          : { key, direction: 'asc' }
                      );
                    }}
                    emptyMessage="Belum ada data rekening perusahaan."
                    emptyTestId="master-rekening-empty"
                  />
                )}
              </div>
            </section>
          </div>
        </>
      )}

      <Modal
        isOpen={mobileFormOpen}
        title={
          editingAccount
            ? 'Perbarui Rekening Perusahaan'
            : 'Tambah Rekening Perusahaan'
        }
        subtitle="Isi data rekening bank perusahaan."
        testId="master-rekening-form-modal"
        maxWidthClass="max-w-xl"
        onClose={() => setMobileFormOpen(false)}
      >
        {renderForm('master-rekening-mobile-form')}
      </Modal>

      <ConfirmDialog
        isOpen={pendingAction !== null}
        title={
          pendingAction?.kind === 'delete'
            ? 'Konfirmasi Hapus Rekening'
            : 'Konfirmasi Simpan Rekening'
        }
        message={
          pendingAction?.kind === 'delete'
            ? `Hapus rekening "${pendingAction.label}"?`
            : editingAccount
              ? 'Perbarui data rekening perusahaan ini?'
              : 'Tambahkan rekening perusahaan ini?'
        }
        confirmLabel={
          pendingAction?.kind === 'delete'
            ? 'Hapus'
            : editingAccount
              ? 'Perbarui'
              : 'Tambah'
        }
        confirmVariant={
          pendingAction?.kind === 'delete' ? 'secondary' : 'primary'
        }
        loading={isActionLoading}
        onConfirm={confirmPendingAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}
