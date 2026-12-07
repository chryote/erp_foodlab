import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '../api/client';
import { MasterPaketCrudModal } from '../modules/CPO/MasterPaketCrudModal';
import { ViewPaketAwalModal } from '../modules/CPO/ViewPaketAwalModal';
import { getDashboardMenuPage } from '../pages/menuPages';
import CpoKelolaVendorPage from '../pages/menu/CPO/KELOLA_VENDOR/direct';
import CpoMasterItemPage from '../pages/menu/CPO/INPUT_ITEM/master-item';
import CpoMasterPaketAwalPage from '../pages/menu/CPO/INPUT_PAKET/master-paket-paket-awal';

vi.mock('../api/client');
vi.mock('../lib/useMenuCompany', () => ({
  useMenuCompany: () => ({
    company: { id: 1, name: 'PT. Slaras Nusa Foodlab', series: 1 },
    companies: [{ id: 1, name: 'PT. Slaras Nusa Foodlab', series: 1 }],
    loading: false,
    error: null,
  }),
}));

const company: apiClient.Company = {
  id: 1,
  name: 'PT. Slaras Nusa Foodlab',
  series: 1,
};

const vendors: apiClient.PacketVendor[] = [
  { id: 1, company_owner_id: 1, name: 'Vendor halaman pertama', type: 'Bahan' },
  { id: 2, company_owner_id: 1, name: 'Vendor halaman berikutnya', type: 'Bahan' },
];

const packages: apiClient.DefaultPackage[] = [
  {
    id: 1,
    brand_name: 'Brand halaman pertama',
    packet_id: 1,
    packet: { id: 1, name: 'Paket A' },
    packet_category_id: 1,
    packet_category: { id: 1, name: 'Kategori A' },
    company_id: 1,
    price: 1000,
  },
  {
    id: 2,
    brand_name: 'Brand halaman berikutnya',
    packet_id: 1,
    packet: { id: 1, name: 'Paket A' },
    packet_category_id: 1,
    packet_category: { id: 1, name: 'Kategori A' },
    company_id: 1,
    price: 2000,
  },
];

function renderWithQueryClient(element: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{element}</QueryClientProvider>
  );
}

function renderMasterPackagePages(
  initialEntry = '/dashboard/company/1/menu/CPO/KELOLA_VENDOR/direct'
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route
            path="/dashboard/company/:companyId/menu/CPO/KELOLA_VENDOR/direct"
            element={<CpoKelolaVendorPage />}
          />
          <Route
            path="/dashboard/company/:companyId/menu/CPO/INPUT_ITEM/master-item"
            element={<CpoMasterItemPage />}
          />
          <Route
            path="/dashboard/company/:companyId/menu/CPO/INPUT_PAKET/master-paket-paket-awal"
            element={<CpoMasterPaketAwalPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

function scrollToBottom(testId: string) {
  const scrollContainer = screen.getByTestId(testId);
  Object.defineProperties(scrollContainer, {
    scrollHeight: { configurable: true, value: 1000 },
    clientHeight: { configurable: true, value: 400 },
    scrollTop: { configurable: true, writable: true, value: 600 },
  });
  fireEvent.scroll(scrollContainer);
}

function stubPopoverBrowserApis() {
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
}

function mockCpoReferenceLists() {
  vi.mocked(apiClient.fetchCpoEnums).mockResolvedValue({
    data: {
      item_type: [{ value: 'Bahan', nama: 'Bahan' }],
      packet_vendor_type: [{ value: 'Bahan', nama: 'Bahan' }],
    },
  });
  vi.mocked(apiClient.fetchPackets).mockResolvedValue({
    data: [{ id: 1, name: 'Paket A' }],
    meta: { count: 1 },
  });
  vi.mocked(apiClient.fetchPacketCategories).mockResolvedValue({
    data: [{ id: 1, name: 'Kategori A' }],
    meta: { count: 1 },
  });
  vi.mocked(apiClient.fetchItems).mockResolvedValue({
    data: [],
    meta: { count: 0 },
  });
  vi.mocked(apiClient.fetchItemPackets).mockResolvedValue({
    data: [],
    meta: { count: 0 },
  });
  vi.mocked(apiClient.fetchIngredients).mockResolvedValue({
    data: [],
    meta: { count: 0 },
  });
}

describe('CPO page lazy loading', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockCpoReferenceLists();
  });

  it('registers the separate Paket Awal route', () => {
    expect(
      getDashboardMenuPage(
        '/dashboard/company/1/menu/CPO/KELOLA_VENDOR/direct'
      )
    ).toBe(CpoKelolaVendorPage);
    expect(
      getDashboardMenuPage(
        '/dashboard/company/1/menu/CPO/INPUT_PAKET/master-paket-paket-awal'
      )
    ).toBe(CpoMasterPaketAwalPage);
    expect(
      getDashboardMenuPage('/dashboard/company/1/menu/CPO/INPUT_ITEM/direct')
    ).toBe(CpoMasterItemPage);
    expect(
      getDashboardMenuPage('/dashboard/company/1/menu/CPO/INPUT_PAKET/direct')
    ).toBe(CpoMasterPaketAwalPage);
    expect(
      getDashboardMenuPage(
        '/dashboard/company/1/menu/CPO/INPUT_PAKET/daftar-paket-awal'
      )
    ).toBeNull();
  });

  it('shows a single Kelola vendor header without the Item Vendor subtitle', async () => {
    renderMasterPackagePages();

    await screen.findByTestId('packet-vendor-crud-modal-page');
    expect(
      screen.getAllByRole('heading', { name: 'Kelola vendor' })
    ).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: 'Item Vendor' })).not.toBeInTheDocument();
    expect(
      screen.queryByText('Kelola item yang disediakan oleh vendor')
    ).not.toBeInTheDocument();
  });

  it('submits only the vendor name and omits the vendor type column', async () => {
    vi.mocked(apiClient.fetchPacketVendors).mockResolvedValue({
      data: vendors,
      meta: { count: vendors.length },
    });
    vi.mocked(apiClient.createPacketVendor).mockResolvedValue({
      data: { id: 3, name: 'Vendor Baru', type: 'Bahan' },
    });
    renderMasterPackagePages();

    await screen.findByTestId('packet-vendor-crud-modal-page');
    await screen.findByText(vendors[0].name);
    expect(screen.queryByLabelText('Tipe Vendor')).not.toBeInTheDocument();
    expect(screen.queryByText('Tipe Vendor')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Nama Vendor'), {
      target: { value: 'Vendor Baru' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tambah' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(apiClient.createPacketVendor).toHaveBeenCalledWith({
        name: 'Vendor Baru',
      });
    });
  });

  it('shows a single Master Item header without a duplicate subtitle', async () => {
    renderMasterPackagePages(
      '/dashboard/company/1/menu/CPO/INPUT_ITEM/master-item'
    );

    await screen.findByTestId('master-item-crud-modal-page');
    expect(
      screen.getAllByRole('heading', { name: 'Master Item' })
    ).toHaveLength(1);
    expect(
      screen.queryByText(
        'Kelola item vendor dan item internal berdasarkan tipe item'
      )
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('master-item-tabs')
    ).not.toBeInTheDocument();
  });

  it('loads Kelola Item vendors lazily and fetches more options on scroll', async () => {
    stubPopoverBrowserApis();
    vi.mocked(apiClient.fetchPacketVendors).mockImplementation(
      async (params) => {
        const page = params?.page ?? 1;
        const data = page === 1 ? [vendors[0]] : [vendors[1]];
        return {
          data,
          meta: { count: data.length, total: vendors.length, last_page: 2 },
        };
      }
    );

    renderMasterPackagePages(
      '/dashboard/company/1/menu/CPO/INPUT_ITEM/master-item'
    );
    await screen.findByTestId('master-item-crud-modal-page');
    expect(apiClient.fetchPacketVendors).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('combobox', { name: 'Pilih vendor' }));
    expect(await screen.findByText('Vendor halaman pertama')).toBeInTheDocument();
    expect(apiClient.fetchPacketVendors).toHaveBeenCalledWith({
      page: 1,
      per_page: 10,
      sort: 'name,id',
    });

    scrollToBottom('master-item-crud-modal-packet_vendor_id-input-options');
    expect(
      await screen.findByText('Vendor halaman berikutnya')
    ).toBeInTheDocument();
    expect(apiClient.fetchPacketVendors).toHaveBeenCalledWith({
      page: 2,
      per_page: 10,
      sort: 'name,id',
    });

    const options = screen.getByTestId(
      'master-item-crud-modal-packet_vendor_id-input-options'
    );
    expect(within(options).queryByText('Vendor Paket')).not.toBeInTheDocument();
    fireEvent.click(within(options).getByText('Vendor halaman berikutnya'));
    fireEvent.change(screen.getByLabelText('Nama Item'), {
      target: { value: 'Item vendor terpilih' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tambah' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() => {
      expect(apiClient.createItem).toHaveBeenCalledWith({
        packet_vendor_id: 2,
        code: null,
        name: 'Item vendor terpilih',
        type: 'Bahan',
      });
    });
  });

  it('searches packet vendors from the Paket Awal owner picker', async () => {
    stubPopoverBrowserApis();
    vi.mocked(apiClient.fetchDefaultPackages).mockResolvedValue({
      data: [],
      meta: { count: 0, last_page: 1 },
    });
    vi.mocked(apiClient.fetchPacketVendors).mockResolvedValue({
      data: [vendors[0]],
      meta: { count: 1, last_page: 1 },
    });

    renderMasterPackagePages(
      '/dashboard/company/1/menu/CPO/INPUT_PAKET/master-paket-paket-awal'
    );
    expect(await screen.findByTestId('master-paket-default-packages-scroll')).toBeInTheDocument();
    expect(apiClient.fetchPacketVendors).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('combobox', { name: 'Pilih vendor' }));
    expect(await screen.findByText('Vendor halaman pertama')).toBeInTheDocument();
    const options = screen.getByTestId('cpo-package-owner-options');
    expect(
      within(options).queryByText('PT. Slaras Nusa Foodlab')
    ).not.toBeInTheDocument();
    expect(within(options).queryByText('Perusahaan')).not.toBeInTheDocument();
    expect(within(options).queryByText('Vendor Paket')).not.toBeInTheDocument();
    expect(apiClient.fetchCompanies).not.toHaveBeenCalled();
    fireEvent.change(screen.getByPlaceholderText('Cari vendor...'), {
      target: { value: 'Vendor halaman' },
    });

    await waitFor(() => {
      expect(apiClient.fetchPacketVendors).toHaveBeenLastCalledWith({
        page: 1,
        per_page: 10,
        search: 'Vendor halaman',
        company_owner_id: 1,
        sort: 'name,id',
      });
    });

    fireEvent.click(await within(options).findByText('Vendor halaman pertama'));
    fireEvent.change(screen.getByLabelText('Nama Paket'), {
      target: { value: 'Paket Vendor Baru' },
    });
    fireEvent.change(screen.getByLabelText('Kategori Paket'), {
      target: { value: 'Kategori Vendor' },
    });
    fireEvent.change(screen.getByLabelText('Nama Brand'), {
      target: { value: 'Brand Vendor' },
    });
    fireEvent.click(screen.getByTestId('paket-awal-wizard-next-1'));
    expect(screen.getByTestId('paket-awal-wizard-step-2')).toBeInTheDocument();
  });

  it('labels Paket Awal step-two item columns and uses an icon delete action', async () => {
    stubPopoverBrowserApis();
    const packageItem: apiClient.Item = {
      id: 70,
      company_id: null,
      packet_vendor_id: vendors[0].id,
      company: null,
      packet_vendor: vendors[0],
      code: 'BHN-070',
      name: 'Bahan Uji',
      type: 'Bahan',
    };
    vi.mocked(apiClient.fetchItems).mockResolvedValue({
      data: [packageItem],
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchDefaultPackages).mockResolvedValue({
      data: [],
      meta: { count: 0, last_page: 1 },
    });
    vi.mocked(apiClient.fetchPacketVendors).mockResolvedValue({
      data: [vendors[0]],
      meta: { count: 1, last_page: 1 },
    });

    renderMasterPackagePages(
      '/dashboard/company/1/menu/CPO/INPUT_PAKET/master-paket-paket-awal'
    );
    expect(
      screen.getByTestId('master-paket-crud-modal-split-layout')
    ).toHaveClass('min-w-0');
    expect(
      screen.getByTestId('master-paket-crud-modal-form-panel')
    ).toHaveClass('min-w-0', 'max-w-full');
    expect(screen.getByLabelText('Nama Paket')).toHaveClass(
      'min-w-0',
      'max-w-full'
    );
    fireEvent.click(screen.getByRole('combobox', { name: 'Pilih vendor' }));
    const vendorOptions = await screen.findByTestId('cpo-package-owner-options');
    fireEvent.click(await within(vendorOptions).findByText(vendors[0].name));
    fireEvent.change(screen.getByLabelText('Nama Paket'), {
      target: { value: 'Paket Uji' },
    });
    fireEvent.change(screen.getByLabelText('Kategori Paket'), {
      target: { value: 'Kategori Uji' },
    });
    fireEvent.change(screen.getByLabelText('Nama Brand'), {
      target: { value: 'Brand Uji' },
    });
    fireEvent.click(screen.getByTestId('paket-awal-wizard-next-1'));

    expect(screen.getByTestId('cpo-package-item-field')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Pilih Item'), {
      target: { value: String(packageItem.id) },
    });
    const itemSelect = screen.getByLabelText('Pilih Item');
    expect(itemSelect).toHaveClass('h-9');
    const addItemButton = screen.getByRole('button', { name: 'Tambah Item' });
    expect(addItemButton).toHaveClass('h-9', 'w-9', 'p-0');
    expect(addItemButton.parentElement).toHaveClass('items-center');
    expect(addItemButton.querySelector('svg')).toBeInTheDocument();
    fireEvent.click(addItemButton);

    expect(screen.getByText('Nama Bahan')).toBeInTheDocument();
    expect(screen.getByText('Kode')).toBeInTheDocument();
    expect(screen.getByText('Qty')).toBeInTheDocument();
    expect(screen.getByText('BHN-070')).toBeInTheDocument();
    const itemName = screen.getByTestId('paket-awal-item-name-70');
    expect(itemName).toHaveClass('line-clamp-2', 'min-w-0');
    expect(itemName).not.toHaveClass('block');
    Object.defineProperties(itemName, {
      clientHeight: { configurable: true, value: 16 },
      scrollHeight: { configurable: true, value: 32 },
    });
    fireEvent.resize(window);
    expect(itemName).toHaveAttribute('role', 'button');
    fireEvent.click(itemName);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Bahan Uji');

    const itemCode = screen.getByTestId('paket-awal-item-code-70');
    Object.defineProperties(itemCode, {
      clientWidth: { configurable: true, value: 20 },
      scrollWidth: { configurable: true, value: 80 },
    });
    fireEvent.resize(window);
    fireEvent.pointerDown(itemCode);
    fireEvent.click(itemCode);
    expect(screen.getByRole('tooltip')).toHaveTextContent('BHN-070');

    expect(screen.getByLabelText('Qty Bahan Uji')).toHaveClass(
      'h-7',
      'px-1',
      'text-xs'
    );
    expect(screen.getByLabelText('Harga Bahan Uji')).toHaveClass(
      'h-7',
      'px-1',
      'text-xs'
    );
    fireEvent.click(screen.getByTestId('paket-awal-wizard-next-2'));
    expect(
      screen.getByTestId('cpo-package-total-price-field')
    ).toBeInTheDocument();
    expect(
      screen.getByTestId('cpo-package-weight-field')
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Kembali' }));

    const removeButton = screen.getByTestId('paket-awal-remove-item-70');
    expect(removeButton).toHaveClass('h-7', 'w-7', 'p-0');
    expect(removeButton.querySelector('svg')).toBeInTheDocument();
    expect(removeButton).toHaveAttribute('aria-label', 'Hapus Bahan Uji');
    fireEvent.click(removeButton);
    expect(screen.queryByText('BHN-070')).not.toBeInTheDocument();
  });

  it('loads vendor rows incrementally without a card or pagination', async () => {
    vi.mocked(apiClient.fetchPacketVendors).mockImplementation(
      async (params) => {
        const page = params?.page ?? 1;
        const data = page === 1 ? [vendors[0]] : [vendors[1]];
        return {
          data,
          meta: { count: data.length, total: vendors.length, last_page: 2 },
        };
      }
    );

    renderMasterPackagePages();

    expect(
      await screen.findByText('Vendor halaman pertama')
    ).toBeInTheDocument();
    expect(apiClient.fetchPacketVendors).toHaveBeenCalledWith({
      page: 1,
      per_page: 10,
      sort: 'name,id',
    });
    expect(apiClient.fetchItems).not.toHaveBeenCalled();
    expect(
      screen.getByTestId('packet-vendor-crud-modal-form-panel')
    ).not.toHaveClass('rounded-xl', 'border', 'bg-muted/25');
    expect(
      screen.queryByTestId('packet-vendor-crud-modal-pagination-info')
    ).not.toBeInTheDocument();

    scrollToBottom('packet-vendor-crud-modal-table-scroll');
    expect(
      await screen.findByText('Vendor halaman berikutnya')
    ).toBeInTheDocument();
    expect(apiClient.fetchPacketVendors).toHaveBeenCalledWith({
      page: 2,
      per_page: 10,
      sort: 'name,id',
    });
  });

  it('loads package rows incrementally without pagination', async () => {
    vi.mocked(apiClient.fetchPacketVendors).mockResolvedValue({
      data: vendors,
      meta: { count: vendors.length },
    });
    vi.mocked(apiClient.fetchDefaultPackages).mockImplementation(
      async (params) => {
        const page = params?.page ?? 1;
        const data =
          page === 1 ? [packages[0]] : [packages[0], packages[1]];
        return {
          data,
          meta: { count: data.length, total: packages.length, last_page: 2 },
        };
      }
    );

    renderWithQueryClient(
      <MasterPaketCrudModal
        isOpen
        pageMode
        company={company}
        companies={[company]}
        onClose={() => undefined}
      />
    );

    fireEvent.click(screen.getByTestId('master-paket-tab-default-package'));
    expect(
      await screen.findByText('Brand halaman pertama')
    ).toBeInTheDocument();
    expect(apiClient.fetchDefaultPackages).toHaveBeenCalledWith({
      page: 1,
      per_page: 10,
      owner_type: 'vendor',
    });
    expect(
      screen.getByTestId('master-paket-crud-modal-form-panel')
    ).not.toHaveClass('rounded-xl', 'border', 'bg-muted/25');
    expect(
      screen.getByTestId('master-paket-crud-modal-table-panel')
    ).not.toHaveClass('rounded-xl', 'border', 'bg-card');
    expect(
      screen.queryByTestId('master-paket-crud-modal-pagination')
    ).not.toBeInTheDocument();

    scrollToBottom('master-paket-default-packages-scroll');
    expect(
      await screen.findByText('Brand halaman berikutnya')
    ).toBeInTheDocument();
    expect(screen.getAllByText('Brand halaman pertama')).toHaveLength(1);
    expect(apiClient.fetchDefaultPackages).toHaveBeenCalledWith({
      page: 2,
      per_page: 10,
      owner_type: 'vendor',
    });

  });

  it('keeps Vendor and Paket Awal on separate pages without page-level navigation', async () => {
    vi.mocked(apiClient.fetchPacketVendors).mockResolvedValue({
      data: vendors,
      meta: { count: vendors.length },
    });
    vi.mocked(apiClient.fetchDefaultPackages).mockResolvedValue({
      data: [packages[0]],
      meta: { count: 1, total: 1, last_page: 1 },
    });

    const vendorPage = renderMasterPackagePages();

    expect(await screen.findByText('Vendor halaman pertama')).toBeInTheDocument();
    expect(
      screen.queryByRole('navigation', { name: 'Halaman Master Paket' })
    ).not.toBeInTheDocument();
    vendorPage.unmount();

    renderMasterPackagePages(
      '/dashboard/company/1/menu/CPO/INPUT_PAKET/master-paket-paket-awal'
    );

    expect(await screen.findByText('Brand halaman pertama')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Aksi' })).toHaveClass(
      'sticky',
      'right-0',
      'z-20'
    );
    expect(screen.getByTestId('edit-row-1')).toHaveClass('h-9', 'w-9', 'p-0');
    expect(screen.getByTestId('delete-row-1')).toHaveClass('h-9', 'w-9', 'p-0');
    expect(screen.getByTestId('edit-row-1').querySelector('svg')).toBeInTheDocument();
    expect(screen.getByTestId('delete-row-1').querySelector('svg')).toBeInTheDocument();
    expect(screen.getByTestId('edit-row-1')).toHaveAttribute(
      'aria-label',
      'Edit 1'
    );
    expect(screen.getByTestId('delete-row-1')).toHaveAttribute(
      'aria-label',
      'Hapus 1'
    );
    expect(
      screen.queryByRole('navigation', { name: 'Halaman Master Paket' })
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId('master-paket-tab-default-package')
    ).toHaveAttribute('aria-selected', 'true');
    expect(
      screen.queryByTestId('master-paket-default-packages-total-banner')
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId('master-paket-crud-modal-split-layout')
    ).toHaveClass(
      'md:grid-cols-[30%_minmax(0,1fr)]',
      'xl:grid-cols-[40%_minmax(0,1fr)]'
    );
    expect(
      screen.getByLabelText('Nama Paket')
    ).toHaveClass('h-9');
    expect(
      screen.getByTestId('cpo-package-brand-name-field')
    ).toBeInTheDocument();
    expect(
      screen.getByTestId('cpo-package-owner-field')
    ).toBeInTheDocument();
    expect(
      screen.getByTestId('master-paket-crud-modal-form-panel')
    ).not.toHaveClass('rounded-xl', 'border', 'bg-card/70', 'p-4');
    expect(
      screen.getByTestId('master-paket-default-packages-scroll')
    ).toHaveClass(
      'overflow-auto',
      'landscape:max-[900px]:!max-h-[calc(100dvh-8rem)]',
      'landscape:max-[900px]:min-h-32'
    );
    expect(apiClient.fetchDefaultPackages).toHaveBeenCalledWith({
      page: 1,
      per_page: 10,
      owner_type: 'vendor',
    });
    fireEvent.click(screen.getByTestId('edit-row-1'));
    expect(
      screen.getByTestId('paket-awal-wizard-cancel-edit')
    ).toHaveClass('bg-secondary');
  });

  it('sorts matching package fields on demand without a default sort', async () => {
    vi.mocked(apiClient.fetchDefaultPackages).mockResolvedValue({
      data: [packages[0]],
      meta: { count: 1, total: 1, last_page: 1 },
    });

    renderMasterPackagePages(
      '/dashboard/company/1/menu/CPO/INPUT_PAKET/master-paket-paket-awal'
    );

    expect(await screen.findByText('Brand halaman pertama')).toBeInTheDocument();
    expect(apiClient.fetchDefaultPackages).toHaveBeenCalledWith({
      page: 1,
      per_page: 10,
      owner_type: 'vendor',
    });

    const brandSortButton = screen.getByRole('button', {
      name: 'Urutkan Nama Brand',
    });
    expect(brandSortButton).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Urutkan Nama Paket' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Urutkan Vendor Paket' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Urutkan Harga (Rp)' })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Urutkan Kategori Paket' })
    ).not.toBeInTheDocument();
    expect(brandSortButton.parentElement).toHaveAttribute('aria-sort', 'none');

    fireEvent.click(
      screen.getByRole('button', { name: 'Urutkan Nama Brand' })
    );
    await waitFor(() => {
      expect(apiClient.fetchDefaultPackages).toHaveBeenLastCalledWith({
        page: 1,
        per_page: 10,
        owner_type: 'vendor',
        sort: 'brand_name',
      });
    });
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Urutkan Nama Brand' }).parentElement
      ).toHaveAttribute('aria-sort', 'ascending');
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Urutkan Nama Brand' })
    );
    await waitFor(() => {
      expect(apiClient.fetchDefaultPackages).toHaveBeenLastCalledWith({
        page: 1,
        per_page: 10,
        owner_type: 'vendor',
        sort: '-brand_name',
      });
    });
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Urutkan Nama Brand' }).parentElement
      ).toHaveAttribute('aria-sort', 'descending');
    });

  });

  it.each([
    ['Nama Paket', 'packet_id'],
    ['Vendor Paket', 'packet_vendor_id'],
    ['Harga (Rp)', 'price'],
  ])('uses the matching API field for %s sorting', async (header, sort) => {
    vi.mocked(apiClient.fetchDefaultPackages).mockResolvedValue({
      data: [packages[0]],
      meta: { count: 1, total: 1, last_page: 1 },
    });

    renderMasterPackagePages(
      '/dashboard/company/1/menu/CPO/INPUT_PAKET/master-paket-paket-awal'
    );

    expect(await screen.findByText('Brand halaman pertama')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: `Urutkan ${header}` })
    );
    await waitFor(() => {
      expect(apiClient.fetchDefaultPackages).toHaveBeenLastCalledWith({
        page: 1,
        per_page: 10,
        owner_type: 'vendor',
        sort,
      });
    });
  });

  it('loads the read-only package view incrementally', async () => {
    vi.mocked(apiClient.fetchDefaultPackages).mockImplementation(
      async (params) => {
        const page = params?.page ?? 1;
        const data = page === 1 ? [packages[0]] : [packages[1]];
        return {
          data,
          meta: { count: data.length, total: packages.length, last_page: 2 },
        };
      }
    );

    renderWithQueryClient(
      <ViewPaketAwalModal
        isOpen
        pageMode
        companies={[company]}
        onClose={() => undefined}
      />
    );

    expect(
      await screen.findByText('Brand halaman pertama')
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('view-paket-awal-modal-pagination-info')
    ).not.toBeInTheDocument();

    scrollToBottom('view-paket-awal-modal-table-scroll');
    expect(
      await screen.findByText('Brand halaman berikutnya')
    ).toBeInTheDocument();
    expect(apiClient.fetchDefaultPackages).toHaveBeenCalledWith({
      page: 2,
      per_page: 10,
      sort: 'brand_name,id',
    });
  });
});
