import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import type {
  CapitalCompany,
  CapitalCompanyTransfer,
  CapitalTransferMethod,
  Company,
  CompanyBankAccount,
} from '@/api/client';
import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  Modal,
  SelectInput,
  SummaryBanner,
  TextareaInput,
  TextInput,
  type DataTableColumn,
} from '@/components/ui';
import {
  DEFAULT_CFO_ENUMS,
  useCapitalCompanyTransferCrudResource,
  useCfoEnumsResource,
  useCompanyBankAccountCrudResource,
} from '@/lib/cfoResources';
import { formatCapitalInput } from '@/lib/utils';
import { formatCapitalIdr } from './CapitalCompanyCrudModal';

export interface CapitalCompanyTransferModalProps {
  isOpen: boolean;
  stakeholder: CapitalCompany | null;
  company: Company | null;
  readOnly?: boolean;
  onClose: () => void;
}

type PendingTransferAction =
  | {
      type: 'create';
      paymentMethod: CapitalTransferMethod;
      companyBankAccountId: number | null;
      amount: number;
      notes: string | null;
    }
  | {
      type: 'update';
      id: number;
      paymentMethod: CapitalTransferMethod;
      companyBankAccountId: number | null;
      amount: number;
      notes: string | null;
    }
  | {
      type: 'delete';
      id: number;
      label: string;
    };

export const CapitalCompanyTransferModal: React.FC<
  CapitalCompanyTransferModalProps
> = ({ isOpen, stakeholder, company, readOnly = false, onClose }) => {
  const effectiveCompany = useMemo<Company | null>(() => {
    if (company) return company;
    if (stakeholder?.company) return stakeholder.company;
    if (stakeholder?.company_id) {
      return { id: stakeholder.company_id, name: `Perusahaan #${stakeholder.company_id}` };
    }
    return null;
  }, [company, stakeholder]);

  const {
    transfers,
    loading,
    error,
    clearError,
    createTransfer,
    updateTransfer,
    removeTransfer,
  } = useCapitalCompanyTransferCrudResource(isOpen, stakeholder);

  const { bankAccounts, loading: bankAccountsLoading } =
    useCompanyBankAccountCrudResource(isOpen, effectiveCompany);
  const enumsResource = useCfoEnumsResource(isOpen);

  const methodOptions = useMemo(
    () =>
      (
        enumsResource.enums.capital_transfer_method ??
        DEFAULT_CFO_ENUMS.capital_transfer_method ??
        []
      ).map((opt) => ({
        value: opt.value,
        label: opt.nama,
      })),
    [enumsResource.enums.capital_transfer_method]
  );

  const bankAccountOptions = useMemo(
    () =>
      bankAccounts.map((acc) => ({
        value: String(acc.id),
        label: `${acc.bank_provider} - ${acc.account_number}`,
      })),
    [bankAccounts]
  );

  const bankAccountById = useMemo(() => {
    const map = new Map<number, CompanyBankAccount>();
    for (const acc of bankAccounts) {
      map.set(acc.id, acc);
    }
    return map;
  }, [bankAccounts]);

  const [paymentMethod, setPaymentMethod] =
    useState<CapitalTransferMethod>('Transfer');
  const [bankAccountId, setBankAccountId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [editingTransfer, setEditingTransfer] =
    useState<CapitalCompanyTransfer | null>(null);
  const [pendingAction, setPendingAction] =
    useState<PendingTransferAction | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const resetForm = () => {
    setEditingTransfer(null);
    setPaymentMethod('Transfer');
    setBankAccountId('');
    setAmountInput('');
    setNotesInput('');
  };

  useEffect(() => {
    if (isOpen) {
      resetForm();
      clearError();
    } else {
      setPendingAction(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, stakeholder?.id]);

  const totalTransferred = useMemo(
    () => transfers.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [transfers]
  );
  const stakeholderCapital = Number(stakeholder?.capital ?? 0);

  const submitForm = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (readOnly || !stakeholder) return;

    const normalizedAmount = amountInput.replace(/\./g, '').replace(',', '.');
    const parsedAmount = normalizedAmount ? Number(normalizedAmount) : Number.NaN;
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return;
    }

    const parsedBankId =
      paymentMethod === 'Transfer' ? Number(bankAccountId) : null;
    if (
      paymentMethod === 'Transfer' &&
      (!parsedBankId || !Number.isSafeInteger(parsedBankId) || parsedBankId <= 0)
    ) {
      return;
    }

    const notes = notesInput.trim() || null;

    if (editingTransfer) {
      setPendingAction({
        type: 'update',
        id: editingTransfer.id,
        paymentMethod,
        companyBankAccountId: parsedBankId,
        amount: parsedAmount,
        notes,
      });
    } else {
      setPendingAction({
        type: 'create',
        paymentMethod,
        companyBankAccountId: parsedBankId,
        amount: parsedAmount,
        notes,
      });
    }
  };

  const confirmPendingAction = async () => {
    if (!pendingAction || actionLoading) return;
    setActionLoading(true);
    try {
      let ok = false;
      if (pendingAction.type === 'delete') {
        ok = await removeTransfer(pendingAction.id);
      } else if (pendingAction.type === 'update') {
        ok = Boolean(
          await updateTransfer(pendingAction.id, {
            paymentMethod: pendingAction.paymentMethod,
            companyBankAccountId: pendingAction.companyBankAccountId,
            amount: pendingAction.amount,
            notes: pendingAction.notes,
          })
        );
      } else {
        ok = Boolean(
          await createTransfer({
            paymentMethod: pendingAction.paymentMethod,
            companyBankAccountId: pendingAction.companyBankAccountId,
            amount: pendingAction.amount,
            notes: pendingAction.notes,
          })
        );
      }

      if (ok && pendingAction.type !== 'delete') {
        resetForm();
      }
      setPendingAction(null);
    } finally {
      setActionLoading(false);
    }
  };

  const formatAccountLabel = (row: CapitalCompanyTransfer): string => {
    if (row.payment_method === 'Tunai') {
      return '-';
    }
    const acc =
      row.company_bank_account ??
      (row.company_bank_account_id
        ? bankAccountById.get(row.company_bank_account_id)
        : undefined);
    if (acc) {
      return `${acc.bank_provider} - ${acc.account_number}`;
    }
    return row.company_bank_account_id
      ? `Rekening #${row.company_bank_account_id}`
      : '-';
  };

  const columns = useMemo<DataTableColumn<CapitalCompanyTransfer>[]>(
    () => [
      {
        key: 'payment_method',
        header: 'Metode',
        render: (row) => (
          <Badge variant={row.payment_method === 'Transfer' ? 'ok' : 'neutral'}>
            {row.payment_method === 'Transfer' ? 'Transfer Bank' : 'Tunai'}
          </Badge>
        ),
      },
      {
        key: 'company_bank_account_id',
        header: 'Rekening Tujuan',
        render: (row) => formatAccountLabel(row),
      },
      {
        key: 'amount',
        header: 'Nominal',
        render: (row) => formatCapitalIdr(Number(row.amount)),
      },
      {
        key: 'notes',
        header: 'Catatan',
        render: (row) => row.notes || '-',
      },
      ...(!readOnly
        ? [
            {
              key: 'actions',
              header: 'Aksi',
              sticky: true,
              render: (row: CapitalCompanyTransfer) => (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    className="h-9 w-9 p-0"
                    aria-label={`Ubah catatan transfer ${row.id}`}
                    title="Ubah catatan"
                    onClick={() => {
                      setEditingTransfer(row);
                      setPaymentMethod(row.payment_method);
                      setBankAccountId(
                        row.company_bank_account_id
                          ? String(row.company_bank_account_id)
                          : ''
                      );
                      setAmountInput(
                        Number(row.amount).toLocaleString('id-ID', {
                          maximumFractionDigits: 2,
                        })
                      );
                      setNotesInput(row.notes ?? '');
                    }}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="secondary"
                    className="h-9 w-9 p-0"
                    aria-label={`Hapus catatan transfer ${row.id}`}
                    title="Hapus catatan"
                    onClick={() =>
                      setPendingAction({
                        type: 'delete',
                        id: row.id,
                        label: `${row.payment_method} ${formatCapitalIdr(Number(row.amount))}`,
                      })
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ),
            },
          ]
        : []),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bankAccountById, readOnly]
  );

  return (
    <>
      <Modal
        isOpen={isOpen && stakeholder !== null}
        title="Pembagian Transfer Kapital"
        subtitle={
          stakeholder
            ? `Catatan akuntansi pembagian setoran modal untuk ${stakeholder.stakeholder_name}${effectiveCompany ? ` (${effectiveCompany.name})` : ''}`
            : undefined
        }
        testId="capital-transfer-notes-modal"
        maxWidthClass="max-w-5xl"
        onClose={onClose}
      >
        <div className="flex flex-col gap-4">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-primary/30 bg-primary/5 px-3.5 py-2.5 text-sm text-primary"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SummaryBanner
              label={`Kapital ${stakeholder?.stakeholder_name ?? 'Pemegang Saham'}`}
              value={formatCapitalIdr(stakeholderCapital)}
              testId="capital-transfer-stakeholder-total"
            />
            <SummaryBanner
              label="Total Tercatat (Transfer & Tunai)"
              value={formatCapitalIdr(totalTransferred)}
              testId="capital-transfer-recorded-total"
            />
          </div>

          <div
            className={
              readOnly
                ? 'grid grid-cols-1 gap-4'
                : 'grid grid-cols-1 gap-6 lg:grid-cols-[340px_minmax(0,1fr)]'
            }
          >
            {!readOnly && (
              <form
                data-testid="capital-transfer-form"
                className="flex flex-col gap-3 rounded-xl border border-border bg-muted/25 p-4"
                onSubmit={submitForm}
              >
                <h3 className="text-sm font-semibold text-foreground">
                  {editingTransfer
                    ? 'Edit Catatan Pembagian'
                    : 'Tambah Catatan Pembagian'}
                </h3>

                <SelectInput
                  id="capital-transfer-method"
                  label="Metode Pembayaran"
                  options={methodOptions}
                  value={paymentMethod}
                  onChange={(event) => {
                    const next = event.target.value as CapitalTransferMethod;
                    setPaymentMethod(next);
                    if (next === 'Tunai') {
                      setBankAccountId('');
                    }
                  }}
                  required
                />

                {paymentMethod === 'Transfer' && (
                  <div className="flex flex-col gap-1">
                    <SelectInput
                      id="capital-transfer-bank-account"
                      label="Rekening Perusahaan"
                      placeholder={
                        bankAccountsLoading
                          ? 'Memuat rekening...'
                          : 'Pilih rekening perusahaan...'
                      }
                      options={bankAccountOptions}
                      value={bankAccountId}
                      onChange={(event) => setBankAccountId(event.target.value)}
                      disabled={bankAccountsLoading || bankAccountOptions.length === 0}
                      required
                    />
                    {!bankAccountsLoading && bankAccountOptions.length === 0 && (
                      <p className="text-xs text-muted-foreground">
                        Belum ada rekening untuk perusahaan ini. Tambahkan di menu
                        CFO &gt; Master Rekening Perusahaan.
                      </p>
                    )}
                  </div>
                )}

                <TextInput
                  id="capital-transfer-amount"
                  label="Nominal (Rp)"
                  placeholder="Contoh: 10.000.000"
                  value={amountInput}
                  onChange={(event) =>
                    setAmountInput(formatCapitalInput(event.target.value))
                  }
                  required
                />

                <TextareaInput
                  id="capital-transfer-notes"
                  label="Catatan Akuntansi"
                  placeholder="Opsional, misal: Setoran tahap 1"
                  maxLength={500}
                  value={notesInput}
                  onChange={(event) => setNotesInput(event.target.value)}
                />

                <div className="flex flex-wrap gap-2 pt-1">
                  <Button type="submit" disabled={loading}>
                    {editingTransfer ? 'Perbarui' : 'Tambah'}
                  </Button>
                  {editingTransfer && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={resetForm}
                      disabled={loading}
                    >
                      Batal
                    </Button>
                  )}
                </div>
              </form>
            )}

            <div className="min-w-0">
              {loading && transfers.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Memuat catatan pembagian kapital...
                </p>
              ) : (
                <DataTable
                  columns={columns}
                  data={transfers}
                  rowKey={(row) => row.id}
                  stickyHeader
                  showSearch={false}
                  scrollTestId="capital-transfer-table-scroll"
                  emptyMessage="Belum ada catatan pembagian transfer/tunai untuk pemegang saham ini."
                  emptyTestId="capital-transfer-empty"
                />
              )}
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={pendingAction !== null}
        title={
          pendingAction?.type === 'delete'
            ? 'Konfirmasi Hapus Catatan'
            : pendingAction?.type === 'update'
              ? 'Konfirmasi Perbarui Catatan'
              : 'Konfirmasi Tambah Catatan'
        }
        message={
          pendingAction?.type === 'delete'
            ? `Hapus catatan ${pendingAction.label}?`
            : pendingAction?.type === 'update'
              ? 'Perbarui catatan pembagian kapital ini?'
              : 'Tambahkan catatan pembagian kapital baru?'
        }
        confirmLabel={
          actionLoading
            ? pendingAction?.type === 'delete'
              ? 'Menghapus...'
              : 'Menyimpan...'
            : pendingAction?.type === 'delete'
              ? 'Hapus'
              : 'Konfirmasi'
        }
        confirmVariant={
          pendingAction?.type === 'delete' ? 'secondary' : 'primary'
        }
        loading={actionLoading}
        onCancel={() => {
          if (!actionLoading) {
            setPendingAction(null);
          }
        }}
        onConfirm={confirmPendingAction}
      />
    </>
  );
};
