import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '@/api/client';
import CmoSimulasiOngkirPage from '@/pages/menu/CMO/SIMULASI_ONGKIR/direct';

vi.mock('@/api/client');
vi.mock('@/lib/useMenuCompany', () => ({
  useMenuCompany: () => ({
    company: { id: 21, name: 'PT. Slaras Nusa Foodlab', series: 1 },
    companies: [{ id: 21, name: 'PT. Slaras Nusa Foodlab', series: 1 }],
    loading: false,
    error: null,
  }),
}));

describe('CMO shipment quote simulation', () => {
  beforeEach(() => {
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
    vi.mocked(apiClient.fetchDefaultPackages).mockResolvedValue({
      data: [
        {
          id: 7,
          brand_name: 'Brand Hemat',
          packet_id: 1,
          packet: { id: 1, name: 'Paket Makan' },
          packet_category_id: 1,
          price: 25000,
          weight: 1.5,
        },
        {
          id: 8,
          brand_name: 'Brand Premium',
          packet_id: 2,
          packet: { id: 2, name: 'Paket Premium' },
          packet_category_id: 2,
          price: 50000,
          weight: 2,
        },
      ],
      meta: { count: 2, last_page: 1 },
    });
    vi.mocked(apiClient.fetchExpeditionDeliveryQuotes).mockResolvedValue({
      data: [
        {
          expedition_id: 4,
          expedition_name: 'JNE',
          delivery_fee: 18000,
          estimasi: '1-2',
          matched_scope: 'kabupaten_kota',
          weight: 1.5,
          provinsi_id: 33,
          kabupaten_kota_id: 3322,
        },
      ],
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete (HTMLElement.prototype as { scrollIntoView?: () => void })
      .scrollIntoView;
  });

  it('uses the selected package weight when requesting a quote', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    vi.mocked(apiClient.fetchDefaultPackages).mockImplementation(
      async (params) => ({
        data:
          params?.page === 1
            ? [
                {
                  id: 7,
                  brand_name: 'Brand Hemat',
                  packet_id: 1,
                  packet: { id: 1, name: 'Paket Makan' },
                  packet_category_id: 1,
                  price: 25000,
                  weight: 1.5,
                },
              ]
            : [
                {
                  id: 8,
                  brand_name: 'Brand Premium',
                  packet_id: 2,
                  packet: { id: 2, name: 'Paket Premium' },
                  packet_category_id: 2,
                  price: 50000,
                  weight: 2,
                },
              ],
        meta: { count: 2, last_page: 2 },
      })
    );

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter
          initialEntries={['/dashboard/company/21/menu/CMO/SIMULASI_ONGKIR/direct']}
        >
          <Routes>
            <Route
              path="/dashboard/company/:companyId/menu/CMO/SIMULASI_ONGKIR/direct"
              element={<CmoSimulasiOngkirPage />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    const provinceCombobox = await screen.findByRole('combobox', {
      name: 'Pilih provinsi...',
    });
    expect(provinceCombobox.closest('[role="group"]')).toHaveClass(
      'grid-cols-1',
      'sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]'
    );
    expect(
      screen.getByText(/01 · Pilih provinsi/).closest('[role="group"]')
    ).toBeNull();
    expect(provinceCombobox).toHaveClass('h-9', 'rounded-lg', 'border-input');
    await user.click(provinceCombobox);
    expect(document.querySelector('[data-slot="popover-content"]')).toHaveClass(
      'rounded-lg',
      'border-input',
      'bg-background',
      'shadow-xs'
    );
    const command = document.querySelector('[data-slot="command"]');
    expect(command).toHaveClass(
      'rounded-lg',
      'bg-background',
      'text-foreground',
      '[&_[data-slot=command-input-wrapper]]:border-b',
      '[&_[data-slot=command-input-wrapper]]:border-input'
    );
    await user.click(await screen.findByRole('option', { name: 'Jawa Tengah' }));
    await user.click(
      await screen.findByRole('combobox', {
        name: 'Pilih kabupaten / kota...',
      })
    );
    await user.click(
      await screen.findByRole('option', { name: 'Kabupaten Semarang' })
    );

    const brandCombobox = await screen.findByRole('combobox', {
      name: 'Pilih brand...',
    });
    await waitFor(() =>
      expect(
        screen.getByRole('combobox', { name: 'Pilih brand...' })
      ).toBeEnabled()
    );
    expect(brandCombobox.closest('div.grid')).toHaveClass(
      'grid-cols-1',
      'sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]'
    );
    expect(
      screen
        .getByRole('button', { name: /02 · Pilih brand & paket/ })
        .closest('[class*="sm:grid-cols-"]')
    ).toBeNull();
    await user.click(
      screen.getByRole('combobox', { name: 'Pilih brand...' })
    );
    await screen.findByRole('option', { name: 'Brand Premium' });
    await waitFor(() => {
      expect(apiClient.fetchDefaultPackages).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 2,
          owner_type: 'vendor',
        })
      );
    });
    await user.click(await screen.findByRole('option', { name: 'Brand Hemat' }));
    await user.click(
      screen.getByRole('combobox', { name: 'Pilih paket...' })
    );
    expect(
      await screen.findByRole('option', { name: /Brand Hemat — Paket Makan/ })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('option', { name: /Brand Premium/ })
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole('option', { name: /Brand Hemat — Paket Makan/ })
    );
    await user.click(screen.getByTestId('shipping-quote-submit'));

    await screen.findByText('JNE');
    await screen.findByRole('dialog', { name: 'Hasil simulasi' });
    await user.click(screen.getByLabelText('Tutup hasil simulasi'));
    await user.click(screen.getByRole('button', { name: 'Lihat hasil simulasi' }));
    await screen.findByRole('dialog', { name: 'Hasil simulasi' });
    await waitFor(() => {
      expect(apiClient.fetchExpeditionDeliveryQuotes).toHaveBeenCalledWith({
        provinsi_id: 33,
        kabupaten_kota_id: 3322,
        default_package_id: 7,
        weight: 1.5,
        company_owner_id: 21,
      });
    });
    expect(apiClient.fetchDefaultPackages).toHaveBeenCalledWith(
      expect.objectContaining({
        company_owner_id: 21,
        owner_type: 'vendor',
      })
    );
  });

  it('requires a destination before requesting a quote', async () => {
    render(
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: { queries: { retry: false } },
          })
        }
      >
        <MemoryRouter
          initialEntries={['/dashboard/company/21/menu/CMO/SIMULASI_ONGKIR/direct']}
        >
          <Routes>
            <Route
              path="/dashboard/company/:companyId/menu/CMO/SIMULASI_ONGKIR/direct"
              element={<CmoSimulasiOngkirPage />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByTestId('shipping-quote-submit'));

    expect(
      await screen.findByText('Provinsi tujuan wajib dipilih.')
    ).toBeInTheDocument();
    expect(apiClient.fetchExpeditionDeliveryQuotes).not.toHaveBeenCalled();
  });

  it('supports manual weight as an alternative to selecting a package', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter
          initialEntries={['/dashboard/company/21/menu/CMO/SIMULASI_ONGKIR/direct']}
        >
          <Routes>
            <Route
              path="/dashboard/company/:companyId/menu/CMO/SIMULASI_ONGKIR/direct"
              element={<CmoSimulasiOngkirPage />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await user.click(
      await screen.findByRole('combobox', { name: 'Pilih provinsi...' })
    );
    await user.click(await screen.findByRole('option', { name: 'Jawa Tengah' }));
    await user.click(
      await screen.findByRole('combobox', {
        name: 'Pilih kabupaten / kota...',
      })
    );
    await user.click(
      await screen.findByRole('option', { name: 'Kabupaten Semarang' })
    );
    await waitFor(() =>
      expect(
        screen.getByRole('combobox', { name: 'Pilih brand...' })
      ).toBeEnabled()
    );
    await user.click(
      screen.getByRole('combobox', { name: 'Pilih brand...' })
    );
    await user.click(await screen.findByRole('option', { name: 'Brand Hemat' }));
    await user.click(
      screen.getByRole('combobox', { name: 'Pilih paket...' })
    );
    await user.click(
      await screen.findByRole('option', { name: /Brand Hemat — Paket Makan/ })
    );

    const packageAccordion = screen.getByRole('button', {
      name: /02 · Pilih brand & paket/,
    });
    expect(packageAccordion).toHaveClass(
      'text-xs',
      'font-bold',
      'uppercase',
      'tracking-wide',
      'text-primary'
    );
    expect(
      packageAccordion.closest('[data-slot="accordion-item"]')
    ).toHaveClass('border-0');
    expect(
      packageAccordion.closest('[data-slot="accordion-item"]')
    ).not.toHaveClass('rounded-lg', 'border-input', 'bg-background');
    expect(screen.queryByText('Muat brand lainnya')).not.toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: /03 · Pilih berat kiriman/ })
    );
    expect(
      screen.queryByRole('combobox', { name: 'Brand Hemat' })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('combobox', { name: 'Brand Hemat — Paket Makan' })
    ).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Berat kiriman (kg)'), '3,25');
    await user.click(screen.getByTestId('shipping-quote-submit'));

    await screen.findByText('JNE');
    await waitFor(() => {
      expect(apiClient.fetchExpeditionDeliveryQuotes).toHaveBeenCalledWith({
        provinsi_id: 33,
        kabupaten_kota_id: 3322,
        default_package_id: null,
        weight: 3.25,
        company_owner_id: 21,
      });
    });
  });
});
