import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
import CpoEkspedisiPage from '@/pages/menu/CPO/MASTER_EKSPEDISI/direct';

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
      <MemoryRouter initialEntries={['/dashboard/company/21/menu/CPO/MASTER_EKSPEDISI/direct']}>
        <Routes>
          <Route
            path="/dashboard/company/:companyId/menu/CPO/MASTER_EKSPEDISI/direct"
            element={<CpoEkspedisiPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('CPO Ekspedisi & Expedition CRUD', () => {
  let expeditionsStore: apiClient.Expedition[];
  let feesStore: apiClient.ExpeditionDeliveryFee[];

  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    );
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(),
    });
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
              f.provinsi_id === params.provinsi_id) &&
            (params?.kabupaten_kota_id === undefined ||
              f.kabupaten_kota_id === params.kabupaten_kota_id)
        );
        const page = params?.page ?? 1;
        const perPage = params?.per_page ?? 10;
        return {
          data: filtered.slice((page - 1) * perPage, page * perPage),
          meta: {
            count: filtered.length,
            total: filtered.length,
            page,
            per_page: perPage,
            last_page: Math.max(1, Math.ceil(filtered.length / perPage)),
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

  it('keeps expedition management out of CMO navigation', () => {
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

    expect(
      screen.queryByTestId('horizontal-menu-card-INPUT_EKSPEDISI')
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('horizontal-menu-card-PAKET_USAHA')).toBeInTheDocument();
    expect(screen.getByTestId('horizontal-menu-card-LIHAT_PETA_PERSEBARAN')).toBeInTheDocument();
    expect(onSelect).not.toHaveBeenCalled();
    expect(onSelectChild).not.toHaveBeenCalled();
  });

  it('performs Expedition CRUD, incremental loading, search, and sort on the CPO page', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    renderExpedisiPage();

    expect(await screen.findByText('Ekspedisi 01')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Kelola ekspedisi' })).toBeInTheDocument();
    const expeditionGrid = screen.getByTestId('expedition-crud-section').parentElement;
    expect(expeditionGrid).toHaveClass(
      'md:h-[calc(100dvh-12rem)]',
      'md:items-stretch'
    );
    expect(screen.getByTestId('expedition-crud-section')).toHaveClass('md:h-full');
    expect(screen.getByTestId('expedition-fees-desktop')).toHaveClass(
      'md:h-full'
    );
    expect(screen.getByTestId('expedition-delivery-fee-panel')).toBeEmptyDOMElement();
    expect(screen.queryByText('Ekspedisi 11')).not.toBeInTheDocument();
    expect(apiClient.fetchExpeditions).toHaveBeenCalledWith(
      expect.objectContaining({
        company_owner_id: 21,
        page: 1,
        per_page: 10,
        sort: 'name,id',
      })
    );

    // Load the next expedition page by scrolling the table.
    const expeditionTable = screen.getByTestId('expedition-list-scroll');
    Object.defineProperties(expeditionTable, {
      scrollHeight: { configurable: true, value: 1000 },
      clientHeight: { configurable: true, value: 400 },
      scrollTop: { configurable: true, writable: true, value: 600 },
    });
    fireEvent.scroll(expeditionTable);
    expect(await screen.findByText('Ekspedisi 11')).toBeInTheDocument();

    // Create with confirmation (expeditions.delivery_fee deprecated & omitted from form)
    fireEvent.change(screen.getByLabelText('Nama ekspedisi'), {
      target: { value: 'AnterAja Express' },
    });
    expect(
      screen.queryByLabelText('Biaya Pengiriman (Rp)')
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('expedition-submit'));
    expect(apiClient.createExpedition).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('expedition-confirm-dialog-confirm'));
    await waitFor(() => {
      expect(apiClient.createExpedition).toHaveBeenCalledWith({
        company_owner_id: 21,
        name: 'AnterAja Express',
      });
    });
    expect(await screen.findByText('AnterAja Express')).toBeInTheDocument();

    // Update with confirmation
    fireEvent.click(screen.getByTestId('edit-row-99'));
    fireEvent.change(screen.getByLabelText('Nama ekspedisi'), {
      target: { value: 'AnterAja Reguler' },
    });
    fireEvent.click(screen.getByTestId('expedition-submit'));
    expect(apiClient.updateExpedition).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('expedition-confirm-dialog-confirm'));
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
    fireEvent.click(screen.getByTestId('expedition-confirm-dialog-confirm'));
    await waitFor(() => {
      expect(apiClient.deleteExpedition).toHaveBeenCalledWith(99);
    });
    await waitFor(() => {
      expect(screen.queryByText('AnterAja Reguler')).not.toBeInTheDocument();
    });

    // Select Ekspedisi 01 and add a province/weight delivery fee inline
    fireEvent.click(screen.getByTestId('expedition-row-1'));
    expect(await screen.findByTestId('expedition-delivery-fee-panel')).toBeInTheDocument();
    expect(await screen.findByText('Kabupaten Semarang')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('edf-provinsi_id-select'));
    fireEvent.click(await screen.findByRole('option', { name: 'Jawa Tengah' }));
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
      screen.getByRole('button', { name: 'Urutkan Nama ekspedisi' })
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Urutkan Nama ekspedisi' })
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

  it('filters tariff rows by province and city and sends sortable fee queries', async () => {
    renderExpedisiPage();
    fireEvent.click(await screen.findByTestId('expedition-row-1'));
    expect(await screen.findByTestId('expedition-delivery-fee-panel')).toBeInTheDocument();
    expect(await screen.findByTestId('edit-fee-row-701')).toBeInTheDocument();
    expect(screen.getByText('Provinsi tujuan').tagName).toBe('LABEL');
    expect(screen.getByText('Kabupaten / kota').tagName).toBe('LABEL');
    const wilayahFilterBox = screen.getByTestId('expedition-wilayah-filter-box');
    expect(
      within(wilayahFilterBox).getByTestId('edf-filter-provinsi-select')
    ).toBeInTheDocument();
    expect(
      within(wilayahFilterBox).getByTestId('edf-filter-kabupaten-kota-select')
    ).toBeInTheDocument();
    expect(wilayahFilterBox).toHaveClass('relative');
    expect(wilayahFilterBox).toHaveClass('z-30');
    expect(
      within(wilayahFilterBox)
        .getByTestId('edf-filter-kabupaten-kota-select')
        .parentElement?.parentElement
    ).not.toHaveClass('relative');
    expect(
      within(wilayahFilterBox).getByRole('separator')
    ).toHaveAttribute('aria-orientation', 'vertical');
    expect(within(wilayahFilterBox).queryByText('Filter provinsi')).not.toBeInTheDocument();
    expect(
      within(wilayahFilterBox).queryByText('Filter kabupaten / kota')
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByTestId('edf-filter-provinsi-select'));
    await userEvent.click(
      await screen.findByRole('option', { name: 'Jawa Tengah' })
    );
    await userEvent.click(
      screen.getByTestId('edf-filter-kabupaten-kota-select')
    );
    await waitFor(() => {
      expect(apiClient.fetchKabupatenKotas).toHaveBeenCalledWith(
        expect.objectContaining({ provinsi_id: 33, page: 1, per_page: 20 })
      );
    });
    await userEvent.click(
      await screen.findByRole('option', { name: 'Kabupaten Semarang' })
    );
    expect(
      screen.getByTestId('edf-filter-kabupaten-kota-select')
    ).toHaveValue('Kabupaten Semarang');

    await waitFor(() => {
      expect(apiClient.fetchExpeditionDeliveryFees).toHaveBeenCalledWith(
        expect.objectContaining({
          expedition_id: 1,
          provinsi_id: 33,
          kabupaten_kota_id: 3322,
          page: 1,
        })
      );
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Urutkan Ongkos kirim' })
    );
    await waitFor(() => {
      expect(apiClient.fetchExpeditionDeliveryFees).toHaveBeenCalledWith(
        expect.objectContaining({
          sort: 'delivery_fee,id',
          kabupaten_kota_id: 3322,
        })
      );
    });

    const feeSearch = screen.getByTestId('expedition-delivery-fee-search');
    fireEvent.change(feeSearch, { target: { value: 'Semarang' } });
    fireEvent.submit(feeSearch.closest('form')!);
    await waitFor(() => {
      expect(apiClient.fetchExpeditionDeliveryFees).toHaveBeenCalledWith(
        expect.objectContaining({
          search: 'Semarang',
          provinsi_id: 33,
          kabupaten_kota_id: 3322,
        })
      );
    });
  });

  it('clears city filters independently and clears city when province is cleared', async () => {
    renderExpedisiPage();
    fireEvent.click(await screen.findByTestId('expedition-row-1'));

    const provinceFilter = screen.getByTestId('edf-filter-provinsi-select');

    await userEvent.click(provinceFilter);
    await userEvent.click(
      await screen.findByRole('option', { name: 'Jawa Tengah' })
    );
    await userEvent.click(
      screen.getByTestId('edf-filter-kabupaten-kota-select')
    );
    await userEvent.click(
      await screen.findByRole('option', { name: 'Kabupaten Semarang' })
    );

    await userEvent.click(
      screen.getByRole('button', {
        name: 'Bersihkan filter kabupaten / kota',
      })
    );
    expect(provinceFilter).toHaveValue('Jawa Tengah');
    expect(
      screen.getByTestId('edf-filter-kabupaten-kota-select')
    ).toHaveValue('');

    await userEvent.click(
      screen.getByTestId('edf-filter-kabupaten-kota-select')
    );
    await userEvent.click(
      await screen.findByRole('option', { name: 'Kabupaten Semarang' })
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Bersihkan filter provinsi' })
    );
    expect(provinceFilter).toHaveValue('');
    expect(
      screen.getByTestId('edf-filter-kabupaten-kota-select')
    ).toHaveValue('');
  });

  it('keeps the right tariff view while the expedition list refreshes', async () => {
    renderExpedisiPage();
    fireEvent.click(await screen.findByTestId('expedition-row-1'));
    expect(await screen.findByTestId('edit-fee-row-701')).toBeInTheDocument();

    await userEvent.click(screen.getByTestId('edf-filter-provinsi-select'));
    await userEvent.click(
      await screen.findByRole('option', { name: 'Jawa Tengah' })
    );
    await waitFor(() => {
      expect(apiClient.fetchExpeditionDeliveryFees).toHaveBeenCalledWith(
        expect.objectContaining({ expedition_id: 1, provinsi_id: 33 })
      );
    });
    const feeRequestCount = vi.mocked(
      apiClient.fetchExpeditionDeliveryFees
    ).mock.calls.length;

    await userEvent.click(
      screen.getByRole('button', { name: 'Urutkan Nama ekspedisi' })
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Urutkan Nama ekspedisi' })
    );
    await waitFor(() => {
      expect(apiClient.fetchExpeditions).toHaveBeenCalledWith(
        expect.objectContaining({ sort: '-name,id' })
      );
    });
    expect(await screen.findByTestId('edit-fee-row-701')).toBeInTheDocument();

    const expeditionSearch = screen.getByTestId(
      'input-ekspedisi-crud-modal-search'
    );
    fireEvent.change(expeditionSearch, { target: { value: 'no matching row' } });
    fireEvent.submit(expeditionSearch.closest('form')!);
    await waitFor(() => {
      expect(apiClient.fetchExpeditions).toHaveBeenCalledWith(
        expect.objectContaining({ search: 'no matching row', page: 1 })
      );
    });
    expect(await screen.findByTestId('edit-fee-row-701')).toBeInTheDocument();
    expect(screen.getByTestId('edf-filter-provinsi-select')).toHaveValue('Jawa Tengah');

    expect(vi.mocked(apiClient.fetchExpeditionDeliveryFees)).toHaveBeenCalledTimes(
      feeRequestCount
    );
  });

  it('switches the right tariff view when the selected expedition is deleted', async () => {
    renderExpedisiPage();
    fireEvent.click(await screen.findByTestId('expedition-row-1'));
    expect(await screen.findByTestId('edit-fee-row-701')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('delete-row-1'));
    fireEvent.click(screen.getByTestId('expedition-confirm-dialog-confirm'));
    await waitFor(() => {
      expect(apiClient.deleteExpedition).toHaveBeenCalledWith(1);
    });
    await waitFor(() => {
      expect(apiClient.fetchExpeditionDeliveryFees).toHaveBeenCalledWith(
        expect.objectContaining({ expedition_id: 2, page: 1 })
      );
    });
  });

  it('searches and lazily loads province combobox options', async () => {
    const provinceRows = Array.from({ length: 21 }, (_, index) => ({
      id: 3300 + index,
      code: String(3300 + index),
      name: `Provinsi ${index + 1}`,
    }));
    vi.mocked(apiClient.fetchProvinsi).mockImplementation(async (params) => {
      const matching = params?.search
        ? provinceRows.filter((province) =>
            province.name.toLowerCase().includes(params.search!.toLowerCase())
          )
        : provinceRows;
      const page = params?.page ?? 1;
      const perPage = params?.per_page ?? 20;
      return {
        data: matching.slice((page - 1) * perPage, page * perPage),
        meta: {
          count: matching.length,
          total: matching.length,
          page,
          per_page: perPage,
          last_page: Math.max(1, Math.ceil(matching.length / perPage)),
        },
      };
    });

    renderExpedisiPage();
    fireEvent.click(await screen.findByTestId('expedition-row-1'));
    expect(await screen.findByTestId('edit-fee-row-701')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('edf-provinsi_id-select'));
    await waitFor(() => {
      expect(apiClient.fetchProvinsi).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, per_page: 20, sort: 'name,id' })
      );
    });

    const optionsList = screen.getByRole('listbox');
    expect(optionsList.parentElement).toHaveClass('z-40');
    Object.defineProperties(optionsList, {
      scrollHeight: { configurable: true, value: 500 },
      clientHeight: { configurable: true, value: 100 },
      scrollTop: { configurable: true, writable: true, value: 400 },
    });
    fireEvent.scroll(optionsList);
    expect(
      await screen.findByRole('option', { name: 'Provinsi 21' })
    ).toBeInTheDocument();
    expect(apiClient.fetchProvinsi).toHaveBeenCalledWith(
      expect.objectContaining({ page: 2, per_page: 20 })
    );

    expect(screen.queryByPlaceholderText('Cari provinsi...')).not.toBeInTheDocument();
    fireEvent.change(screen.getByTestId('edf-provinsi_id-select'), {
      target: { value: 'Provinsi 21' },
    });
    await waitFor(
      () => {
        expect(apiClient.fetchProvinsi).toHaveBeenCalledWith(
          expect.objectContaining({
            page: 1,
            per_page: 20,
            search: 'Provinsi 21',
          })
        );
      },
      { timeout: 3000 }
    );
  });

  it('lazy-loads tariff pages in the table and shows tariff management in a mobile dialog', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    feesStore = Array.from({ length: 12 }, (_, index) => ({
      id: 701 + index,
      expedition_id: 1,
      provinsi_id: 33,
      kabupaten_kota_id: 3322,
      min_weight: index,
      max_weight: index + 10,
      delivery_fee: 30000 + index,
      estimasi: '1-3',
      provinsi: { id: 33, code: '33', name: 'Jawa Tengah' },
      kabupaten_kota: {
        id: 3322,
        provinsi_id: 33,
        code: '33.22',
        name: 'Kabupaten Semarang',
      },
    }));

    const mediaQuery = {
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal('matchMedia', vi.fn(() => mediaQuery));
    renderExpedisiPage();

    expect(await screen.findByTestId('expedition-crud-section')).toBeInTheDocument();
    expect(screen.queryByTestId('expedition-fees-desktop')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByTestId('view-fees-row-1'));
    expect(await screen.findByTestId('mobile-expedition-fees-modal')).toBeInTheDocument();
    expect(
      screen.getByRole('dialog', { name: 'Tarif ongkir — Ekspedisi 01' })
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Kelola tarif pengiriman berdasarkan wilayah dan berat.')
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Asal pengiriman')).not.toBeInTheDocument();
    expect(await screen.findByTestId('edit-fee-row-701')).toBeInTheDocument();

    const feeTable = screen.getByTestId('expedition-delivery-fees-table-scroll');
    expect(feeTable).toHaveClass('min-h-[12rem]', 'max-h-[60dvh]');
    Object.defineProperties(feeTable, {
      scrollHeight: { configurable: true, value: 1000 },
      clientHeight: { configurable: true, value: 400 },
      scrollTop: { configurable: true, writable: true, value: 600 },
    });
    fireEvent.scroll(feeTable);
    await waitFor(() => {
      expect(apiClient.fetchExpeditionDeliveryFees).toHaveBeenCalledWith(
        expect.objectContaining({ expedition_id: 1, page: 2 })
      );
    });
    expect(await screen.findByTestId('edit-fee-row-711')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('edit-fee-row-701'));
    fireEvent.click(screen.getByRole('button', { name: 'Batal edit' }));
    await waitFor(() => {
      expect(
        screen.queryByTestId('mobile-expedition-fees-modal')
      ).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('view-fees-row-1'));
    expect(
      await screen.findByTestId('mobile-expedition-fees-modal')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Batal edit' })).not.toBeInTheDocument();
  });

  it('opens expedition management from the CPO menu in DashboardFlowSimulator', async () => {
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
    fireEvent.click(screen.getByTestId('module-card-CPO'));

    expect(screen.getByTestId('cpo-horizontal-menu')).toBeInTheDocument();
    fireEvent.click(
      screen.getByTestId('horizontal-menu-card-MASTER_EKSPEDISI')
    );

    const modal = await screen.findByTestId('input-ekspedisi-crud-modal');
    expect(modal).toBeInTheDocument();
    expect(
      await within(modal).findByText('Ekspedisi 01')
    ).toBeInTheDocument();
  });
});
