import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '@/api/client';
import CfoMasterRekeningPerusahaanPage from '@/modules/CFO/pages/master_rekening_perusahaan';
import CfoViewModalPage from '@/modules/CFO/pages/daftar_kapital_perusahaan';
import { CompanyBankAccountCrudModal } from '@/modules/CFO/CompanyBankAccountCrudModal';
import { CompanyStakeholderModal } from '@/modules/CFO/CompanyCrudModal';

vi.mock('@/api/client');

describe('CFO Master Rekening Perusahaan & Capital Transfer Notes', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(apiClient.fetchCfoEnums).mockResolvedValue({
      data: {
        company_type: [{ value: 'Utama', nama: 'Utama' }],
        bank_provider: [
          { value: 'BCA', nama: 'BCA' },
          { value: 'Mandiri', nama: 'Mandiri' },
          { value: 'BNI', nama: 'BNI' },
        ],
        capital_transfer_method: [
          { value: 'Transfer', nama: 'Transfer Bank' },
          { value: 'Tunai', nama: 'Tunai' },
        ],
      },
    });
    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: [{ id: 21, name: 'PT. Slaras Nusa Foodlab', series: 1 }],
      meta: { count: 1 },
    });
  });

  it('creates, updates, and deletes company bank accounts on the Dashboard page', async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.fetchCompanyBankAccounts).mockResolvedValue({
      data: [
        {
          id: 51,
          company_id: 21,
          bank_provider: 'BCA',
          account_number: '1380017389045',
        },
      ],
      meta: { count: 1, total: 1, page: 1, per_page: 10, last_page: 1 },
    });
    vi.mocked(apiClient.createCompanyBankAccount).mockResolvedValue({
      data: {
        id: 52,
        company_id: 21,
        bank_provider: 'Mandiri',
        account_number: '9988776655',
      },
    });
    vi.mocked(apiClient.updateCompanyBankAccount).mockResolvedValue({
      data: {
        id: 51,
        company_id: 21,
        bank_provider: 'BNI',
        account_number: '555666777',
      },
    });
    vi.mocked(apiClient.deleteCompanyBankAccount).mockResolvedValue({
      message: 'Deleted',
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/cfo/21/master_rekening_perusahaan']}>
          <Routes>
            <Route
              path="/cfo/:companyId/master_rekening_perusahaan"
              element={<CfoMasterRekeningPerusahaanPage />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText('1380017389045')).toBeInTheDocument();
    expect(screen.getByText('Master Rekening Perusahaan')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Provider Bank'), 'Mandiri');
    await user.type(screen.getByLabelText('Nomor Rekening'), '9988776655');
    await user.click(screen.getByRole('button', { name: 'Tambah' }));

    expect(
      await screen.findByText('Tambahkan rekening perusahaan ini?')
    ).toBeInTheDocument();
    await user.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() =>
      expect(apiClient.createCompanyBankAccount).toHaveBeenCalledWith({
        company_id: 21,
        bank_provider: 'Mandiri',
        account_number: '9988776655',
      })
    );

    await user.click(
      screen.getByRole('button', { name: 'Ubah rekening BCA 1380017389045' })
    );
    await user.selectOptions(screen.getByLabelText('Provider Bank'), 'BNI');
    const accInput = screen.getByLabelText('Nomor Rekening');
    await user.clear(accInput);
    await user.type(accInput, '555666777');
    await user.click(screen.getByRole('button', { name: 'Perbarui' }));
    await user.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() =>
      expect(apiClient.updateCompanyBankAccount).toHaveBeenCalledWith(51, {
        company_id: 21,
        bank_provider: 'BNI',
        account_number: '555666777',
      })
    );

    await user.click(
      screen.getByRole('button', { name: 'Hapus rekening BCA 1380017389045' })
    );
    await user.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() =>
      expect(apiClient.deleteCompanyBankAccount).toHaveBeenCalledWith(51)
    );
  });

  it('supports CompanyBankAccountCrudModal in DashboardFlowSimulator', async () => {
    vi.mocked(apiClient.fetchCompanyBankAccounts).mockResolvedValue({
      data: [
        {
          id: 51,
          company_id: 21,
          bank_provider: 'BCA',
          account_number: '1380017389045',
        },
      ],
      meta: { count: 1 },
    });
    vi.mocked(apiClient.createCompanyBankAccount).mockResolvedValue({
      data: {
        id: 52,
        company_id: 21,
        bank_provider: 'Mandiri',
        account_number: '11223344',
      },
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <CompanyBankAccountCrudModal
          isOpen={true}
          company={{ id: 21, name: 'PT. Slaras Nusa Foodlab', series: 1 }}
          companies={[{ id: 21, name: 'PT. Slaras Nusa Foodlab', series: 1 }]}
          onClose={vi.fn()}
        />
      </QueryClientProvider>
    );

    const modal = await screen.findByTestId('company-bank-account-crud-modal');
    expect(
      await within(modal).findByText('1380017389045')
    ).toBeInTheDocument();

    fireEvent.change(within(modal).getByLabelText('Provider Bank'), {
      target: { value: 'Mandiri' },
    });
    fireEvent.change(within(modal).getByLabelText('Nomor Rekening'), {
      target: { value: '11223344' },
    });
    fireEvent.click(within(modal).getByRole('button', { name: 'Tambah' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() =>
      expect(apiClient.createCompanyBankAccount).toHaveBeenCalledWith({
        company_id: 21,
        bank_provider: 'Mandiri',
        account_number: '11223344',
      })
    );
  });

  it('opens Pembagian Kapital accounting notes modal from Input Pemegang Saham and records Transfer & Tunai entries', async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.fetchCapitalCompanies).mockResolvedValue({
      data: [
        {
          id: 31,
          company_id: 21,
          stakeholder_name: 'Cahya Nugroho',
          capital: 19300000,
        },
      ],
      meta: { count: 1, total: 1, total_capital: 19300000, page: 1, per_page: 10, last_page: 1 },
    });
    vi.mocked(apiClient.fetchCompanyBankAccounts).mockResolvedValue({
      data: [
        {
          id: 51,
          company_id: 21,
          bank_provider: 'BCA',
          account_number: '1380017389045',
        },
      ],
      meta: { count: 1 },
    });
    const transferRows: apiClient.CapitalCompanyTransfer[] = [];
    vi.mocked(apiClient.fetchCapitalCompanyTransfers).mockImplementation(
      async () => ({
        data: [...transferRows],
        meta: {
          count: transferRows.length,
          total_transferred: transferRows.reduce((s, r) => s + r.amount, 0),
        },
      })
    );
    vi.mocked(apiClient.createCapitalCompanyTransfer).mockImplementation(
      async (payload) => {
        const created: apiClient.CapitalCompanyTransfer = {
          id: 90 + transferRows.length + 1,
          capital_company_id: payload.capital_company_id,
          company_bank_account_id: payload.company_bank_account_id ?? null,
          payment_method: payload.payment_method,
          amount: payload.amount,
          notes: payload.notes ?? null,
          ...(payload.company_bank_account_id === 51
            ? {
                company_bank_account: {
                  id: 51,
                  company_id: 21,
                  bank_provider: 'BCA',
                  account_number: '1380017389045',
                },
              }
            : {}),
        };
        transferRows.push(created);
        return { data: created };
      }
    );

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/cfo/21/daftar_kapital_perusahaan']}>
          <Routes>
            <Route
              path="/cfo/:companyId/daftar_kapital_perusahaan"
              element={<CfoViewModalPage />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText('Cahya Nugroho')).toBeInTheDocument();
    await user.click(screen.getByTestId('transfer-notes-row-31'));

    const transferModal = await screen.findByTestId('capital-transfer-notes-modal');
    expect(within(transferModal).getByText('Pembagian Transfer Kapital')).toBeInTheDocument();
    expect(
      within(transferModal).getByTestId('capital-transfer-stakeholder-total-value')
    ).toHaveTextContent('Rp 19.300.000');

    await user.selectOptions(
      within(transferModal).getByLabelText('Metode Pembayaran'),
      'Transfer'
    );
    await user.selectOptions(
      within(transferModal).getByLabelText('Rekening Perusahaan'),
      '51'
    );
    await user.type(
      within(transferModal).getByLabelText('Nominal (Rp)'),
      '10000000'
    );
    await user.type(
      within(transferModal).getByLabelText('Catatan Akuntansi'),
      'Transfer tahap 1'
    );
    await user.click(within(transferModal).getByRole('button', { name: 'Tambah' }));
    await user.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() =>
      expect(apiClient.createCapitalCompanyTransfer).toHaveBeenCalledWith({
        capital_company_id: 31,
        payment_method: 'Transfer',
        company_bank_account_id: 51,
        amount: 10000000,
        notes: 'Transfer tahap 1',
      })
    );
    const tableScroll = within(transferModal).getByTestId(
      'capital-transfer-table-scroll'
    );
    expect(
      await within(tableScroll).findByText('BCA - 1380017389045')
    ).toBeInTheDocument();

    // Now add Tunai entry
    await user.selectOptions(
      within(transferModal).getByLabelText('Metode Pembayaran'),
      'Tunai'
    );
    expect(
      within(transferModal).queryByLabelText('Rekening Perusahaan')
    ).not.toBeInTheDocument();
    await user.type(
      within(transferModal).getByLabelText('Nominal (Rp)'),
      '9300000'
    );
    await user.type(
      within(transferModal).getByLabelText('Catatan Akuntansi'),
      'Setoran tunai'
    );
    await user.click(within(transferModal).getByRole('button', { name: 'Tambah' }));
    await user.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() =>
      expect(apiClient.createCapitalCompanyTransfer).toHaveBeenCalledWith({
        capital_company_id: 31,
        payment_method: 'Tunai',
        company_bank_account_id: null,
        amount: 9300000,
        notes: 'Setoran tunai',
      })
    );
    expect(
      within(transferModal).getByTestId('capital-transfer-recorded-total-value')
    ).toHaveTextContent('Rp 19.300.000');
  });

  it('opens Pembagian Kapital modal from CompanyStakeholderModal in DashboardFlowSimulator', async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.fetchCapitalCompanies).mockResolvedValue({
      data: [
        {
          id: 31,
          company_id: 21,
          stakeholder_name: 'Rian',
          capital: 10000000,
        },
      ],
      meta: { count: 1, total_capital: 10000000 },
    });
    vi.mocked(apiClient.fetchCompanyBankAccounts).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.mocked(apiClient.fetchCapitalCompanyTransfers).mockResolvedValue({
      data: [],
      meta: { count: 0, total_transferred: 0 },
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <CompanyStakeholderModal
          isOpen={true}
          company={{ id: 21, name: 'PT. Slaras Nusa Foodlab', series: 1 }}
          onClose={vi.fn()}
        />
      </QueryClientProvider>
    );

    expect(await screen.findByText('Rian')).toBeInTheDocument();
    await user.click(screen.getByTestId('transfer-notes-row-31'));
    expect(
      await screen.findByTestId('capital-transfer-notes-modal')
    ).toBeInTheDocument();
  });
});
