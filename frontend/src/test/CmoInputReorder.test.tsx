import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '@/api/client';
import { CmoInputReorderWorkspace } from '@/modules/CMO/pages/input_reorder/InputReorderWorkspace';
import CmoInputReorderPage from '@/modules/CMO/pages/input_reorder';

vi.mock('@/api/client');

const companies: apiClient.Company[] = [
  { id: 21, name: 'PT. Slaras Nusa Foodlab', series: 1 },
];

const defaultPackages: apiClient.DefaultPackage[] = [
  {
    id: 101,
    company_owner_id: 21,
    brand_name: 'Brand A',
    packet_vendor_id: 5,
    packet_category_id: 1,
    packet_id: 10,
    price: 5000000,
    weight: 25,
    packet: { id: 10, name: 'Paket Hemat A' },
    ingredients: [
      {
        id: 1,
        default_package_id: 101,
        item_id: 201,
        price: 150000,
      },
      {
        id: 2,
        default_package_id: 101,
        item_id: 202,
        price: 40000,
      },
    ],
  },
  {
    id: 102,
    company_owner_id: 21,
    brand_name: 'Brand B',
    packet_vendor_id: 5,
    packet_category_id: 1,
    packet_id: 11,
    price: 6000000,
    weight: 30,
    packet: { id: 11, name: 'Paket Matcha B' },
    ingredients: [
      {
        id: 3,
        default_package_id: 102,
        item_id: 204,
        price: 75000,
      },
    ],
  },
];

const mitrasList: apiClient.Mitra[] = [
  {
    id: 501,
    company_owner_id: 21,
    payment_packet_id: 10,
    default_package_id: 101,
    mitra_code: 'MTR-32-73-000001',
    payment_type: 'Langsung Lunas',
    is_reorder: false,
    nik: '3273010101900001',
    name: 'Siti Mitra',
    jenis_kelamin: 'Perempuan',
    email: 'siti@example.com',
    phone_number: '081234567890',
    wa_number: '081234567890',
    send_address: 'Jl. Dago No. 12',
    provinsi_id: 32,
    kabupaten_kota_id: 3273,
    kecamatan_id: 327301,
    kelurahan_id: 3273011001,
    latitude_longitude: '-6.900000, 107.610000',
    default_package: defaultPackages[0],
    provinsi: { id: 32, code: '32', name: 'JAWA BARAT' },
    kabupaten_kota: {
      id: 3273,
      provinsi_id: 32,
      code: '32.73',
      name: 'KOTA BANDUNG',
    },
    kecamatan: {
      id: 327301,
      kabupaten_kota_id: 3273,
      code: '32.73.01',
      name: 'SUKASARI',
    },
    kelurahan: {
      id: 3273011001,
      kecamatan_id: 327301,
      code: '32.73.01.1001',
      name: 'GEGERKALONG',
    },
  },
  {
    id: 502,
    company_owner_id: 21,
    payment_packet_id: 12,
    default_package_id: 102,
    mitra_code: 'MTR-32-73-000002',
    payment_type: 'Langsung Lunas',
    is_reorder: false,
    nik: '3273010101900002',
    name: 'Budi Mitra',
    jenis_kelamin: 'Laki-laki',
    email: 'budi@example.com',
    phone_number: '081299990000',
    wa_number: '081299990000',
    send_address: 'Jl. Riau No. 45',
    provinsi_id: 32,
    kabupaten_kota_id: 3273,
    kecamatan_id: 327301,
    kelurahan_id: 3273011001,
    latitude_longitude: '-6.910000, 107.620000',
    default_package: defaultPackages[1],
    provinsi: { id: 32, code: '32', name: 'JAWA BARAT' },
    kabupaten_kota: {
      id: 3273,
      provinsi_id: 32,
      code: '32.73',
      name: 'KOTA BANDUNG',
    },
    kecamatan: {
      id: 327301,
      kabupaten_kota_id: 3273,
      code: '32.73.01',
      name: 'SUKASARI',
    },
    kelurahan: {
      id: 3273011001,
      kecamatan_id: 327301,
      code: '32.73.01.1001',
      name: 'GEGERKALONG',
    },
  },
];

const expeditions: apiClient.Expedition[] = [
  { id: 301, company_owner_id: 21, name: 'JNE Cargo', delivery_fee: 25000 },
  { id: 302, company_owner_id: 21, name: 'SiCepat Kargo', delivery_fee: 30000 },
];

const ownerItems: apiClient.Item[] = [
  {
    id: 201,
    company_owner_id: 21,
    company_id: 21,
    code: 'BHN-01',
    name: 'Tepung Premix',
    type: 'Bahan',
    weight: 2.5,
  },
  {
    id: 202,
    company_owner_id: 21,
    company_id: 21,
    code: 'BHN-02',
    name: 'Saus Signature',
    type: 'Bahan',
    weight: 1.5,
  },
  {
    id: 203,
    company_owner_id: 21,
    company_id: 21,
    code: 'KLP-01',
    name: 'Blender Lab',
    type: 'Sarpras',
    weight: 3.0,
  },
  {
    id: 204,
    company_owner_id: 21,
    company_id: 21,
    code: 'BHN-03',
    name: 'Bubuk Matcha',
    type: 'Bahan',
    weight: 1.0,
  },
];

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

function renderPage() {
  const qc = createQueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <CmoInputReorderWorkspace company={companies[0]} />
    </QueryClientProvider>
  );
}

function LegacyReorderDestination() {
  const location = useLocation();
  return (
    <output data-testid="legacy-reorder-destination">
      {location.pathname}
      {location.search}
    </output>
  );
}

describe('CMO Input Reorder Single-Screen CRUD Page', () => {
  let reorderPacketsStore: apiClient.PaymentPacket[];

  beforeEach(() => {
    vi.clearAllMocks();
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

    reorderPacketsStore = [
      {
        id: 11,
        company_owner_id: 21,
        default_package_id: 101,
        expedition_id: 301,
        payment_type: 'Langsung Lunas',
        is_reorder: true,
        nik: '3273010101900001',
        name: 'Siti Mitra',
        jenis_kelamin: 'Perempuan',
        email: 'siti@example.com',
        phone_number: '081234567890',
        wa_number: '081234567890',
        send_address: 'Jl. Dago No. 12',
        provinsi_id: 32,
        kabupaten_kota_id: 3273,
        kecamatan_id: 327301,
        kelurahan_id: 3273011001,
        default_package: defaultPackages[0],
        expedition: expeditions[0],
        items: [
          {
            id: 901,
            payment_packet_id: 11,
            item_id: 201,
            is_addition: true,
            quantity: 2,
            price: 150000,
            total: 300000,
            item: ownerItems[0],
          },
        ],
        invoices: [
          {
            id: 801,
            order_id: 'INV-REORDER-EXISTING',
            company_owner_id: 21,
            payment_packet_id: 11,
            default_package_id: 101,
            default_package_name: 'Paket Hemat A',
            default_package_price: 0,
            additional_items_total: 300000,
            expedition_delivery_fee: 45000,
            payment_status: 'paid',
            gross_amount: 345000,
            bank: 'mandiri',
            va_number: '70012 - 1234567890',
          },
        ],
      },
    ];

    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: companies,
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchDefaultPackages).mockResolvedValue({
      data: defaultPackages,
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchExpeditions).mockResolvedValue({
      data: expeditions,
      meta: { count: 2 },
    });
    vi.mocked(apiClient.fetchItems).mockResolvedValue({
      data: ownerItems,
      meta: { count: 2 },
    });
    vi.mocked(apiClient.fetchItemPackets).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.mocked(apiClient.fetchIngredients).mockResolvedValue({
      data: [
        ...(defaultPackages[0].ingredients ?? []),
        ...(defaultPackages[1].ingredients ?? []),
      ],
      meta: { count: 3 },
    });
    vi.mocked(apiClient.fetchMitras).mockResolvedValue({
      data: mitrasList,
      meta: { count: 1, page: 1, per_page: 10, last_page: 1 },
    });
    vi.mocked(apiClient.fetchPaymentPackets).mockImplementation(async () => ({
      data: reorderPacketsStore,
      meta: {
        count: reorderPacketsStore.length,
        page: 1,
        per_page: 10,
        last_page: 1,
      },
    }));
    vi.mocked(apiClient.fetchExpeditionDeliveryQuotes).mockImplementation(
      async (params) => {
        const weight = Number(params.weight ?? 0);
        const jneFee = weight > 5 ? 55000 : 25000;
        const sicepatFee = weight > 5 ? 48000 : 30000;
        return {
          data: [
            {
              expedition_id: 301,
              expedition_name: 'JNE Cargo',
              delivery_fee: jneFee,
              estimasi: '2-3',
              expedition_delivery_fee_id: 1,
              matched_scope: 'kabupaten_kota',
              weight,
              provinsi_id: params.provinsi_id,
              kabupaten_kota_id: params.kabupaten_kota_id ?? null,
            },
            {
              expedition_id: 302,
              expedition_name: 'SiCepat Kargo',
              delivery_fee: sicepatFee,
              estimasi: '1-2',
              expedition_delivery_fee_id: 2,
              matched_scope: 'kabupaten_kota',
              weight,
              provinsi_id: params.provinsi_id,
              kabupaten_kota_id: params.kabupaten_kota_id ?? null,
            },
          ],
        };
      }
    );
    vi.mocked(apiClient.createPaymentPacket).mockImplementation(
      async (payload) => {
        const created: apiClient.PaymentPacket = {
          id: 12,
          company_owner_id: payload.company_owner_id ?? 21,
          default_package_id: payload.default_package_id,
          expedition_id: payload.expedition_id ?? null,
          payment_type: payload.payment_type,
          is_reorder: Boolean(payload.is_reorder),
          nik: payload.nik,
          name: payload.name,
          jenis_kelamin: payload.jenis_kelamin,
          email: payload.email ?? null,
          phone_number: payload.phone_number,
          wa_number: payload.wa_number ?? null,
          send_address: payload.send_address,
          provinsi_id: payload.provinsi_id,
          kabupaten_kota_id: payload.kabupaten_kota_id,
          kecamatan_id: payload.kecamatan_id,
          kelurahan_id: payload.kelurahan_id,
          default_package: defaultPackages[0],
          expedition:
            expeditions.find((e) => e.id === payload.expedition_id) ?? null,
          items: [],
          invoices: [],
        };
        reorderPacketsStore = [created, ...reorderPacketsStore];
        return { data: created };
      }
    );
    vi.mocked(apiClient.updatePaymentPacket).mockImplementation(
      async (id, payload) => {
        let updatedPacket!: apiClient.PaymentPacket;
        reorderPacketsStore = reorderPacketsStore.map((pkt) => {
          if (pkt.id !== id) return pkt;
          updatedPacket = {
            ...pkt,
            ...payload,
            company_owner_id: payload.company_owner_id ?? pkt.company_owner_id,
            expedition:
              expeditions.find((e) => e.id === payload.expedition_id) ??
              pkt.expedition,
          };
          return updatedPacket;
        });
        return { data: updatedPacket };
      }
    );
    vi.mocked(apiClient.syncPaymentPacketItems).mockImplementation(
      async (packetId, rows) => {
        let updatedPacket!: apiClient.PaymentPacket;
        reorderPacketsStore = reorderPacketsStore.map((pkt) => {
          if (pkt.id !== packetId) return pkt;
          const mappedItems: apiClient.PaymentPacketItem[] = rows.map(
            (r, idx) => ({
              id: 950 + idx,
              payment_packet_id: packetId,
              item_id: r.item_id,
              is_addition: r.is_addition,
              quantity: r.quantity,
              price: r.price,
              total: r.quantity * r.price,
              item: ownerItems.find((i) => i.id === r.item_id) ?? null,
            })
          );
          updatedPacket = { ...pkt, items: mappedItems };
          return updatedPacket;
        });
        return { data: updatedPacket };
      }
    );
    vi.mocked(apiClient.generatePaymentPacketInvoice).mockImplementation(
      async (packetId) => {
        const packet = reorderPacketsStore.find((p) => p.id === packetId)!;
        const itemsTotal = (packet.items ?? []).reduce(
          (sum, line) => sum + Number(line.total ?? 0),
          0
        );
        const totalWeight = (packet.items ?? []).reduce(
          (sum, line) =>
            sum + Number(line.quantity) * Number(line.item?.weight ?? 0),
          0
        );
        const deliveryFee = totalWeight > 5 ? 48000 : 25000;
        const invoice: apiClient.PaymentPacketInvoice = {
          id: 812,
          order_id: `INV-REORDER-${packetId}`,
          company_owner_id: 21,
          payment_packet_id: packetId,
          default_package_id: packet.default_package_id,
          default_package_name: 'Paket Hemat A',
          default_package_price: 0,
          additional_items_total: itemsTotal,
          expedition_delivery_fee: deliveryFee,
          payment_status: 'pending',
          gross_amount: itemsTotal + deliveryFee,
          bank: 'mandiri',
          va_number: '70012 - 9988776655',
          expires_at: new Date(Date.now() + 600_000).toISOString(),
        };
        reorderPacketsStore = reorderPacketsStore.map((pkt) =>
          pkt.id === packetId ? { ...pkt, invoices: [invoice] } : pkt
        );
        return { data: invoice };
      }
    );
    vi.mocked(apiClient.deletePaymentPacket).mockImplementation(async (id) => {
      reorderPacketsStore = reorderPacketsStore.filter((p) => p.id !== id);
      return { message: 'Payment packet deleted successfully.' };
    });
  });

  it('renders compact reorder columns and icon-only row actions', async () => {
    renderPage();

    const tablePanel = screen.getByTestId('input-reorder-table-panel');
    await within(tablePanel).findByText('Siti Mitra');

    expect(
      within(tablePanel)
        .getAllByRole('columnheader')
        .map((header) => header.textContent?.trim())
    ).toEqual([
      'No',
      'Name - Brand',
      'Item',
      'Ekspedisi',
      'Invoice',
      'Status',
      'Aksi',
    ]);

    const row = within(tablePanel).getByRole('row', { name: /Siti Mitra/ });
    expect(row).toHaveTextContent('Brand A');
    expect(row).not.toHaveTextContent('3273010101900001');
    expect(row).toHaveTextContent('1 item (5 kg)');
    expect(row).toHaveTextContent('JNE Cargo');
    expect(row).not.toHaveTextContent(/Rp\s*45\.000/);
    expect(row).toHaveTextContent('345.000');
    expect(row).toHaveTextContent('Paid (Lunas)');

    for (const [testId, accessibleName] of [
      ['reorder-detail-row-11', 'Detail Siti Mitra'],
      ['reorder-invoice-row-11', 'Invoice Siti Mitra'],
      ['reorder-edit-row-11', 'Ubah Siti Mitra'],
      ['reorder-delete-row-11', 'Hapus Siti Mitra'],
    ]) {
      const action = within(row).getByTestId(testId);
      expect(action).toHaveAccessibleName(accessibleName);
      expect(action).not.toHaveTextContent(/\S/);
    }
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete (HTMLElement.prototype as { scrollIntoView?: () => void })
      .scrollIntoView;
  });

  it('redirects the former reorder route to the reorder tab', () => {
    render(
      <MemoryRouter initialEntries={['/cmo/21/input_reorder']}>
        <Routes>
          <Route
            path="/cmo/:companyId/input_reorder"
            element={<CmoInputReorderPage />}
          />
          <Route
            path="/cmo/:companyId/paket_usaha"
            element={<LegacyReorderDestination />}
          />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByTestId('legacy-reorder-destination')).toHaveTextContent(
      '/cmo/21/paket_usaha?workspace=reorder'
    );
  });

  it('submits a reorder when no additional items are selected', async () => {
    renderPage();

    await screen.findByText('Siti Mitra');
    expect(screen.getByTestId('reorder-wizard-step-badge')).toHaveTextContent(
      'Screen 1/3'
    );
    expect(
      screen.queryByTestId('reorder-wizard-stepper')
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('reorder-wizard-next-1')).toHaveTextContent(
      'Lanjut'
    );
    fireEvent.click(screen.getByTestId('reorder-wizard-next-1'));
    expect(await screen.findByTestId('input-reorder-error')).toHaveTextContent(
      'Pilih nama brand dan Mitra terlebih dahulu.'
    );
    fireEvent.click(await screen.findByTestId('reorder-brand-option-brand-a'));
    expect(screen.queryByText('Semua Brand')).not.toBeInTheDocument();
    const mitraTrigger = await screen.findByRole('combobox');
    fireEvent.click(mitraTrigger);
    fireEvent.click(
      await screen.findByRole('option', {
        name: /Siti Mitra \(MTR-32-73-000001\)/,
      })
    );

    await screen.findByTestId('reorder-selected-mitra-summary');
    fireEvent.click(screen.getByTestId('reorder-wizard-next-1'));
    expect(screen.getByTestId('reorder-wizard-step-badge')).toHaveTextContent(
      'Screen 2/3'
    );
    expect(
      screen.getByText('Langkah 2 dari 3 — Pilih Item & Quantity')
    ).toBeInTheDocument();
    expect(screen.getByTestId('reorder-wizard-next-2')).toHaveTextContent(
      'Lanjut'
    );
    fireEvent.click(screen.getByTestId('reorder-wizard-next-2'));
    expect(screen.getByTestId('reorder-wizard-step-badge')).toHaveTextContent(
      'Screen 3/3'
    );
    expect(screen.getByTestId('reorder-wizard-back-3')).toHaveTextContent(
      'Kembali'
    );
    await screen.findByTestId('reorder-expedition-fee-301');
    fireEvent.click(screen.getByTestId('reorder-select-expedition-301'));

    fireEvent.click(screen.getByTestId('reorder-submit-btn'));
    fireEvent.click(await screen.findByRole('button', { name: 'Ya, Simpan' }));

    await waitFor(() => {
      expect(apiClient.createPaymentPacket).toHaveBeenCalledWith(
        expect.objectContaining({ is_reorder: true, expedition_id: 301 })
      );
      expect(apiClient.syncPaymentPacketItems).toHaveBeenCalledWith(12, []);
      expect(apiClient.generatePaymentPacketInvoice).toHaveBeenCalledWith(12, {
        bank: 'mandiri',
        use_midtrans: true,
      });
    });
  });

  it('creates a reorder via single-screen CRUD: Mitra dropdown, items & quantity weight/total calc, weight-based expedition fee, and PaymentPacketWizard invoice flow', async () => {
    renderPage();

    // Table loads reorder packets with filter[is_reorder]=true
    expect(await screen.findByText('Siti Mitra')).toBeInTheDocument();
    expect(apiClient.fetchPaymentPackets).toHaveBeenCalledWith(
      expect.objectContaining({
        is_reorder: true,
      })
    );

    // 1. Click Nama Brand to filter Pilih Mitra
    const formSections = screen.getByTestId('reorder-form-sections');
    expect(formSections).toHaveClass('grid-cols-1');
    expect(formSections.className).not.toContain('xl:grid-cols-');
    const brandLabel = screen.getByText('Pilih nama brand');
    expect(brandLabel).toHaveClass(
      'text-sm',
      'font-medium',
      'leading-snug',
      'text-foreground'
    );
    expect(screen.getByText('Pilih Item & Quantity')).toHaveClass(
      'text-sm',
      'font-medium',
      'leading-snug',
      'text-foreground'
    );
    expect(screen.getByText('Pilih Ekspedisi')).toHaveClass(
      'text-sm',
      'font-medium',
      'leading-snug',
      'text-foreground'
    );
    const brandAButton = await screen.findByTestId('reorder-brand-option-brand-a');
    const brandBButton = await screen.findByTestId('reorder-brand-option-brand-b');
    expect(
      screen.getByRole('group', { name: 'Nama Brand Mitra' })
    ).toBeInTheDocument();
    fireEvent.click(brandBButton);
    expect(brandBButton).toHaveAttribute('aria-pressed', 'true');

    const mitraTrigger = await screen.findByRole('combobox');
    fireEvent.click(mitraTrigger);
    expect(
      await screen.findByRole('option', {
        name: /Budi Mitra \(MTR-32-73-000002\)/,
      })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('option', {
        name: /Siti Mitra \(MTR-32-73-000001\)/,
      })
    ).not.toBeInTheDocument();

    // Close dropdown before switching brand
    fireEvent.click(mitraTrigger);
    fireEvent.click(brandAButton);
    expect(brandAButton).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(mitraTrigger);
    expect(
      screen.queryByRole('option', {
        name: /Budi Mitra \(MTR-32-73-000002\)/,
      })
    ).not.toBeInTheDocument();
    fireEvent.click(
      await screen.findByRole('option', {
        name: /Siti Mitra \(MTR-32-73-000001\)/,
      })
    );

    expect(
      await screen.findByTestId('reorder-selected-mitra-summary')
    ).toBeInTheDocument();
    const sendAddressInput = screen.getByTestId('reorder-send-address-input');
    const phoneInput = screen.getByTestId('reorder-phone-number-input');
    const waInput = screen.getByTestId('reorder-wa-number-input');
    expect(sendAddressInput).toHaveValue('Jl. Dago No. 12');
    expect(phoneInput).toHaveValue('081234567890');
    expect(waInput).toHaveValue('081234567890');

    // Edit send_address, phone_number, and wa_number before saving
    fireEvent.change(sendAddressInput, {
      target: { value: 'Jl. Dago Baru No. 99' },
    });
    fireEvent.change(phoneInput, {
      target: { value: '081200001111' },
    });
    fireEvent.change(waInput, {
      target: { value: '081200002222' },
    });
    fireEvent.click(screen.getByTestId('reorder-wizard-next-1'));

    // 2. Pick items from items table (only Bahan items in selected default_package)
    const itemSearch = screen.getByTestId('reorder-item-search');
    fireEvent.focus(itemSearch);
    expect(await screen.findByTestId('reorder-item-option-201')).toBeInTheDocument();
    expect(screen.getByTestId('reorder-item-option-202')).toBeInTheDocument();
    expect(screen.queryByTestId('reorder-item-option-203')).not.toBeInTheDocument();
    expect(screen.queryByTestId('reorder-item-option-204')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('reorder-item-option-201'));

    // Item 201 auto-fills ingredient price (150,000) and weight (2.5 kg)
    expect(screen.getByTestId('reorder-item-row-0')).toHaveTextContent(
      'Tepung Premix'
    );
    expect(screen.getByTestId('reorder-item-price-0')).toHaveValue(150000);
    expect(screen.getByTestId('reorder-item-price-0')).toBeDisabled();
    expect(screen.getByTestId('reorder-item-weight-0')).toHaveTextContent(
      '2,5 kg'
    );

    // Increase quantity of Tepung Premix to 2 -> 5 kg, Rp 300.000
    fireEvent.change(screen.getByTestId('reorder-item-qty-0'), {
      target: { value: '2' },
    });
    expect(screen.getByTestId('reorder-item-weight-0')).toHaveTextContent(
      '5 kg'
    );
    expect(screen.getByTestId('reorder-item-total-0')).toHaveTextContent(
      '300.000'
    );

    // Add second item (Saus Signature -> auto-fills ingredient price 40,000, price input disabled)
    fireEvent.focus(itemSearch);
    fireEvent.click(await screen.findByTestId('reorder-item-option-202'));
    fireEvent.change(screen.getByTestId('reorder-item-qty-1'), {
      target: { value: '2' },
    });
    expect(screen.getByTestId('reorder-item-price-1')).toHaveValue(40000);
    expect(screen.getByTestId('reorder-item-price-1')).toBeDisabled();

    // Total weight = 5 + 3 = 8 kg, Subtotal = 300,000 + 80,000 = 380,000
    expect(screen.getByTestId('reorder-total-weight-banner')).toHaveTextContent(
      '8 kg'
    );
    expect(
      screen.getByTestId('reorder-items-subtotal-banner')
    ).toHaveTextContent('380.000');

    fireEvent.click(screen.getByTestId('reorder-wizard-next-2'));

    // 3. Expedition fee auto-calculates using total items weight (8 kg -> SiCepat Kargo = 48,000)
    await waitFor(() => {
      expect(apiClient.fetchExpeditionDeliveryQuotes).toHaveBeenCalledWith(
        expect.objectContaining({
          provinsi_id: 32,
          kabupaten_kota_id: 3273,
          weight: 8,
          company_owner_id: 21,
        })
      );
    });
    expect(
      await screen.findByTestId('reorder-expedition-fee-302')
    ).toHaveTextContent('48.000');

    fireEvent.click(screen.getByTestId('reorder-select-expedition-302'));
    expect(
      screen.getByTestId('reorder-estimated-total-banner')
    ).toHaveTextContent('428.000');

    // 4. Submit through ConfirmDialog -> createPacket + syncItems + generateInvoice
    fireEvent.click(screen.getByTestId('reorder-submit-btn'));
    fireEvent.click(await screen.findByRole('button', { name: 'Ya, Simpan' }));

    await waitFor(() => {
      expect(apiClient.createPaymentPacket).toHaveBeenCalledWith(
        expect.objectContaining({
          company_owner_id: 21,
          default_package_id: 101,
          expedition_id: 302,
          payment_type: 'Langsung Lunas',
          is_reorder: true,
          nik: '3273010101900001',
          name: 'Siti Mitra',
          phone_number: '081200001111',
          wa_number: '081200002222',
          send_address: 'Jl. Dago Baru No. 99',
        })
      );
      expect(apiClient.syncPaymentPacketItems).toHaveBeenCalledWith(12, [
        { item_id: 201, is_addition: true, quantity: 2, price: 150000 },
        { item_id: 202, is_addition: true, quantity: 2, price: 40000 },
      ]);
      expect(apiClient.generatePaymentPacketInvoice).toHaveBeenCalledWith(12, {
        bank: 'mandiri',
        use_midtrans: true,
      });
    });

    const invoiceResult = await screen.findByTestId('reorder-invoice-result');
    expect(screen.getByTestId('reorder-form-sections')).not.toBeVisible();
    expect(
      screen.getByTestId('reorder-wizard-step-badge')
    ).not.toBeVisible();
    expect(invoiceResult).toHaveTextContent('INV-REORDER-12');
    expect(
      screen.getByTestId('reorder-invoice-package-price')
    ).toHaveTextContent('Rp 0');
    expect(
      screen.getByTestId('reorder-invoice-items-total')
    ).toHaveTextContent('380.000');
    expect(
      screen.getByTestId('reorder-invoice-delivery-fee')
    ).toHaveTextContent('48.000');
    expect(
      screen.getByTestId('reorder-invoice-gross-total')
    ).toHaveTextContent('428.000');
    expect(
      screen.getByTestId('reorder-invoice-va-number')
    ).toHaveTextContent('700129988776655');

    fireEvent.click(screen.getByTestId('reorder-reset-btn'));
    expect(screen.getByTestId('reorder-wizard-step-badge')).toHaveTextContent(
      'Screen 1/3'
    );
    expect(screen.getByTestId('reorder-form-sections')).toBeInTheDocument();
  });

  it('supports editing, deleting, and viewing reorder detail/invoice without contract creation', async () => {
    renderPage();

    expect(await screen.findByText('Siti Mitra')).toBeInTheDocument();

    // Detail modal hides contract creation button and shows Rp 0 (Reorder)
    fireEvent.click(screen.getByTestId('reorder-detail-row-11'));
    const detailModal = await screen.findByTestId('payment-packet-detail-modal');
    expect(detailModal).toHaveTextContent('Rp 0 (Reorder)');
    expect(detailModal).toHaveTextContent('Item Reorder (1)');
    expect(
      screen.queryByTestId('detail-modal-create-contract-btn')
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tutup Modal' }));

    // Edit existing reorder row
    fireEvent.click(screen.getByTestId('reorder-edit-row-11'));
    expect(screen.getByTestId('reorder-brand-option-brand-a')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByTestId('reorder-send-address-input')).toHaveValue(
      'Jl. Dago No. 12'
    );
    fireEvent.change(screen.getByTestId('reorder-send-address-input'), {
      target: { value: 'Jl. Dago Edit No. 77' },
    });
    fireEvent.click(screen.getByTestId('reorder-wizard-next-1'));
    expect(screen.getByTestId('reorder-item-qty-0')).toHaveValue(2);
    fireEvent.change(screen.getByTestId('reorder-item-qty-0'), {
      target: { value: '3' },
    });
    fireEvent.click(screen.getByTestId('reorder-wizard-next-2'));
    fireEvent.click(screen.getByTestId('reorder-submit-btn'));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Ya, Perbarui' })
    );

    await waitFor(() => {
      expect(apiClient.updatePaymentPacket).toHaveBeenCalledWith(
        11,
        expect.objectContaining({
          is_reorder: true,
          payment_type: 'Langsung Lunas',
          send_address: 'Jl. Dago Edit No. 77',
        })
      );
      expect(apiClient.syncPaymentPacketItems).toHaveBeenCalledWith(11, [
        { item_id: 201, is_addition: true, quantity: 3, price: 150000 },
      ]);
    });

    // Delete existing reorder row
    fireEvent.click(screen.getByTestId('reorder-delete-row-11'));
    fireEvent.click(await screen.findByRole('button', { name: 'Ya, Hapus' }));

    await waitFor(() => {
      expect(apiClient.deletePaymentPacket).toHaveBeenCalledWith(11);
    });
  });
});
