import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '@/api/client';
import { PublicContractSignPage } from '@/pages/PublicContractSignPage';

vi.mock('@/api/client');

const sampleContract: apiClient.PublicContractDetail = {
  id: 88,
  contract_code: 'KTR-JB-BD-000088',
  contract_number: 'KTR-JB-BD-000088',
  payment_packet_id: 12,
  is_signed: false,
  signed_at: null,
  signing_path: '/contracts/88/sign?token=abc123',
  signature_url: null,
  company_name: 'PT. Slaras Nusa Foodlab',
  vendor_name: 'Vendor Utama',
  brand_name: 'Brand Kopi Nusantara',
  packet_name: 'Paket Reguler Outlet',
  payment_type: 'DP',
  expedition_name: 'JNE Trucking',
  customer: {
    name: 'Dewi Lestari',
    nik: '3273010101990009',
    email: 'dewi@example.com',
    phone_number: '081234567890',
    send_address: 'Jl. Dago No. 50',
    kelurahan: 'Dago',
    kecamatan: 'Coblong',
    kabupaten_kota: 'Kota Bandung',
    provinsi: 'Jawa Barat',
  },
  invoice: {
    order_id: 'INV-CMO-12-XYZ999',
    gross_amount: 5125000,
    default_package_price: 5000000,
    additional_items_total: 100000,
    expedition_delivery_fee: 25000,
    payment_status: 'paid',
    paid_at: '2026-12-01T07:05:00.000Z',
  },
};

function renderSignPage(initialEntry = '/contracts/88/sign?token=abc123') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/contracts/:contractId/sign"
          element={<PublicContractSignPage />}
        />
      </Routes>
    </MemoryRouter>
  );
}

describe('PublicContractSignPage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    HTMLCanvasElement.prototype.getContext = vi.fn(
      () =>
        ({
          fillStyle: '',
          strokeStyle: '',
          lineWidth: 0,
          lineCap: 'round',
          lineJoin: 'round',
          fillRect: vi.fn(),
          beginPath: vi.fn(),
          moveTo: vi.fn(),
          lineTo: vi.fn(),
          stroke: vi.fn(),
        }) as unknown as CanvasRenderingContext2D
    ) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.toDataURL = vi.fn(
      () =>
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFElEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC'
    );
  });

  it('renders Bahasa Indonesia Surat Kontrak, accepts drawn signature, and updates signed state', async () => {
    vi.mocked(apiClient.fetchPublicContract).mockResolvedValue({
      data: sampleContract,
    });
    vi.mocked(apiClient.signPublicContract).mockResolvedValue({
      data: {
        ...sampleContract,
        is_signed: true,
        signed_at: '2026-12-01T07:20:00.000Z',
        signature_url: '/storage/contracts/88/signature-test.png',
      },
    });

    renderSignPage();

    expect(
      await screen.findByTestId('public-contract-sign-page')
    ).toBeInTheDocument();
    expect(screen.getByTestId('public-contract-number')).toHaveTextContent(
      'KTR-JB-BD-000088'
    );
    expect(
      screen.getByTestId('public-contract-document-body')
    ).toHaveTextContent('Pasal 1 — Objek Perjanjian');
    expect(
      screen.getByTestId('public-contract-document-body')
    ).toHaveTextContent('Dewi Lestari');

    // Submit blocked if agreement checkbox or canvas signature missing
    fireEvent.click(screen.getByTestId('public-contract-submit-btn'));
    expect(
      await screen.findByTestId('public-contract-submit-error')
    ).toHaveTextContent('centang persetujuan');

    fireEvent.click(screen.getByTestId('public-contract-agree-checkbox'));
    fireEvent.click(screen.getByTestId('public-contract-submit-btn'));
    expect(
      await screen.findByTestId('public-contract-submit-error')
    ).toHaveTextContent('gambar tanda tangan');

    // Draw on black-and-white signature box
    const canvas = screen.getByTestId('public-contract-signature-canvas');
    fireEvent.mouseDown(canvas, { clientX: 20, clientY: 20 });
    fireEvent.mouseMove(canvas, { clientX: 80, clientY: 60 });
    fireEvent.mouseUp(canvas);

    fireEvent.click(screen.getByTestId('public-contract-submit-btn'));

    await waitFor(() => {
      expect(apiClient.signPublicContract).toHaveBeenCalledWith(
        88,
        'abc123',
        expect.stringMatching(/^data:image\/png;base64,/)
      );
    });

    expect(
      await screen.findByTestId('public-contract-signed-summary')
    ).toBeInTheDocument();
    expect(screen.getByTestId('public-contract-status-badge')).toHaveTextContent(
      'Sudah Ditandatangani'
    );
    expect(
      screen.getByTestId('public-contract-signature-image')
    ).toHaveAttribute('src', '/storage/contracts/88/signature-test.png');
  });

  it('shows error state when signing link token is invalid', async () => {
    vi.mocked(apiClient.fetchPublicContract).mockRejectedValue(
      new Error('Failed to fetch public contract: 403 - Tautan kontrak tidak valid')
    );

    renderSignPage('/contracts/88/sign?token=badtoken');

    expect(
      await screen.findByTestId('public-contract-error')
    ).toHaveTextContent('403');
  });
});
