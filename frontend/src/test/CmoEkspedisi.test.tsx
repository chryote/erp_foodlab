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
  DEFAULT_CMO_MODULE,
} from '@/modules/CMO/CmoModuleCard';
import { CascadingHorizontalMenu } from '@/components/ui/HorizontalMenuCard';
import { CMO_PAGE_MENU_ITEMS } from '@/pages/menu/CMO/cmoMenuItems';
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
  let feesStore: apiClient.ExpeditionDeliveryFee[];

  beforeEach(() => {
    vi.resetAllMocks();
    expeditionsStore = Array.from({ length: 12 }, (_, index) => ({
      id: index + 1,
      company_owner_id: 21,
      name: `Ekspedisi ${String(index + 1).padStart(2, '0')}`,
      delivery_fee: 0,
    }));
    feesStore = [
      {
        id: 701,
        expedition_id: 1,
        provinsi_id: 33,
        kabupaten_kota_id: 3322,
        min_weight: 0,
        max_weight: 10,
        delivery_fee: 30000,
        estimasi: '1-3',
        provinsi: { id: 33, code: '33', name: 'Jawa Tengah' },
        kabupaten_kota: {
          id: 3322,
          provinsi_id: 33,
          code: '33.22',
          name: 'Kabupaten Semarang',
        },
      },
    ];

    vi.mocked(apiClient.fetchProvinsi).mockResolvedValue({
      data: [{ id: 33, code: '33', name: 'Jawa Tengah' }],
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchKabupatenKotas).mockResolvedValue({
      data: [
        {
          id: 3322,
          provinsi_id: 33,
          code: '33.22',
          name: 'Kabupaten Semarang',
        },
      ],
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchKecamatans).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.mocked(apiClient.fetchKelurahans).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.mocked(apiClient.fetchExpeditionDeliveryFees).mockImplementation(
      async (params) => {
        const filtered = feesStore.filter(
          (f) =>
            (params?.expedition_id === undefined ||
              f.expedition_id === params.expedition_id) &&
            (params?.provinsi_id === undefined ||
              f.provinsi_id === params.provinsi_id)
        );
        return {
          data: filtered,
          meta: {
            count: filtered.length,
            total: filtered.length,
            page: 1,
            per_page: 10,
            last_page: 1,
          },
        };
      }
    );
    vi.mocked(apiClient.createExpeditionDeliveryFee).mockImplementation(
      async (payload) => {
        const created: apiClient.ExpeditionDeliveryFee = {
          id: 799,
          ...payload,
          provinsi: { id: payload.provinsi_id, code: '33', name: 'Jawa Tengah' },
          kabupaten_kota: payload.kabupaten_kota_id
            ? {
                id: payload.kabupaten_kota_id,
                provinsi_id: payload.provinsi_id,
                code: '33.22',
                name: 'Kabupaten Semarang',
              }
            : null,
        };
        feesStore = [created, ...feesStore];
        return { data: created };
      }
    );
    vi.mocked(apiClient.deleteExpeditionDeliveryFee).mockImplementation(
      async (id) => {
        feesStore = feesStore.filter((f) => f.id !== id);
        return { message: 'Expedition delivery fee deleted successfully.' };
      }
    );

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

  it('renders Kelola ekspedisi as a direct CMO menu item', () => {
    const onSelect = vi.fn();
    const onSelectChild = vi.fn();

    render(
      <CascadingHorizontalMenu
        items={CMO_PAGE_MENU_ITEMS}
        accent="cmo"
        ariaLabel="CMO Submenu"
        testId="cmo-horizontal-menu"
        onSelect={onSelect}
        onSelectChild={onSelectChild}
      />
    );

    const expeditionCard = screen.getByTestId(
      'horizontal-menu-card-INPUT_EKSPEDISI'
    );
    expect(expeditionCard).toHaveTextContent('Kelola ekspedisi');
    expect(
      screen.queryByTestId('horizontal-menu-card-MASTER_EKSPEDISI')
    ).not.toBeInTheDocument();

    fireEvent.click(expeditionCard);
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'INPUT_EKSPEDISI',
        title: 'Kelola ekspedisi',
      })
    );
    expect(onSelectChild).not.toHaveBeenCalled();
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

    // Create with confirmation (expeditions.delivery_fee deprecated & omitted from form)
    fireEvent.change(screen.getByLabelText('Nama Ekspedisi'), {
      target: { value: 'AnterAja Express' },
    });
    expect(
      screen.queryByLabelText('Biaya Pengiriman (Rp)')
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tambah' }));
    expect(apiClient.createExpedition).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() => {
      expect(apiClient.createExpedition).toHaveBeenCalledWith({
        company_owner_id: 21,
        name: 'AnterAja Express',
      });
    });
    expect(await screen.findByText('AnterAja Express')).toBeInTheDocument();

    // Update with confirmation
    fireEvent.click(screen.getByTestId('edit-row-99'));
    fireEvent.change(screen.getByLabelText('Nama Ekspedisi'), {
      target: { value: 'AnterAja Reguler' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Perbarui' }));
    expect(apiClient.updateExpedition).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() => {
      expect(apiClient.updateExpedition).toHaveBeenCalledWith(99, {
        company_owner_id: 21,
        name: 'AnterAja Reguler',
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

    // Open Tarif Ongkir modal for Ekspedisi 01 and add a province/weight delivery fee
    fireEvent.click(screen.getByTestId('manage-fees-row-1'));
    expect(
      await screen.findByTestId('expedition-delivery-fee-modal')
    ).toBeInTheDocument();
    expect(await screen.findByText('Kabupaten Semarang')).toBeInTheDocument();

    fireEvent.change(screen.getByTestId('edf-provinsi_id-select'), {
      target: { value: '33' },
    });
    fireEvent.change(screen.getByTestId('edf-min_weight-input'), {
      target: { value: '10' },
    });
    fireEvent.change(screen.getByTestId('edf-max_weight-input'), {
      target: { value: '50' },
    });
    fireEvent.change(screen.getByTestId('edf-delivery_fee-input'), {
      target: { value: '33000' },
    });
    fireEvent.change(screen.getByTestId('edf-estimasi-input'), {
      target: { value: '1-3' },
    });
    fireEvent.click(screen.getByTestId('edf-submit-btn'));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() => {
      expect(apiClient.createExpeditionDeliveryFee).toHaveBeenCalledWith({
        expedition_id: 1,
        provinsi_id: 33,
        kabupaten_kota_id: null,
        min_weight: 10,
        max_weight: 50,
        delivery_fee: 33000,
        estimasi: '1-3',
      });
    });

    // Close Tarif Ongkir modal before running server-side search & sort assertions
    const feeModal = screen.getByTestId('expedition-delivery-fee-modal');
    fireEvent.click(within(feeModal).getByRole('button', { name: 'Tutup' }));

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
      screen.getByRole('button', { name: 'Urutkan Nama Ekspedisi' })
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Urutkan Nama Ekspedisi' })
    );
    await waitFor(() => {
      expect(apiClient.fetchExpeditions).toHaveBeenCalledWith(
        expect.objectContaining({
          company_owner_id: 21,
          sort: '-name,id',
        })
      );
    });
  });

  it('opens Input Ekspedisi modal from the direct CMO menu item in DashboardFlowSimulator', async () => {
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
      screen.getByTestId('horizontal-menu-card-INPUT_EKSPEDISI')
    );

    const modal = await screen.findByTestId('input-ekspedisi-crud-modal');
    expect(modal).toBeInTheDocument();
    expect(
      await within(modal).findByText('Ekspedisi 01')
    ).toBeInTheDocument();
  });
});
