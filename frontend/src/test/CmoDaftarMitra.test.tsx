import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Mitra } from '@/api/client';
import * as apiClient from '@/api/client';
import CmoDaftarMitraPage from '@/modules/CMO/pages/daftar_mitra';

vi.mock('@/api/client');

function createMitra(id: number, name: string, paymentType: 'Pelunasan' | 'Langsung Lunas'): Mitra {
  return {
    id,
    company_owner_id: 1,
    payment_packet_id: 100 + id,
    default_package_id: 10,
    payment_packet_invoice_id: 200 + id,
    payment_packet_contract_id: 300 + id,
    mitra_code: `MTR-JB-BD-00000${id}`,
    payment_type: paymentType,
    is_reorder: id % 2 === 0,
    nik: `327301010190000${id}`,
    name,
    jenis_kelamin: 'Perempuan',
    email: `mitra${id}@example.com`,
    phone_number: `08123456780${id}`,
    wa_number: `08123456780${id}`,
    send_address: `Jl. Dago No. ${id}, Bandung`,
    provinsi_id: 1,
    kabupaten_kota_id: 1,
    kecamatan_id: 1,
    kelurahan_id: 1,
    latitude_longitude: '-6.890210, 107.613410',
    paid_at: '2026-12-15T04:00:00Z',
    contract_signed_at: '2026-12-15T05:00:00Z',
    default_package: {
      id: 10,
      company_owner_id: 1,
      packet_category_id: 1,
      packet_id: 1,
      brand_name: 'Brand Kopi Nusantara',
      price: 15000000,
    },
    payment_packet_invoice: {
      id: 200 + id,
      order_id: `INV-CMO-000${id}`,
      company_owner_id: 1,
      payment_packet_id: 100 + id,
      default_package_id: 10,
      default_package_name: 'Brand Kopi Nusantara',
      default_package_price: 15000000,
      additional_items_total: 0,
      expedition_delivery_fee: 0,
      payment_status: 'paid',
      gross_amount: 15000000,
    },
    payment_packet_contract: {
      id: 300 + id,
      payment_packet_id: 100 + id,
      contract_code: `KTR-JB-BD-00000${id}`,
      is_signed: true,
      signing_path: `/contracts/${300 + id}/sign?token=test`,
    },
  };
}

function renderMitraPage(initialPath = '/cmo/1/daftar_mitra') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route
            path="/cmo/:companyId/daftar_mitra"
            element={<CmoDaftarMitraPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('CmoDaftarMitraPage', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('loads mitras, filters by payment type, edits via confirmation dialog, and soft-deletes', async () => {
    const mitra1 = createMitra(1, 'Dewi Lestari', 'Pelunasan');
    const mitra2 = createMitra(2, 'Hendra Kusuma', 'Langsung Lunas');

    vi.mocked(apiClient.fetchMitras).mockImplementation(async (params) => {
      const list =
        params?.payment_type === 'Pelunasan'
          ? [mitra1]
          : params?.payment_type === 'Langsung Lunas'
            ? [mitra2]
            : [mitra1, mitra2];
      return {
        data: list,
        meta: { count: list.length, page: 1, per_page: 25, last_page: 1 },
      };
    });
    vi.mocked(apiClient.patchMitra).mockResolvedValue({
      data: { ...mitra1, name: 'Dewi Lestari Updated' },
    });
    vi.mocked(apiClient.deleteMitra).mockResolvedValue({
      message: 'Mitra deleted successfully.',
    });

    renderMitraPage();

    expect(await screen.findByText('Dewi Lestari')).toBeInTheDocument();
    expect(screen.getByText('Hendra Kusuma')).toBeInTheDocument();
    expect(screen.getByText('MTR-JB-BD-000001')).toBeInTheDocument();
    expect(screen.getByText('INV-CMO-0001')).toBeInTheDocument();

    // Filter by Pelunasan
    fireEvent.click(screen.getByRole('button', { name: 'Pelunasan' }));
    await waitFor(() => {
      expect(apiClient.fetchMitras).toHaveBeenCalledWith(
        expect.objectContaining({
          company_owner_id: 1,
          payment_type: 'Pelunasan',
        })
      );
    });

    // Open edit modal for Dewi Lestari -> only Nama Mitra, No. HP, No. WhatsApp are editable
    fireEvent.click(await screen.findByRole('button', { name: 'Edit mitra Dewi Lestari' }));
    const nameInput = await screen.findByLabelText('Nama Mitra');
    const phoneInput = screen.getByLabelText('No. HP');
    const waInput = screen.getByLabelText('No. WhatsApp');
    expect(screen.queryByLabelText('NIK (16 Digit)')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Alamat Pengiriman')).not.toBeInTheDocument();

    fireEvent.change(nameInput, { target: { value: 'Dewi Lestari Updated' } });
    fireEvent.change(phoneInput, { target: { value: '081999000111' } });
    fireEvent.change(waInput, { target: { value: '081999000222' } });
    fireEvent.click(screen.getByRole('button', { name: 'Perbarui Mitra' }));

    expect(await screen.findByText('Konfirmasi Perbarui Mitra')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ya, Perbarui' }));

    await waitFor(() => {
      expect(apiClient.patchMitra).toHaveBeenCalledWith(1, {
        name: 'Dewi Lestari Updated',
        phone_number: '081999000111',
        wa_number: '081999000222',
      });
    });

    // Delete mitra -> confirm
    fireEvent.click(screen.getByRole('button', { name: 'Hapus mitra Dewi Lestari' }));
    expect(await screen.findByText('Konfirmasi Hapus Mitra')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ya, Hapus' }));

    await waitFor(() => {
      expect(apiClient.deleteMitra).toHaveBeenCalledWith(1);
    });
  });
});
