import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '@/api/client';
import {
  CmoHorizontalMenu,
  DEFAULT_CMO_MODULE,
} from '@/modules/CMO/CmoModuleCard';
import { DEFAULT_CFO_MODULE } from '@/modules/CFO/CfoModuleCard';
import { DEFAULT_CHO_MODULE } from '@/modules/CHO/ChoModuleCard';
import { DEFAULT_CPO_MODULE } from '@/modules/CPO/CpoModuleCard';
import { DEFAULT_CDO_MODULE } from '@/modules/CDO/CdoModuleCard';
import DashboardFlowSimulator from '@/pages/DashboardFlowSimulator';
import CmoInputEkspedisiPage from '@/pages/menu/CMO/MASTER_EKSPEDISI/input-ekspedisi';

vi.mock('@/api/client');

const company: apiClient.Company = {
  id: 21,
  name: 'PT. Slaras Nusa Foodlab',
  series: 1,
};

function renderExpedisiPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/dashboard/company/21/menu/CMO/MASTER_EKSPEDISI/input-ekspedisi']}>
        <Routes>
          <Route
            path="/dashboard/company/:companyId/menu/CMO/MASTER_EKSPEDISI/input-ekspedisi"
            element={<CmoInputEkspedisiPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('CMO Master Ekspedisi & Expedition CRUD', () => {
  let expeditionsStore: apiClient.Expedition[];

  beforeEach(() => {
    vi.resetAllMocks();
    expeditionsStore = Array.from({ length: 12 }, (_, index) => ({
      id: index + 1,
      company_owner_id: 21,
      name: `Ekspedisi ${String(index + 1).padStart(2, '0')}`,
      delivery_fee: (index + 1) * 5000,
    }));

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
      data: [company],
      meta: { count: 1 },
    });
    vi.mocked(apiClient.syncActiveCompany).mockResolvedValue({
      data: company,
    });

    vi.mocked(apiClient.fetchExpeditions).mockImplementation(async (params) => {
      let matching = expeditionsStore.filter(
        (exp) =>
          params?.company_owner_id === undefined ||
          exp.company_owner_id === params.company_owner_id
      );

      if (params?.search) {
        const term = params.search.toLowerCase();
        matching = matching.filter((exp) =>
          exp.name.toLowerCase().includes(term)
        );
      }

      if (params?.sort === '-name,id') {
        matching = [...matching].sort((a, b) => b.name.localeCompare(a.name));
      } else if (params?.sort === 'delivery_fee,id') {
        matching = [...matching].sort(
          (a, b) => a.delivery_fee - b.delivery_fee
        );
      } else if (params?.sort === '-delivery_fee,id') {
        matching = [...matching].sort(
          (a, b) => b.delivery_fee - a.delivery_fee
        );
      } else {
        matching = [...matching].sort((a, b) => a.name.localeCompare(b.name));
      }

      if (params?.page !== undefined) {
        const page = params.page;
        const perPage = params.per_page ?? 10;
        return {
          data: matching.slice((page - 1) * perPage, page * perPage),
          meta: {
            count: Math.min(perPage, matching.length),
            total: matching.length,
            page,
            per_page: perPage,
            last_page: Math.max(1, Math.ceil(matching.length / perPage)),
          },
        };
      }

      return {
        data: matching,
        meta: { count: matching.length },
      };
    });

    vi.mocked(apiClient.createExpedition).mockImplementation(async (payload) => {
      const created: apiClient.Expedition = {
        id: 99,
        company_owner_id: payload.company_owner_id ?? 21,
        name: payload.name,
        delivery_fee: payload.delivery_fee ?? 0,
      };
      expeditionsStore = [created, ...expeditionsStore];
      return { data: created };
    });

    vi.mocked(apiClient.updateExpedition).mockImplementation(
      async (id, payload) => {
        const updated: apiClient.Expedition = {
          id,
          company_owner_id: payload.company_owner_id ?? 21,
          name: payload.name,
          delivery_fee: payload.delivery_fee ?? 0,
        };
        expeditionsStore = expeditionsStore.map((exp) =>
          exp.id === id ? updated : exp
        );
        return { data: updated };
      }
    );

    vi.mocked(apiClient.deleteExpedition).mockImplementation(async (id) => {
      expeditionsStore = expeditionsStore.filter((exp) => exp.id !== id);
      return { message: 'Expedition deleted successfully.' };
    });
  });

  it('renders Master Ekspedisi HorizontalMenuCard with child menu Input Ekspedisi', () => {
    const onSelect = vi.fn();
    const onSelectChild = vi.fn();

    render(
      <CmoHorizontalMenu onSelect={onSelect} onSelectChild={onSelectChild} />
    );

    const masterCard = screen.getByTestId(
      'horizontal-menu-card-MASTER_EKSPEDISI'
    );
    expect(masterCard).toHaveTextContent('Master Ekspedisi');
    expect(
      screen.queryByTestId('horizontal-menu-card-INPUT_EKSPEDISI')
    ).not.toBeInTheDocument();

    fireEvent.click(masterCard);
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'MASTER_EKSPEDISI',
        title: 'Master Ekspedisi',
      })
    );

    const inputCard = screen.getByTestId(
      'horizontal-menu-card-INPUT_EKSPEDISI'
    );
    expect(inputCard).toHaveTextContent('Input Ekspedisi');

    fireEvent.click(inputCard);
    expect(onSelectChild).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'INPUT_EKSPEDISI',
        title: 'Input Ekspedisi',
      })
    );
  });

  it('performs Expedition CRUD, incremental loading, search, and sort on the CMO page', async () => {
    renderExpedisiPage();

    expect(await screen.findByText('Ekspedisi 01')).toBeInTheDocument();
    expect(
      screen.getByRole('navigation', { name: 'Breadcrumb' })
    ).toHaveTextContent('CMO / Master Ekspedisi');
    expect(
      screen.queryByText(/Kelola master ekspedisi dan biaya pengiriman/)
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Ekspedisi 11')).not.toBeInTheDocument();
    expect(apiClient.fetchExpeditions).toHaveBeenCalledWith(
      expect.objectContaining({
        company_owner_id: 21,
        page: 1,
        per_page: 10,
        sort: 'name,id',
      })
    );

    // Infinite scroll loads page 2
    const scrollContainer = screen.getByTestId(
      'input-ekspedisi-crud-modal-table-scroll'
    );
    Object.defineProperties(scrollContainer, {
      scrollHeight: { configurable: true, value: 1000 },
      clientHeight: { configurable: true, value: 400 },
      scrollTop: { configurable: true, writable: true, value: 600 },
    });
    fireEvent.scroll(scrollContainer);
    expect(await screen.findByText('Ekspedisi 11')).toBeInTheDocument();

    // Create with confirmation
    fireEvent.change(screen.getByLabelText('Nama Ekspedisi'), {
      target: { value: 'AnterAja Express' },
    });
    fireEvent.change(screen.getByLabelText('Biaya Pengiriman (Rp)'), {
      target: { value: '12500,50' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tambah' }));
    expect(apiClient.createExpedition).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() => {
      expect(apiClient.createExpedition).toHaveBeenCalledWith({
        company_owner_id: 21,
        name: 'AnterAja Express',
        delivery_fee: 12500.5,
      });
    });
    expect(await screen.findByText('AnterAja Express')).toBeInTheDocument();
    expect(screen.getByText('Rp 12.500,50')).toBeInTheDocument();

    // Update with confirmation
    fireEvent.click(screen.getByTestId('edit-row-99'));
    fireEvent.change(screen.getByLabelText('Nama Ekspedisi'), {
      target: { value: 'AnterAja Reguler' },
    });
    fireEvent.change(screen.getByLabelText('Biaya Pengiriman (Rp)'), {
      target: { value: '18000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Perbarui' }));
    expect(apiClient.updateExpedition).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() => {
      expect(apiClient.updateExpedition).toHaveBeenCalledWith(99, {
        company_owner_id: 21,
        name: 'AnterAja Reguler',
        delivery_fee: 18000,
      });
    });
    expect(await screen.findByText('AnterAja Reguler')).toBeInTheDocument();

    // Delete with confirmation
    fireEvent.click(screen.getByTestId('delete-row-99'));
    expect(apiClient.deleteExpedition).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() => {
      expect(apiClient.deleteExpedition).toHaveBeenCalledWith(99);
    });
    await waitFor(() => {
      expect(screen.queryByText('AnterAja Reguler')).not.toBeInTheDocument();
    });

    // Server-side search & sort
    const searchInput = screen.getByTestId('input-ekspedisi-crud-modal-search');
    fireEvent.change(searchInput, { target: { value: 'Ekspedisi 05' } });
    fireEvent.submit(searchInput.closest('form')!);
    await waitFor(() => {
      expect(apiClient.fetchExpeditions).toHaveBeenCalledWith(
        expect.objectContaining({
          company_owner_id: 21,
          search: 'Ekspedisi 05',
          page: 1,
        })
      );
    });
    expect(await screen.findByText('Ekspedisi 05')).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Urutkan Biaya Pengiriman (Rp)' })
    );
    await waitFor(() => {
      expect(apiClient.fetchExpeditions).toHaveBeenCalledWith(
        expect.objectContaining({
          company_owner_id: 21,
          sort: 'delivery_fee,id',
        })
      );
    });
  });

  it('opens Input Ekspedisi modal from CMO -> Master Ekspedisi in DashboardFlowSimulator', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <DashboardFlowSimulator />
        </MemoryRouter>
      </QueryClientProvider>
    );

    fireEvent.click(await screen.findByTestId('company-tab-21'));
    fireEvent.click(screen.getByTestId('module-card-CMO'));

    expect(screen.getByTestId('cmo-horizontal-menu')).toBeInTheDocument();
    fireEvent.click(
      screen.getByTestId('horizontal-menu-card-MASTER_EKSPEDISI')
    );
    fireEvent.click(
      screen.getByTestId('horizontal-menu-card-INPUT_EKSPEDISI')
    );

    const modal = await screen.findByTestId('input-ekspedisi-crud-modal');
    expect(modal).toBeInTheDocument();
    expect(
      await within(modal).findByText('Ekspedisi 01')
    ).toBeInTheDocument();
  });
});
