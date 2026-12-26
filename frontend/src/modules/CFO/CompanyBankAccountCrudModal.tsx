import React, { useEffect, useMemo } from 'react';
import type { Company, CompanyBankAccount } from '@/api/client';
import { type CrudFieldConfig, CrudModal } from '@/components/ui';
import { useCompanyBankAccountCrudResource } from '@/lib/cfoResources';

export interface CompanyBankAccountCrudModalProps {
  isOpen: boolean;
  company: Company | null;
  companies?: Company[];
  onClose: () => void;
}

export const CompanyBankAccountCrudModal: React.FC<
  CompanyBankAccountCrudModalProps
> = ({ isOpen, company, companies, onClose }) => {
  const {
    enums,
    refetchEnums,
    allBankAccounts,
    loading,
    error,
    createBankAccount,
    updateBankAccount,
    removeBankAccount,
  } = useCompanyBankAccountCrudResource(isOpen, company);

  useEffect(() => {
    if (isOpen) {
      void refetchEnums();
    }
  }, [isOpen, refetchEnums]);

  const availableCompanies = useMemo<Company[]>(() => {
    if (companies && companies.length > 0) {
      return companies;
    }
    return company ? [company] : [];
  }, [companies, company]);

  const companyOptions = useMemo(
    () =>
      availableCompanies.map((c) => ({
        value: String(c.id),
        label: c.name,
      })),
    [availableCompanies]
  );

  const bankProviderOptions = useMemo(
    () =>
      (enums.bank_provider ?? []).map((opt) => ({
        value: opt.value,
        label: opt.nama,
      })),
    [enums.bank_provider]
  );

  const defaultCompanyId = company ? String(company.id) : '';
  const defaultBankProvider = bankProviderOptions[0]?.value ?? '';

  const fields = useMemo<CrudFieldConfig<CompanyBankAccount>[]>(
    () => [
      {
        key: 'company_id',
        label: 'Pilih Perusahaan',
        type: 'select',
        placeholder: 'Pilih perusahaan...',
        defaultValue: defaultCompanyId,
        options: companyOptions,
        renderValue: (row) =>
          availableCompanies.find((c) => c.id === Number(row.company_id))
            ?.name ??
          row.company?.name ??
          String(row.company_id ?? ''),
      },
      {
        key: 'bank_provider',
        label: 'Provider Bank',
        type: 'select',
        placeholder: 'Pilih provider bank...',
        defaultValue: defaultBankProvider,
        options: bankProviderOptions,
      },
      {
        key: 'account_number',
        label: 'Nomor Rekening',
        placeholder: 'Contoh: 1234567890',
      },
    ],
    [
      availableCompanies,
      bankProviderOptions,
      companyOptions,
      defaultBankProvider,
      defaultCompanyId,
    ]
  );

  const buildInput = (values: Record<string, string>) => {
    const companyId = parseInt(values.company_id ?? '', 10);
    const bankProvider = (values.bank_provider ?? '').trim();
    const accountNumber = (values.account_number ?? '').trim();
    if (!Number.isFinite(companyId) || !bankProvider || !accountNumber) {
      return null;
    }
    return { companyId, bankProvider, accountNumber };
  };

  return (
    <CrudModal
      resetKey={`company-bank-account-${company?.id ?? 0}`}
      isOpen={isOpen}
      title="Master Rekening Perusahaan"
      subtitle="Kelola data rekening bank perusahaan pada modul CFO"
      testId="company-bank-account-crud-modal"
      layout="split"
      labelPlacement="left"
      modalSize="expanded"
      fields={fields}
      emptyMessage="Belum ada data rekening perusahaan."
      pageSize={10}
      items={allBankAccounts}
      loading={loading}
      error={error}
      onClose={onClose}
      onCreate={async (values) => {
        const input = buildInput(values);
        if (input) {
          await createBankAccount(input);
        }
      }}
      onUpdate={async (id, values) => {
        const input = buildInput(values);
        if (input) {
          await updateBankAccount(id, input);
        }
      }}
      onDelete={async (id) => {
        await removeBankAccount(id);
      }}
    />
  );
};
