import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '@/api/client';
import { DashboardHeader } from '@/components/ui/DashboardHeader';
import { DEFAULT_CMO_ENUMS } from '@/lib/cmoResources';
import { DEFAULT_CFO_MODULE } from '@/modules/CFO/CfoModuleCard';
import { DEFAULT_CHO_MODULE } from '@/modules/CHO/ChoModuleCard';
import { DEFAULT_CPO_MODULE } from '@/modules/CPO/CpoModuleCard';
import { DEFAULT_CDO_MODULE } from '@/modules/CDO/CdoModuleCard';
import {
  CmoHorizontalMenu,
  DEFAULT_CMO_MODULE,
} from '@/modules/CMO/CmoModuleCard';
import DashboardFlowSimulator from '@/pages/DashboardFlowSimulator';
import { PaketUsahaSelectionMenu } from '@/pages/menu/CMO/PAKET_USAHA/PaketUsahaSelectionMenu';

vi.mock('@/api/client');

const companies: apiClient.Company[] = [
  { id: 21, name: 'PT. Slaras Nusa Foodlab', series: 1 },
  { id: 22, name: 'PT. Pangan Nusantara', series: 1 },
];

const defaultPackagesStore: apiClient.DefaultPackage[] = [
  {
    id: 1,
    company_owner_id: 21,
    brand_name: 'Brand A',
    packet_id: 10,
    packet_category_id: 1,
    price: 5000000,
  },
  {
    id: 2,
    company_owner_id: 21,
    brand_name: 'Brand A',
    packet_id: 11,
    packet_category_id: 1,
    price: 6500000,
  },
  {
    id: 3,
    company_owner_id: 21,
    brand_name: 'Brand B',
    packet_id: 12,
    packet_category_id: 1,
    price: 7500000,
  },
  {
    id: 4,
    company_owner_id: 21,
    brand_name: 'Brand C',
    packet_id: 13,
    packet_category_id: 1,
    price: 9000000,
  },
  {
    id: 5,
    company_owner_id: 22,
    brand_name: 'Brand Eksklusif 22',
    packet_id: 14,
    packet_category_id: 1,
    price: 12000000,
  },
];

describe('CMO Paket Usaha cascading menu', () => {
  beforeEach(() => {
    vi.resetAllMocks();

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
      data: companies,
      meta: { count: 2 },
    });
    vi.mocked(apiClient.syncActiveCompany).mockResolvedValue({
      data: companies[0],
    });
    vi.mocked(apiClient.fetchCmoEnums).mockResolvedValue({
      data: DEFAULT_CMO_ENUMS,
    });
    vi.mocked(apiClient.fetchDefaultPackages).mockImplementation(
      async (params) => {
        const filtered = defaultPackagesStore.filter(
          (pkg) =>
            params?.company_owner_id === undefined ||
            pkg.company_owner_id === params.company_owner_id
        );
        return {
          data: filtered,
          meta: { count: filtered.length },
        };
      }
    );
  });

  it('searches and lazy-loads default packages in sorted batches of ten', async () => {
    const packages = Array.from({ length: 12 }, (_, index) => ({
      id: index + 1,
      company_owner_id: 21,
      brand_name: `Brand ${String(index + 1).padStart(2, '0')}`,
      packet_id: index + 1,
      packet_category_id: 1,
      price: 1000,
    }));
    vi.mocked(apiClient.fetchDefaultPackages).mockImplementation(
      async (params) => ({
        data: params?.page === 2 ? packages.slice(10) : packages.slice(0, 10),
        meta: { count: packages.length, last_page: 2 },
      })
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <PaketUsahaSelectionMenu
          companyOwnerId={21}
          onSelect={vi.fn()}
          onSelectChild={vi.fn()}
        />
      </QueryClientProvider>
    );

    expect(await screen.findByText('Brand 01')).toBeInTheDocument();
    expect(apiClient.fetchDefaultPackages).toHaveBeenCalledWith(
      expect.objectContaining({
        company_owner_id: 21,
        page: 1,
        per_page: 10,
        sort: 'brand_name,id',
      })
    );
    const searchInput = screen.getByTestId('paket-usaha-search');
    fireEvent.change(searchInput, { target: { value: 'Brand 01' } });
    fireEvent.keyDown(searchInput, { key: 'Enter' });
    await waitFor(() => {
      expect(apiClient.fetchDefaultPackages).toHaveBeenCalledWith(
        expect.objectContaining({
          company_owner_id: 21,
          search: 'Brand 01',
          page: 1,
          per_page: 10,
        })
      );
    });
    const brandList = await screen.findByTestId('paket-usaha-brand-scroll');
    expect(brandList).toHaveClass('max-h-48');
    Object.defineProperties(brandList, {
      scrollHeight: { configurable: true, value: 500 },
      clientHeight: { configurable: true, value: 192 },
      scrollTop: { configurable: true, writable: true, value: 308 },
    });
    fireEvent.scroll(brandList);

    expect(await screen.findByText('Brand 12')).toBeInTheDocument();
    expect(apiClient.fetchDefaultPackages).toHaveBeenCalledWith(
      expect.objectContaining({
        company_owner_id: 21,
        page: 2,
        per_page: 10,
        sort: 'brand_name,id',
      })
    );
  });

  it('spawns DefaultPackage brand_name options for active company_owner_id and displays PaymentType side options when a brand is selected', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const onSelect = vi.fn();
    const onSelectPaketUsaha = vi.fn();

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <CmoHorizontalMenu
          companyOwnerId={21}
          onSelect={onSelect}
          onSelectPaketUsaha={onSelectPaketUsaha}
        />
      </QueryClientProvider>
    );

    const paketUsahaCard = screen.getByTestId(
      'horizontal-menu-card-PAKET_USAHA'
    );
    expect(paketUsahaCard).toHaveTextContent('Paket Usaha');
    expect(
      screen.queryByTestId('paket-usaha-brand-list')
    ).not.toBeInTheDocument();

    fireEvent.click(paketUsahaCard);
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'PAKET_USAHA',
        title: 'Paket Usaha',
      })
    );

    await waitFor(() => {
      expect(apiClient.fetchDefaultPackages).toHaveBeenCalledWith({
        company_owner_id: 21,
      });
    });

    const floatingMenu = await screen.findByTestId(
      'horizontal-submenu-PAKET_USAHA'
    );
    expect(paketUsahaCard.parentElement).toContainElement(floatingMenu);
    expect(floatingMenu).toHaveClass('absolute', 'left-1/2', 'top-1/2', 'z-40');

    expect(await screen.findByText('Brand A')).toBeInTheDocument();
    expect(screen.getByText('Brand B')).toBeInTheDocument();
    expect(screen.getByText('Brand C')).toBeInTheDocument();
    expect(screen.queryByText('Brand Eksklusif 22')).not.toBeInTheDocument();
    // Deduplicated Brand A appears once
    expect(screen.getAllByText('Brand A')).toHaveLength(1);

    // Side PaymentType menu is hidden until a brand_name is selected
    expect(
      screen.queryByTestId('paket-usaha-payment-type-menu')
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('paket-usaha-brand-brand-c'));

    const sideMenu = await screen.findByTestId(
      'paket-usaha-payment-type-menu'
    );
    const brandCRow = screen.getByTestId('paket-usaha-brand-row-brand-c');
    expect(brandCRow).toHaveClass('relative');
    expect(brandCRow).toContainElement(sideMenu);
    expect(sideMenu).toHaveClass('absolute', 'left-full', 'top-0', 'z-50');
    expect(screen.getByTestId('paket-usaha-payment-type-DP')).toHaveTextContent(
      'Input DP'
    );
    expect(
      screen.getByTestId('paket-usaha-payment-type-Pelunasan')
    ).toHaveTextContent('Input Pelunasan');
    expect(
      screen.getByTestId('paket-usaha-payment-type-Langsung Lunas')
    ).toHaveTextContent('Langsung Lunas');

    fireEvent.click(screen.getByTestId('paket-usaha-payment-type-DP'));
    expect(onSelectPaketUsaha).toHaveBeenCalledWith({
      brandName: 'Brand C',
      paymentType: { value: 'DP', nama: 'DP' },
      packages: [defaultPackagesStore[3]],
    });
    expect(
      screen.queryByTestId('horizontal-submenu-PAKET_USAHA')
    ).not.toBeInTheDocument();

    // Re-open floating menu and switch active company
    fireEvent.click(paketUsahaCard);
    expect(
      await screen.findByTestId('horizontal-submenu-PAKET_USAHA')
    ).toBeInTheDocument();

    // Switching active company updates DefaultPackage brands and clears stale selection
    rerender(
      <QueryClientProvider client={queryClient}>
        <CmoHorizontalMenu
          companyOwnerId={22}
          onSelect={onSelect}
          onSelectPaketUsaha={onSelectPaketUsaha}
        />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(apiClient.fetchDefaultPackages).toHaveBeenCalledWith({
        company_owner_id: 22,
      });
    });
    expect(
      await screen.findByText('Brand Eksklusif 22')
    ).toBeInTheDocument();
    expect(screen.queryByText('Brand C')).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('paket-usaha-payment-type-menu')
    ).not.toBeInTheDocument();

    // Pressing Escape closes the floating menu
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(
      screen.queryByTestId('horizontal-submenu-PAKET_USAHA')
    ).not.toBeInTheDocument();
  });

  it('integrates Paket Usaha -> Brand -> PaymentType flow inside DashboardFlowSimulator', async () => {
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
    fireEvent.click(screen.getByTestId('horizontal-menu-card-PAKET_USAHA'));

    fireEvent.click(await screen.findByTestId('paket-usaha-brand-brand-b'));
    fireEvent.click(
      await screen.findByTestId('paket-usaha-payment-type-Langsung Lunas')
    );

    const selectionCard = await screen.findByTestId(
      'cmo-paket-usaha-selection-card'
    );
    expect(selectionCard).toHaveTextContent('Brand B');
    expect(selectionCard).toHaveTextContent('Langsung Lunas');
  });

  it('spawns Paket Usaha brands and PaymentType options in DashboardHeader menubar', async () => {
    const user = userEvent.setup();
    const onSelectPaketUsahaItem = vi.fn();

    render(
      <DashboardHeader
        companies={companies}
        selectedCompanyId={21}
        onSelectPaketUsahaItem={onSelectPaketUsahaItem}
      />
    );

    await user.click(screen.getByTestId('dashboard-company-tab-21'));
    // Navigate to CMO (5th module: CFO, CHO, CPO, CDO, CMO) -> Paket Usaha (2nd item) -> Brand C (3rd brand) -> Input Pelunasan (2nd payment type)
    await user.keyboard(
      '{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowRight}{ArrowDown}{ArrowRight}'
    );

    await waitFor(() => {
      expect(apiClient.fetchDefaultPackages).toHaveBeenCalledWith(
        expect.objectContaining({
          company_owner_id: 21,
          page: 1,
          per_page: 10,
          sort: 'brand_name,id',
        })
      );
    });

    expect(await screen.findByText('Brand A')).toBeInTheDocument();
    expect(screen.getByText('Brand B')).toBeInTheDocument();
    expect(screen.getByText('Brand C')).toBeInTheDocument();
    expect(screen.queryByText('Brand Eksklusif 22')).not.toBeInTheDocument();

    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowRight}');

    expect(await screen.findByText('Input DP')).toBeInTheDocument();
    expect(screen.getByText('Input Pelunasan')).toBeInTheDocument();
    expect(screen.getByText('Langsung Lunas')).toBeInTheDocument();

    await user.keyboard('{ArrowDown}{Enter}');
    expect(onSelectPaketUsahaItem).toHaveBeenCalledWith(
      companies[0],
      expect.objectContaining({ code: 'PAKET_USAHA', title: 'Paket Usaha' }),
      'Brand C',
      { value: 'Pelunasan', nama: 'Pelunasan' }
    );
  });

  it('searches and lazy-loads DashboardHeader Paket Usaha in batches of ten', async () => {
    const user = userEvent.setup();
    const packages = Array.from({ length: 12 }, (_, index) => ({
      id: index + 1,
      company_owner_id: 21,
      brand_name: `Header Brand ${String(index + 1).padStart(2, '0')}`,
      packet_id: index + 1,
      packet_category_id: 1,
      price: 1000,
    }));
    vi.mocked(apiClient.fetchDefaultPackages).mockImplementation(
      async (params) => ({
        data: params?.page === 2 ? packages.slice(10) : packages.slice(0, 10),
        meta: { count: packages.length, last_page: 2 },
      })
    );

    render(
      <DashboardHeader
        companies={companies}
        selectedCompanyId={21}
        onSelectPaketUsahaItem={vi.fn()}
      />
    );

    await user.click(screen.getByTestId('dashboard-company-tab-21'));
    await user.keyboard(
      '{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowRight}{ArrowDown}{ArrowRight}'
    );

    expect(await screen.findByText('Header Brand 01')).toBeInTheDocument();
    const searchInput = screen.getByTestId('dashboard-paket-usaha-search');
    expect(searchInput).toHaveClass('max-w-[250px]');
    await user.type(searchInput, 'Header Brand');
    await waitFor(() => {
      expect(apiClient.fetchDefaultPackages).toHaveBeenCalledWith(
        expect.objectContaining({
          company_owner_id: 21,
          search: 'Header Brand',
          page: 1,
          per_page: 10,
          sort: 'brand_name,id',
        })
      );
    });

    const brandList = screen.getByTestId(
      'dashboard-paket-usaha-brand-scroll'
    );
    expect(brandList).toHaveClass('max-h-48');
    Object.defineProperties(brandList, {
      scrollHeight: { configurable: true, value: 500 },
      clientHeight: { configurable: true, value: 192 },
      scrollTop: { configurable: true, writable: true, value: 308 },
    });
    fireEvent.scroll(brandList);

    expect(await screen.findByText('Header Brand 12')).toBeInTheDocument();
    expect(apiClient.fetchDefaultPackages).toHaveBeenCalledWith(
      expect.objectContaining({
        company_owner_id: 21,
        search: 'Header Brand',
        page: 2,
        per_page: 10,
        sort: 'brand_name,id',
      })
    );
  });
});
