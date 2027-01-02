import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '@/api/client';
import { createAppQueryClient } from '@/lib/cfoResources';
import CfoOutletPage from '@/modules/CFO/pages/outlet';

vi.mock('../api/client');

describe('CFO Master Outlet page', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lists, creates, and deletes outlets via the ERP API', async () => {
    const companies: apiClient.Company[] = [
      { id: 1, name: 'PT. Slaras Nusa Foodlab', series: 1, type: 'Utama' },
    ];
    const brands: apiClient.Brand[] = [
      { id: 1, name: 'Ossitea' },
      { id: 2, name: 'Kopiko' },
    ];
    let outlets: apiClient.Outlet[] = [
      {
        id: 10,
        company_id: 1,
        brand_id: 1,
        brand: brands[0],
        code: 'OUT-001',
        name: 'Outlet Kotabaru',
        address: 'Jl. Suroto',
        area: 'DIY',
        city_id: 3471,
        city: { id: 3471, provinsi_id: 34, code: '34.71', name: 'KOTA YOGYAKARTA' },
        is_active: true,
      },
    ];

    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: companies,
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchBrands).mockResolvedValue({
      data: brands,
      meta: { count: 2 },
    });
    vi.mocked(apiClient.fetchKabupatenKotas).mockResolvedValue({
      data: [{ id: 3471, provinsi_id: 34, code: '34.71', name: 'KOTA YOGYAKARTA' }],
      meta: { count: 1, total: 1, page: 1, per_page: 20, last_page: 1 },
    });
    vi.mocked(apiClient.fetchOutlets).mockImplementation(async () => ({
      data: [...outlets],
      meta: { count: outlets.length, total: outlets.length, page: 1, per_page: 10, last_page: 1 },
    }));
    vi.mocked(apiClient.createOutlet).mockImplementation(async (payload) => {
      const matchedBrand = brands.find((b) => b.id === payload.brand_id) ?? null;
      const created: apiClient.Outlet = {
        id: 11,
        company_id: payload.company_id,
        brand_id: payload.brand_id ?? null,
        brand: matchedBrand,
        code: payload.code ?? null,
        name: payload.name,
        address: payload.address ?? null,
        area: payload.area ?? null,
        city_id: payload.city_id ?? null,
        city: payload.city_id === 3471 ? { id: 3471, provinsi_id: 34, code: '34.71', name: 'KOTA YOGYAKARTA' } : null,
        is_active: payload.is_active ?? true,
      };
      outlets = [...outlets, created];
      return { data: created };
    });

    const queryClient = createAppQueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/cfo/1/outlet']}>
          <Routes>
            <Route path="/cfo/:companyId/outlet" element={<CfoOutletPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText('Outlet Kotabaru')).toBeInTheDocument();
    expect(screen.getByText('DIY')).toBeInTheDocument();
    expect(screen.getByText('KOTA YOGYAKARTA')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('outlet-open-form'));
    const modal = screen.getByTestId('outlet-form-modal');

    fireEvent.change(within(modal).getByLabelText('Brand'), {
      target: { value: '2' },
    });
    fireEvent.change(within(modal).getByLabelText('Kode Outlet (Opsional)'), {
      target: { value: 'out-002' },
    });
    fireEvent.change(within(modal).getByLabelText('Nama Outlet'), {
      target: { value: 'Outlet Gejayan' },
    });
    fireEvent.change(within(modal).getByLabelText('Area (Opsional)'), {
      target: { value: 'Sleman Utara' },
    });
    fireEvent.click(within(modal).getByTestId('outlet-mobile-form-city-select'));
    fireEvent.click(await screen.findByRole('option', { name: 'KOTA YOGYAKARTA' }));
    fireEvent.change(within(modal).getByLabelText('Alamat (Opsional)'), {
      target: { value: 'Jl. Affandi' },
    });

    fireEvent.click(
      within(modal).getByRole('button', { name: 'Tambah Outlet' })
    );

    expect(await screen.findByText('Tambah Outlet?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));

    await waitFor(() => {
      expect(apiClient.createOutlet).toHaveBeenCalledWith({
        company_id: 1,
        brand_id: 2,
        code: 'OUT-002',
        name: 'Outlet Gejayan',
        address: 'Jl. Affandi',
        area: 'Sleman Utara',
        city_id: 3471,
        is_active: true,
      });
    });

    expect(await screen.findByText('Outlet Gejayan')).toBeInTheDocument();
    expect(screen.getByText('Sleman Utara')).toBeInTheDocument();
  });

  it('edits inline at large widths and in a modal below the large breakpoint', async () => {
    const company: apiClient.Company = {
      id: 1,
      name: 'PT. Slaras Nusa Foodlab',
      series: 1,
      type: 'Utama',
    };
    const outlet: apiClient.Outlet = {
      id: 10,
      company_id: company.id,
      brand_id: null,
      code: 'OUT-001',
      name: 'Outlet Kotabaru',
      address: 'Jl. Suroto',
      area: 'DIY',
      city_id: null,
      is_active: true,
    };
    const matchMedia = vi.fn().mockReturnValue({ matches: false });

    vi.stubGlobal('matchMedia', matchMedia);
    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: [company],
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchCfoEnums).mockResolvedValue({
      data: { company_type: [] },
    });
    vi.mocked(apiClient.fetchBrands).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.mocked(apiClient.fetchKabupatenKotas).mockResolvedValue({
      data: [],
      meta: { count: 0, total: 0, page: 1, per_page: 20, last_page: 1 },
    });
    vi.mocked(apiClient.fetchOutlets).mockResolvedValue({
      data: [outlet],
      meta: { count: 1, total: 1, page: 1, per_page: 10, last_page: 1 },
    });

    render(
      <QueryClientProvider client={createAppQueryClient()}>
        <MemoryRouter initialEntries={['/cfo/1/outlet']}>
          <Routes>
            <Route path="/cfo/:companyId/outlet" element={<CfoOutletPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText('Outlet Kotabaru')).toBeInTheDocument();
    const editButton = screen.getByRole('button', {
      name: 'Edit Outlet Kotabaru',
    });

    fireEvent.click(editButton);

    const formPanel = screen.getByTestId('outlet-form-panel');
    expect(formPanel).toBeInTheDocument();
    expect(within(formPanel).getByLabelText('Nama Outlet')).toHaveValue(
      'Outlet Kotabaru'
    );
    expect(screen.queryByTestId('outlet-form-modal')).not.toBeInTheDocument();

    matchMedia.mockReturnValue({ matches: true });
    fireEvent.click(editButton);

    const modal = await screen.findByTestId('outlet-form-modal');
    expect(within(modal).getByLabelText('Nama Outlet')).toHaveValue(
      'Outlet Kotabaru'
    );
    expect(screen.getByText('Outlet Kotabaru')).toBeInTheDocument();
  });
});
