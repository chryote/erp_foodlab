import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '@/api/client';
import { clearAuthToken } from '@/lib/authStorage';
import { clearActiveCompanyId } from '@/lib/activeCompanyStorage';
import { DEFAULT_CDO_MODULE } from '@/modules/CDO/CdoModuleCard';
import { DEFAULT_CFO_MODULE } from '@/modules/CFO/CfoModuleCard';
import { DEFAULT_CHO_MODULE } from '@/modules/CHO/ChoModuleCard';
import { DEFAULT_CMO_MODULE } from '@/modules/CMO/CmoModuleCard';
import { DEFAULT_CPO_MODULE } from '@/modules/CPO/CpoModuleCard';
import DashboardFlowSimulator from '@/pages/DashboardFlowSimulator';

vi.mock('@/api/client');

function renderFlowSimulator() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/dashboard-flow-simulator']}>
        <DashboardFlowSimulator />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('DashboardFlowSimulator CFO Modal Perusahaan', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    clearActiveCompanyId();
    window.localStorage.setItem('erp_foodlab.auth_token', 'test-token');

    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 1,
        name: 'ERP Administrator',
        email: 'admin@foodlab.test',
        roles: ['superadmin'],
        permissions: ['menu.cfo.master_rekening_perusahaan', 'menu.cfo.daftar_kapital_perusahaan'],
        is_superadmin: true,
      },
    });
    vi.mocked(apiClient.fetchErpModules).mockResolvedValue({
      data: [
        DEFAULT_CFO_MODULE,
        DEFAULT_CHO_MODULE,
        DEFAULT_CPO_MODULE,
        DEFAULT_CDO_MODULE,
        DEFAULT_CMO_MODULE,
      ],
      meta: { count: 5 },
    });
    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: [
        { id: 1, name: 'PT. Slaras Nusa Foodlab', series: 1 },
        { id: 2, name: 'PT. Nusa Packing', series: 1 },
      ],
      meta: { count: 2 },
    });
    vi.mocked(apiClient.fetchCapitalCompanies).mockImplementation(async (params) => {
      if (params?.company_id === 2) {
        return {
          data: [
            {
              id: 102,
              company_id: 2,
              stakeholder_name: 'Pemegang Saham B',
              capital: 125000000,
            },
          ],
          meta: { count: 1, total_capital: 125000000 },
        };
      }

      return {
        data: [
          {
            id: 101,
            company_id: 1,
            stakeholder_name: 'Pemegang Saham A',
            capital: 250000000,
          },
        ],
        meta: { count: 1, total_capital: 250000000 },
      };
    });
  });

  afterEach(() => {
    clearAuthToken();
    clearActiveCompanyId();
    window.localStorage.clear();
  });

  it('places Modal Perusahaan beside Master Rekening Perusahaan and displays total capital, profit rectangles, and footer total capital', async () => {
    renderFlowSimulator();

    fireEvent.click(await screen.findByTestId('company-tab-1'));
    fireEvent.click(await screen.findByTestId('module-card-CFO'));

    const cfoMenu = await screen.findByTestId('cfo-horizontal-menu');
    const menuCards = within(cfoMenu).getAllByRole('button');
    const titles = menuCards.map((btn) => btn.textContent?.trim());

    const masterRekeningIndex = titles.indexOf('Master Rekening Perusahaan');
    const modalPerusahaanIndex = titles.indexOf('Modal Perusahaan');
    expect(masterRekeningIndex).toBeGreaterThan(-1);
    expect(modalPerusahaanIndex).toBe(masterRekeningIndex + 1);

    fireEvent.click(
      within(cfoMenu).getByTestId('horizontal-menu-card-MODAL_PERUSAHAAN')
    );

    const modal = await screen.findByTestId('modal-perusahaan-modal');
    await waitFor(() => {
      expect(
        within(modal).getByTestId('modal-perusahaan-total-capital-banner-value')
      ).toHaveTextContent('Rp 250.000.000');
      expect(
        within(modal).getByTestId('modal-perusahaan-footer-total-capital')
      ).toHaveTextContent('Rp 250.000.000');
    });

    expect(
      within(modal).getByTestId('modal-perusahaan-laba-tertahan')
    ).toHaveTextContent('Laba Tertahan');
    expect(
      within(modal).getByTestId('modal-perusahaan-laba-operasional')
    ).toHaveTextContent('Laba (Operasional)');

    await waitFor(() =>
      expect(apiClient.fetchCapitalCompanies).toHaveBeenCalledWith(
        expect.objectContaining({ company_id: 1, page: 1, per_page: 1 })
      )
    );

    fireEvent.click(within(modal).getByRole('button', { name: 'Tutup' }));
    await waitFor(() =>
      expect(screen.queryByTestId('modal-perusahaan-modal')).not.toBeInTheDocument()
    );

    fireEvent.click(screen.getByTestId('company-tab-2'));
    fireEvent.click(await screen.findByTestId('module-card-CFO'));
    fireEvent.click(
      await screen.findByTestId('horizontal-menu-card-MODAL_PERUSAHAAN')
    );

    const secondModal = await screen.findByTestId('modal-perusahaan-modal');
    await waitFor(() => {
      expect(
        within(secondModal).getByTestId(
          'modal-perusahaan-total-capital-banner-value'
        )
      ).toHaveTextContent('Rp 125.000.000');
      expect(
        within(secondModal).getByTestId('modal-perusahaan-footer-total-capital')
      ).toHaveTextContent('Rp 125.000.000');
    });
  });
});
