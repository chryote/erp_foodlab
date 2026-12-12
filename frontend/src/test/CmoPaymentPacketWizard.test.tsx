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
import CmoPaketUsahaPage from '@/pages/menu/CMO/PAKET_USAHA/direct';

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
    packet_vendor: { id: 5, name: 'Vendor Utama', type: 'Bahan' },
    packet_category: { id: 1, name: 'Reguler' },
    packet: { id: 10, name: 'Paket Hemat A' },
    ingredients: [
      {
        id: 1,
        default_package_id: 101,
        item_id: 201,
        price: 150000,
        item: {
          id: 201,
          company_id: 21,
          code: 'BHN-01',
          name: 'Tepung Premix',
          type: 'Bahan',
        },
      },
    ],
  },
  {
    id: 102,
    company_owner_id: 21,
    brand_name: 'Brand B',
    company_id: 21,
    packet_category_id: 1,
    packet_id: 11,
    price: 7500000,
    weight: 120,
    company: companies[0],
    packet_category: { id: 1, name: 'Premium' },
    packet: { id: 11, name: 'Paket Sultan B' },
    ingredients: [
      {
        id: 2,
        default_package_id: 102,
        item_id: 202,
        price: 50000,
        item: {
          id: 202,
          company_id: 21,
          code: 'BHN-02',
          name: 'Saus Signature',
          type: 'Bahan',
        },
      },
    ],
  },
];

const expeditions: apiClient.Expedition[] = [
  { id: 301, company_owner_id: 21, name: 'JNE Cargo', delivery_fee: 25000 },
  { id: 302, company_owner_id: 21, name: 'Internal Kurir', delivery_fee: 0 },
];

const ownerItems: apiClient.Item[] = [
  {
    id: 201,
    company_owner_id: 21,
    company_id: 21,
    code: 'BHN-01',
    name: 'Tepung Premix',
    type: 'Bahan',
  },
  {
    id: 202,
    company_owner_id: 21,
    company_id: 21,
    code: 'BHN-02',
    name: 'Saus Signature',
    type: 'Bahan',
  },
];

const itemPackets: apiClient.ItemPacket[] = [
  {
    id: 401,
    company_owner_id: 21,
    company_id: null,
    packet_vendor_id: 5,
    packet_id: 10,
    item_id: 201,
    quantity: 3,
  },
];

const provinsiList: apiClient.Provinsi[] = [
  { id: 32, code: '32', name: 'JAWA BARAT' },
  { id: 34, code: '34', name: 'Daerah Istimewa Yogyakarta' },
];
const kabupatenList: apiClient.KabupatenKota[] = [
  { id: 3273, provinsi_id: 32, code: '32.73', name: 'KOTA BANDUNG' },
];
const kecamatanList: apiClient.Kecamatan[] = [
  { id: 327301, kabupaten_kota_id: 3273, code: '32.73.01', name: 'SUKASARI' },
];
const kelurahanList: apiClient.Kelurahan[] = [
  { id: 3273011001, kecamatan_id: 327301, code: '32.73.01.1001', name: 'GEGERKALONG' },
];

function renderPage(initialUrl = '/dashboard/company/21/menu/CMO/PAKET_USAHA/direct?brand=Brand%20A&payment_type=DP') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialUrl]}>
        <Routes>
          <Route
            path="/dashboard/company/:companyId/menu/CMO/PAKET_USAHA/direct"
            element={<CmoPaketUsahaPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('CMO PaymentPacketWizard CRUD', () => {
  let packetsStore: apiClient.PaymentPacket[];

  beforeEach(() => {
    vi.resetAllMocks();

    packetsStore = [
      {
        id: 1,
        company_owner_id: 21,
        default_package_id: 101,
        expedition_id: 301,
        payment_type: 'DP',
        nik: '3273010101900001',
        name: 'Budi Existing',
        jenis_kelamin: 'Laki-laki',
        email: 'budi@example.com',
        phone_number: '081234567890',
        wa_number: '081234567890',
        send_address: 'Jl. Merdeka No. 1',
        provinsi_id: 32,
        kabupaten_kota_id: 3273,
        kecamatan_id: 327301,
        kelurahan_id: 3273011001,
        latitude_longitude: '-6.917464, 107.619123',
        company_owner: companies[0],
        default_package: defaultPackages[0],
        expedition: expeditions[0],
        provinsi: provinsiList[0],
        kabupaten_kota: kabupatenList[0],
        kecamatan: kecamatanList[0],
        kelurahan: kelurahanList[0],
        items: [
          {
            id: 91,
            payment_packet_id: 1,
            item_id: 201,
            is_addition: false,
            quantity: 3,
            price: 150000,
            total: 450000,
            item: ownerItems[0],
          },
          {
            id: 92,
            payment_packet_id: 1,
            item_id: 202,
            is_addition: true,
            quantity: 2,
            price: 25000,
            total: 50000,
            item: ownerItems[1],
          },
        ],
        invoices: [
          {
            id: 501,
            order_id: 'INV-CMO-1-ABC123',
            company_owner_id: 21,
            payment_packet_id: 1,
            default_package_id: 101,
            default_package_name: 'Paket Hemat A',
            default_package_price: 5000000,
            additional_items_total: 50000,
            expedition_delivery_fee: 25000,
            payment_status: 'pending',
            gross_amount: 5075000,
            bank: 'BCA',
            va_number: '880011223344',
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
      meta: { count: defaultPackages.length },
    });
    vi.mocked(apiClient.fetchExpeditions).mockResolvedValue({
      data: expeditions,
      meta: { count: expeditions.length },
    });
    vi.mocked(apiClient.fetchExpeditionDeliveryQuotes).mockResolvedValue({
      data: [
        {
          expedition_id: 301,
          expedition_name: 'JNE Cargo',
          delivery_fee: 33000,
          estimasi: '1-3',
          expedition_delivery_fee_id: 1,
          matched_scope: 'kabupaten_kota',
          weight: 25,
          provinsi_id: 32,
          kabupaten_kota_id: 3273,
        },
        {
          expedition_id: 302,
          expedition_name: 'Internal Kurir',
          delivery_fee: 0,
          estimasi: null,
          expedition_delivery_fee_id: null,
          matched_scope: 'expedition_fallback',
          weight: 25,
          provinsi_id: 32,
          kabupaten_kota_id: 3273,
        },
      ],
    });
    vi.mocked(apiClient.fetchItems).mockResolvedValue({
      data: ownerItems,
      meta: { count: ownerItems.length },
    });
    vi.mocked(apiClient.fetchItemPackets).mockResolvedValue({
      data: itemPackets,
      meta: { count: itemPackets.length },
    });
    vi.mocked(apiClient.fetchIngredients).mockResolvedValue({
      data: [
        ...(defaultPackages[0].ingredients ?? []),
        ...(defaultPackages[1].ingredients ?? []),
      ],
      meta: { count: 2 },
    });
    vi.mocked(apiClient.fetchProvinsi).mockResolvedValue({
      data: provinsiList,
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchKabupatenKotas).mockResolvedValue({
      data: kabupatenList,
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchKecamatans).mockResolvedValue({
      data: kecamatanList,
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchKelurahans).mockResolvedValue({
      data: kelurahanList,
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchPaymentPackets).mockImplementation(async () => ({
      data: [...packetsStore],
      meta: { count: packetsStore.length, total: packetsStore.length, page: 1, per_page: 10, last_page: 1 },
    }));

    vi.mocked(apiClient.createPaymentPacket).mockImplementation(async (payload) => {
      const created: apiClient.PaymentPacket = {
        id: 2,
        company_owner_id: 21,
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
        latitude_longitude: payload.latitude_longitude ?? null,
        company_owner: companies[0],
        default_package: defaultPackages[0],
        provinsi: provinsiList[0],
        kabupaten_kota: kabupatenList[0],
        kecamatan: kecamatanList[0],
        kelurahan: kelurahanList[0],
        items: [],
        invoices: [],
      };
      packetsStore = [created, ...packetsStore];
      return { data: created };
    });

    vi.mocked(apiClient.updatePaymentPacket).mockImplementation(async (id, payload) => {
      packetsStore = packetsStore.map((p) =>
        p.id === id
          ? {
              ...p,
              ...payload,
              company_owner_id: payload.company_owner_id ?? p.company_owner_id,
            }
          : p
      );
      return { data: packetsStore.find((p) => p.id === id)! };
    });

    vi.mocked(apiClient.patchPaymentPacket).mockImplementation(async (id, payload) => {
      const hasExpeditionField = Object.prototype.hasOwnProperty.call(payload, 'expedition_id');
      const matchedExp = hasExpeditionField
        ? expeditions.find((e) => e.id === payload.expedition_id) ?? null
        : undefined;
      packetsStore = packetsStore.map((p) =>
        p.id === id
          ? {
              ...p,
              ...payload,
              company_owner_id: payload.company_owner_id ?? p.company_owner_id,
              expedition: hasExpeditionField ? (matchedExp ?? null) : p.expedition,
            }
          : p
      );
      return { data: packetsStore.find((p) => p.id === id)! };
    });

    vi.mocked(apiClient.syncPaymentPacketItems).mockImplementation(async (id, items) => {
      const mappedItems: apiClient.PaymentPacketItem[] = items.map((row, idx) => ({
        id: 500 + idx,
        payment_packet_id: id,
        item_id: row.item_id,
        is_addition: row.is_addition,
        quantity: row.quantity,
        price: row.price,
        total: row.quantity * row.price,
        item: ownerItems.find((i) => i.id === row.item_id) ?? null,
      }));
      packetsStore = packetsStore.map((p) =>
        p.id === id ? { ...p, items: mappedItems } : p
      );
      return { data: packetsStore.find((p) => p.id === id)! };
    });

    vi.mocked(apiClient.generatePaymentPacketInvoice).mockImplementation(async (id, payload) => {
      const pkt = packetsStore.find((p) => p.id === id)!;
      const additionalTotal = (pkt.items ?? [])
        .filter((i) => i.is_addition)
        .reduce((sum, i) => sum + i.total, 0);
      const packagePrice = pkt.default_package?.price ?? 0;
      const deliveryFee = pkt.expedition?.delivery_fee ?? 0;
      const resolvedBank = (payload?.bank ?? 'mandiri').toUpperCase();
      const existingInvoiceId = pkt.invoices?.[0]?.id;
      const invoice: apiClient.PaymentPacketInvoice = {
        id: existingInvoiceId ?? 777,
        order_id: `INV-CMO-${id}-NEW001`,
        company_owner_id: 21,
        payment_packet_id: id,
        default_package_id: pkt.default_package_id,
        default_package_name: pkt.default_package?.packet?.name ?? 'Paket Hemat A',
        default_package_price: packagePrice,
        additional_items_total: additionalTotal,
        expedition_delivery_fee: deliveryFee,
        payment_status: 'pending',
        gross_amount: packagePrice + additionalTotal + deliveryFee,
        bank: resolvedBank,
        va_number: '70012 - 998877665544',
        expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        paid_at: null,
      };
      packetsStore = packetsStore.map((p) =>
        p.id === id ? { ...p, invoices: [invoice] } : p
      );
      return { data: invoice };
    });

    vi.mocked(apiClient.syncPaymentPacketInvoiceMidtrans).mockImplementation(async (invoiceId) => {
      const target = packetsStore.flatMap((p) => p.invoices ?? []).find((inv) => inv.id === invoiceId)!;
      const generatedContract: apiClient.PaymentPacketContract = {
        id: 900 + invoiceId,
        payment_packet_id: target.payment_packet_id,
        contract_code: `KTR-JB-BD-${String(900000 + invoiceId)}`,
        payment_packet_contract_document_id: null,
        is_signed: false,
        signed_at: null,
        signing_path: `/contracts/${900 + invoiceId}/sign?token=mock-token`,
      };
      const updated: apiClient.PaymentPacketInvoice = {
        ...target,
        payment_status: 'paid',
        paid_at: '2026-12-01T07:05:00.000Z',
        contract: generatedContract,
      };
      packetsStore = packetsStore.map((p) => ({
        ...p,
        invoices: (p.invoices ?? []).map((inv) => (inv.id === invoiceId ? updated : inv)),
        contract: p.id === target.payment_packet_id ? generatedContract : p.contract,
      }));
      return { data: updated };
    });

    vi.mocked(apiClient.updatePaymentPacketInvoice).mockImplementation(async (invoiceId, payload) => {
      const target = packetsStore.flatMap((p) => p.invoices ?? []).find((inv) => inv.id === invoiceId)!;
      const updated = { ...target, ...payload };
      packetsStore = packetsStore.map((p) => ({
        ...p,
        invoices: (p.invoices ?? []).map((inv) => (inv.id === invoiceId ? updated : inv)),
      }));
      return { data: updated };
    });

    vi.mocked(apiClient.createPaymentPacketContract).mockImplementation(async (packetId) => {
      const createdContract: apiClient.PaymentPacketContract = {
        id: 880 + packetId,
        payment_packet_id: packetId,
        contract_code: `KTR-JB-BD-${String(880000 + packetId)}`,
        payment_packet_contract_document_id: null,
        is_signed: false,
        signed_at: null,
        signing_path: `/contracts/${880 + packetId}/sign?token=manual-token`,
      };
      packetsStore = packetsStore.map((p) =>
        p.id === packetId ? { ...p, contract: createdContract } : p
      );
      return { data: createdContract };
    });

    vi.mocked(apiClient.deletePaymentPacket).mockImplementation(async (id) => {
      packetsStore = packetsStore.filter((p) => p.id !== id);
      return { message: 'Payment packet deleted successfully.' };
    });
  });

  it('renders split CRUD layout and completes the 4-screen PaymentPacketWizard flow', async () => {
    renderPage();

    const workspace = await screen.findByTestId('payment-packet-crud-workspace');
    expect(
      screen.queryByTestId('cmo-paket-usaha-selection-card')
    ).not.toBeInTheDocument();
    expect(screen.getByText('Input Paket Pembayaran')).toBeInTheDocument();
    expect(workspace).not.toHaveAttribute('role', 'dialog');
    expect(screen.getByTestId('payment-packet-split-layout')).toBeInTheDocument();
    expect(screen.getByTestId('payment-packet-form-panel')).toBeInTheDocument();
    expect(screen.getByTestId('payment-packet-table-panel')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Input DP' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByRole('tablist', { name: 'Jenis pembayaran' })).toHaveClass(
      'gap-1',
      'border-b',
      'border-border'
    );
    expect(screen.getByRole('tab', { name: 'Input Pelunasan' })).toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: 'Input Langsung Lunas' })
    ).toBeInTheDocument();
    expect(screen.getByTestId('payment-packet-wizard')).not.toHaveClass(
      'rounded-xl',
      'border',
      'bg-card'
    );
    expect(
      screen.queryByRole('button', { name: 'Tutup' })
    ).not.toBeInTheDocument();

    // Existing row appears in right DataTable
    expect(await screen.findByText('Budi Existing')).toBeInTheDocument();

    // The brand selector precedes Pilih Paket and scopes the available packages.
    const packageSelect = screen.getByRole('combobox', { name: 'Pilih Paket' });
    const brandSelect = screen.getByRole('combobox', { name: 'Pilih Brand' });
    expect(screen.getByTestId('payment-packet-brand-select-field')).toHaveClass(
      'sm:grid-cols-[140px_minmax(0,1fr)]'
    );
    expect(
      screen.getByTestId('payment-packet-default_package_id-select-field')
    ).toHaveClass('sm:grid-cols-[140px_minmax(0,1fr)]');
    expect(
      Boolean(
        brandSelect.compareDocumentPosition(packageSelect) &
          Node.DOCUMENT_POSITION_FOLLOWING
      )
    ).toBe(true);
    fireEvent.focus(brandSelect);
    fireEvent.change(brandSelect, { target: { value: 'Brand B' } });
    fireEvent.click(await screen.findByRole('option', { name: 'Brand B' }));
    expect(brandSelect).toHaveValue('Brand B');
    fireEvent.focus(packageSelect);
    expect(
      await screen.findByRole('option', { name: /Paket Sultan B/ })
    ).toBeInTheDocument();
    fireEvent.focus(brandSelect);
    fireEvent.change(brandSelect, { target: { value: 'Brand A' } });
    fireEvent.click(await screen.findByRole('option', { name: 'Brand A' }));
    fireEvent.focus(packageSelect);
    expect(
      await screen.findByRole('option', { name: /Paket Hemat A/ })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('option', { name: /Paket Sultan B/ })
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: /Paket Hemat A/ }));

    // Fill Screen 1
    fireEvent.change(screen.getByTestId('payment-packet-nik-input'), {
      target: { value: '3273010101990009' },
    });
    fireEvent.change(screen.getByTestId('payment-packet-name-input'), {
      target: { value: 'Dewi Wizard' },
    });
    fireEvent.change(screen.getByTestId('payment-packet-email-input'), {
      target: { value: 'dewi@example.com' },
    });
    fireEvent.change(screen.getByTestId('payment-packet-phone_number-input'), {
      target: { value: '081999888777' },
    });
    fireEvent.change(screen.getByTestId('payment-packet-send_address-input'), {
      target: { value: 'Jl. Dago No. 50' },
    });

    // Cascading Wilayah selection
    const provinceCombobox = screen.getByTestId(
      'payment-packet-provinsi_id-select'
    );
    fireEvent.focus(provinceCombobox);
    fireEvent.change(provinceCombobox, { target: { value: 'JAWA BARAT' } });
    fireEvent.click(await screen.findByRole('option', { name: 'JAWA BARAT' }));
    await waitFor(() => {
      expect(apiClient.fetchKabupatenKotas).toHaveBeenCalledWith({ provinsi_id: 32 });
    });

    const kabupatenCombobox = await screen.findByTestId(
      'payment-packet-kabupaten_kota_id-select'
    );
    fireEvent.focus(kabupatenCombobox);
    fireEvent.change(kabupatenCombobox, { target: { value: 'KOTA BANDUNG' } });
    fireEvent.click(
      await screen.findByRole('option', { name: 'KOTA BANDUNG' })
    );
    await waitFor(() => {
      expect(apiClient.fetchKecamatans).toHaveBeenCalledWith({ kabupaten_kota_id: 3273 });
    });

    const kecamatanCombobox = await screen.findByTestId(
      'payment-packet-kecamatan_id-select'
    );
    fireEvent.focus(kecamatanCombobox);
    fireEvent.change(kecamatanCombobox, { target: { value: 'SUKASARI' } });
    fireEvent.click(await screen.findByRole('option', { name: 'SUKASARI' }));
    await waitFor(() => {
      expect(apiClient.fetchKelurahans).toHaveBeenCalledWith({ kecamatan_id: 327301 });
    });

    const kelurahanCombobox = await screen.findByTestId(
      'payment-packet-kelurahan_id-select'
    );
    fireEvent.focus(kelurahanCombobox);
    fireEvent.change(kelurahanCombobox, { target: { value: 'GEGERKALONG' } });
    fireEvent.click(
      await screen.findByRole('option', { name: 'GEGERKALONG' })
    );

    fireEvent.change(screen.getByTestId('payment-packet-latitude-longitude-input'), {
      target: { value: '-6.885000, 107.613000' },
    });

    // Submit Screen 1 -> Screen 2
    fireEvent.click(screen.getByTestId('payment-packet-wizard-next-1'));

    await waitFor(() => {
      expect(apiClient.createPaymentPacket).toHaveBeenCalledWith(
        expect.objectContaining({
          default_package_id: 101,
          payment_type: 'DP',
          nik: '3273010101990009',
          name: 'Dewi Wizard',
          email: 'dewi@example.com',
          latitude_longitude: '-6.885000, 107.613000',
        })
      );
    });

    // Screen 2: Select expedition & click Simpan -> confirm dialog (uses quote API by destination + weight)
    expect(await screen.findByTestId('payment-packet-wizard-step-2')).toBeInTheDocument();
    expect(screen.getByTestId('expedition-quote-weight-badge')).toHaveTextContent('25 kg');
    await waitFor(() => {
      expect(apiClient.fetchExpeditionDeliveryQuotes).toHaveBeenCalledWith({
        provinsi_id: 32,
        kabupaten_kota_id: 3273,
        default_package_id: null,
        weight: 25,
        company_owner_id: 21,
      });
    });
    expect(await screen.findByText('Rp 33.000')).toBeInTheDocument();
    expect(screen.getByText('Estimasi: 1-3 hari')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('select-expedition-btn-301'));
    fireEvent.click(screen.getByTestId('payment-packet-wizard-save-2'));

    const confirmBtn = await screen.findByRole('button', { name: 'Ya, Simpan' });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(apiClient.patchPaymentPacket).toHaveBeenCalledWith(2, {
        expedition_id: 301,
      });
    });

    // Screen 3: Default ingredient populated + add additional item
    expect(await screen.findByTestId('payment-packet-wizard-step-3')).toBeInTheDocument();
    expect(screen.getByTestId('default-packet-item-row-0')).toHaveTextContent('Tepung Premix');
    expect(screen.getByTestId('default-packet-item-row-0')).toHaveTextContent('3');

    const searchInput = screen.getByTestId('payment-packet-additional-item-search');
    fireEvent.focus(searchInput);
    expect(screen.queryByTestId('additional-item-option-202')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByTestId('additional-item-option-201'));

    const priceDisplay = screen.getByTestId('additional-item-price-0');
    expect(priceDisplay.tagName).not.toBe('INPUT');
    expect(priceDisplay).toHaveTextContent('150.000');

    fireEvent.change(screen.getByTestId('additional-item-qty-0'), {
      target: { value: '2' },
    });

    expect(screen.getByTestId('additional-item-total-0')).toHaveTextContent('300.000');

    fireEvent.click(screen.getByTestId('payment-packet-wizard-next-3'));

    await waitFor(() => {
      expect(apiClient.syncPaymentPacketItems).toHaveBeenCalledWith(2, [
        { item_id: 201, is_addition: false, quantity: 3, price: 150000 },
        { item_id: 201, is_addition: true, quantity: 2, price: 150000 },
      ]);
      expect(apiClient.generatePaymentPacketInvoice).toHaveBeenCalledWith(2, {
        bank: 'mandiri',
        use_midtrans: true,
      });
    });

    // Screen 4: Invoice summary (Mandiri VA 10 minutes + Cek Status Pembayaran)
    expect(await screen.findByTestId('payment-packet-wizard-step-4')).toBeInTheDocument();
    expect(screen.getByTestId('wizard-invoice-owner-name')).toHaveTextContent('Vendor Utama');
    expect(screen.getByTestId('wizard-invoice-packet-name')).toHaveTextContent('Paket Hemat A');
    expect(screen.getByTestId('wizard-invoice-bank')).toHaveTextContent('MANDIRI Virtual Account');
    expect(screen.getByTestId('wizard-invoice-va-number')).toHaveTextContent('70012998877665544');
    expect(screen.getByTestId('wizard-invoice-va-number')).not.toHaveTextContent('-');
    expect(screen.getByTestId('wizard-invoice-bank-copy-btn')).toBeInTheDocument();
    expect(screen.getByTestId('wizard-invoice-va-copy-btn')).toBeInTheDocument();

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });
    fireEvent.click(screen.getByTestId('wizard-invoice-va-copy-btn'));
    expect(writeTextMock).toHaveBeenCalledWith('70012998877665544');
    expect(screen.getByTestId('wizard-invoice-status-badge')).toHaveTextContent('Pending');
    expect(screen.getByTestId('wizard-invoice-gross-total')).toHaveTextContent('5.325.000');

    // Click "Cek Status Pembayaran"
    fireEvent.click(screen.getByTestId('wizard-invoice-check-status-btn'));
    await waitFor(() => {
      expect(apiClient.syncPaymentPacketInvoiceMidtrans).toHaveBeenCalledWith(777);
    });
    expect(await screen.findByTestId('wizard-invoice-status-badge')).toHaveTextContent('Paid (Lunas)');
    expect(screen.getByTestId('wizard-invoice-status-sync-banner')).toHaveTextContent('Paid (Lunas)');
    expect(screen.getByTestId('wizard-contract-link')).toBeInTheDocument();
    expect(
      (screen.getByTestId('wizard-contract-link-url') as HTMLInputElement).value
    ).toContain('/contracts/1677/sign?token=mock-token');

    fireEvent.click(screen.getByTestId('payment-packet-wizard-ok-4'));
    expect(await screen.findByTestId('payment-packet-wizard-step-1')).toBeInTheDocument();
  });

  it('switches payment tabs while reusing the same packet input form', async () => {
    renderPage();

    await screen.findByTestId('payment-packet-wizard-step-1');
    fireEvent.click(screen.getByRole('tab', { name: 'Input Pelunasan' }));

    expect(screen.getByRole('tab', { name: 'Input Pelunasan' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByTestId('payment-packet-nik-input')).toBeInTheDocument();
    expect(screen.getByTestId('payment-packet-brand-select')).toBeInTheDocument();
    await waitFor(() => {
      expect(apiClient.fetchPaymentPackets).toHaveBeenCalledWith(
        expect.objectContaining({ payment_type: 'Pelunasan' })
      );
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Input Langsung Lunas' }));
    expect(
      screen.getByRole('tab', { name: 'Input Langsung Lunas' })
    ).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('payment-packet-nik-input')).toBeInTheDocument();
  });

  it('lazy-loads brand options in pages of ten within a five-row combobox', async () => {
    const packages = Array.from({ length: 12 }, (_, index) => ({
      id: 200 + index,
      company_owner_id: 21,
      brand_name: `Lazy Brand ${String(index + 1).padStart(2, '0')}`,
      packet_id: 200 + index,
      packet_category_id: 1,
      price: 1000,
    }));
    vi.mocked(apiClient.fetchDefaultPackages).mockImplementation(
      async (params) => {
        if (params?.page !== undefined) {
          const page = params.page;
          const data = page === 2 ? packages.slice(10) : packages.slice(0, 10);
          return {
            data,
            meta: {
              count: data.length,
              total: packages.length,
              page,
              per_page: 10,
              last_page: 2,
            },
          };
        }
        return {
          data: defaultPackages,
          meta: { count: defaultPackages.length },
        };
      }
    );

    renderPage();

    const brandCombobox = await screen.findByTestId('payment-packet-brand-select');
    fireEvent.focus(brandCombobox);
    expect(
      await screen.findByRole('option', { name: 'Lazy Brand 01' })
    ).toBeInTheDocument();
    const listbox = screen.getByRole('listbox', { name: 'Pilih Brand' });
    expect(listbox).toHaveClass('max-h-48');
    expect(apiClient.fetchDefaultPackages).toHaveBeenCalledWith(
      expect.objectContaining({
        company_owner_id: 21,
        page: 1,
        per_page: 10,
      })
    );

    Object.defineProperties(listbox, {
      scrollHeight: { configurable: true, value: 360 },
      clientHeight: { configurable: true, value: 180 },
      scrollTop: { configurable: true, writable: true, value: 160 },
    });
    fireEvent.scroll(listbox);

    expect(
      await screen.findByRole('option', { name: 'Lazy Brand 12' })
    ).toBeInTheDocument();
    expect(apiClient.fetchDefaultPackages).toHaveBeenCalledWith(
      expect.objectContaining({
        company_owner_id: 21,
        page: 2,
        per_page: 10,
      })
    );
  });

  it('supports Detail modal, Invoice modal, Edit wizard hydration, and Delete confirmation', async () => {
    renderPage();

    expect(await screen.findByText('Budi Existing')).toBeInTheDocument();
    const editAction = screen.getByRole('button', { name: 'Ubah Budi Existing' });
    const deleteAction = screen.getByRole('button', { name: 'Hapus Budi Existing' });
    expect(editAction).toHaveClass('h-8', 'w-8', 'p-0');
    expect(deleteAction).toHaveClass('h-8', 'w-8', 'p-0');
    expect(deleteAction.className).toBe(editAction.className);

    // Detail modal
    fireEvent.click(screen.getByTestId('detail-row-1'));
    const detailModal = await screen.findByTestId('payment-packet-detail-modal');
    expect(detailModal).toHaveTextContent('Budi Existing');
    expect(detailModal).toHaveTextContent('Tepung Premix');
    expect(detailModal).toHaveTextContent('Saus Signature');
    expect(
      within(detailModal).queryByRole('button', { name: 'Tutup' })
    ).not.toBeInTheDocument();
    expect(
      within(detailModal).getByRole('button', { name: 'Tutup Modal' })
    ).toBeInTheDocument();

    // Switch from Detail -> Invoice modal
    fireEvent.click(screen.getByTestId('detail-modal-open-invoice-btn'));
    const invoiceModal = await screen.findByTestId('payment-packet-invoice-modal');
    expect(invoiceModal).toHaveTextContent('INV-CMO-1-ABC123');
    expect(invoiceModal).toHaveTextContent('5.075.000');
    expect(
      within(invoiceModal).queryByRole('button', { name: 'Tutup' })
    ).not.toBeInTheDocument();

    expect(within(invoiceModal).getByTestId('invoice-modal-bank')).toHaveTextContent('BCA');
    expect(within(invoiceModal).getByTestId('invoice-modal-va-number')).toHaveTextContent(
      '880011223344'
    );
    expect(within(invoiceModal).getByTestId('invoice-modal-status')).toHaveTextContent(
      'Pending'
    );
    expect(within(invoiceModal).queryByLabelText('Bank')).not.toBeInTheDocument();
    expect(within(invoiceModal).queryByLabelText('Nomor VA')).not.toBeInTheDocument();
    expect(within(invoiceModal).queryByLabelText('Status')).not.toBeInTheDocument();

    // Perbarui Invoice regenerates a new Mandiri VA via Midtrans
    fireEvent.click(screen.getByTestId('invoice-modal-save-btn'));
    fireEvent.click(await screen.findByRole('button', { name: 'Ya, Perbarui' }));

    await waitFor(() => {
      expect(apiClient.generatePaymentPacketInvoice).toHaveBeenCalledWith(1, {
        bank: 'mandiri',
        use_midtrans: true,
        force_regenerate: true,
      });
    });

    expect(within(invoiceModal).getByTestId('invoice-modal-bank')).toHaveTextContent(
      'MANDIRI'
    );
    expect(within(invoiceModal).getByTestId('invoice-modal-va-number')).toHaveTextContent(
      '70012998877665544'
    );

    // Check status via Midtrans button inside Invoice modal
    fireEvent.click(screen.getByTestId('invoice-modal-check-status-btn'));
    await waitFor(() => {
      expect(apiClient.syncPaymentPacketInvoiceMidtrans).toHaveBeenCalledWith(501);
    });
    expect(await screen.findByTestId('invoice-modal-status-badge')).toHaveTextContent('Paid (Lunas)');
    expect(within(invoiceModal).getByTestId('invoice-modal-status')).toHaveTextContent(
      'Paid (Lunas)'
    );
    expect(screen.getByTestId('invoice-modal-save-btn')).toBeDisabled();

    fireEvent.click(
      within(invoiceModal).getByRole('button', { name: 'Tutup Modal' })
    );

    // Edit hydrates wizard
    fireEvent.click(screen.getByTestId('edit-row-1'));
    expect(screen.getByTestId('payment-packet-name-input')).toHaveValue('Budi Existing');
    expect(screen.getByTestId('payment-packet-email-input')).toHaveValue('budi@example.com');

    fireEvent.change(screen.getByTestId('payment-packet-name-input'), {
      target: { value: 'Budi Revised' },
    });
    fireEvent.click(screen.getByTestId('payment-packet-wizard-next-1'));

    await waitFor(() => {
      expect(apiClient.updatePaymentPacket).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ name: 'Budi Revised' })
      );
    });

    // Delete with confirmation dialog
    fireEvent.click(screen.getByTestId('delete-row-1'));
    fireEvent.click(await screen.findByRole('button', { name: 'Ya, Hapus' }));

    await waitFor(() => {
      expect(apiClient.deletePaymentPacket).toHaveBeenCalledWith(1);
    });
  });

  it('auto-centers coordinates when Provinsi is selected and resolves place search via Nominatim fallback', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url.includes('places.googleapis.com')) {
          return new Response(JSON.stringify({ error: { code: 403 } }), {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(
          JSON.stringify([
            {
              place_id: 31947799,
              display_name:
                'Sleman City Hall, Jalan Gito Gati, Tridadi, Sleman, Daerah Istimewa Yogyakarta',
              lat: '-7.7201797',
              lon: '110.3619130',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      });

    renderPage();
    expect(await screen.findByTestId('payment-packet-wizard-step-1')).toBeInTheDocument();

    const provSelect = screen.getByTestId('payment-packet-provinsi_id-select');
    fireEvent.focus(provSelect);
    fireEvent.change(provSelect, {
      target: { value: 'Daerah Istimewa Yogyakarta' },
    });
    fireEvent.click(
      await screen.findByRole('option', {
        name: 'Daerah Istimewa Yogyakarta',
      })
    );
    expect(screen.getByTestId('payment-packet-latitude-longitude-input')).toHaveValue(
      '-7.795580, 110.369490'
    );

    fireEvent.change(screen.getByTestId('outlet-map-place-search'), {
      target: { value: 'sleman city hall' },
    });
    fireEvent.click(screen.getByTestId('outlet-map-search-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('payment-packet-latitude-longitude-input')).toHaveValue(
        '-7.720180, 110.361913'
      );
    });
    expect(await screen.findByTestId('outlet-map-search-results')).toHaveTextContent(
      'Sleman City Hall'
    );

    fetchSpy.mockRestore();
  });

  it('allows manually creating Surat Kontrak for paid Paket Usaha without existing contract', async () => {
    packetsStore = [
      {
        ...packetsStore[0],
        contract: null,
        invoices: [
          {
            ...packetsStore[0].invoices![0],
            payment_status: 'paid',
            paid_at: '2026-12-01T07:05:00.000Z',
          },
        ],
      },
    ];

    renderPage();

    expect(await screen.findByText('Budi Existing')).toBeInTheDocument();

    const createContractBtn = await screen.findByTestId('create-contract-row-1');
    expect(createContractBtn).toHaveTextContent('Buat Surat Kontrak');

    fireEvent.click(createContractBtn);
    fireEvent.click(await screen.findByRole('button', { name: 'Ya, Buat Surat Kontrak' }));

    await waitFor(() => {
      expect(apiClient.createPaymentPacketContract).toHaveBeenCalledWith(1);
    });

    expect(await screen.findByTestId('row-contract-badge-1')).toHaveTextContent('Belum TTD');
    expect(screen.queryByTestId('create-contract-row-1')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('detail-row-1'));
    expect(await screen.findByTestId('detail-modal-contract-link')).toBeInTheDocument();
  });

  it('updates UI immediately with the newest Mandiri VA when regenerating an expired invoice even if list returns ascending invoices', async () => {
    const expiredInvoice: apiClient.PaymentPacketInvoice = {
      ...packetsStore[0].invoices![0],
      id: 500,
      order_id: 'INV-CMO-1-EXPIRED',
      payment_status: 'expired',
      bank: 'MANDIRI',
      va_number: '70012 - 814655080607',
    };
    packetsStore = [
      {
        ...packetsStore[0],
        invoices: [expiredInvoice],
      },
    ];

    vi.mocked(apiClient.generatePaymentPacketInvoice).mockImplementationOnce(
      async (id) => {
        const newInvoice: apiClient.PaymentPacketInvoice = {
          ...expiredInvoice,
          id: 901,
          order_id: 'INV-CMO-1-FRESH901',
          payment_status: 'pending',
          bank: 'MANDIRI',
          va_number: '70012 - 123456789012',
          expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        };
        packetsStore = packetsStore.map((p) =>
          p.id === id
            ? { ...p, invoices: [expiredInvoice, newInvoice] }
            : p
        );
        return { data: newInvoice };
      }
    );

    renderPage();

    expect(await screen.findByText('Budi Existing')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('detail-row-1'));
    fireEvent.click(await screen.findByTestId('detail-modal-open-invoice-btn'));

    const invoiceModal = await screen.findByTestId('payment-packet-invoice-modal');
    expect(
      within(invoiceModal).getByTestId('invoice-modal-va-number')
    ).toHaveTextContent('70012814655080607');
    expect(
      within(invoiceModal).getByTestId('invoice-modal-status')
    ).toHaveTextContent('Expired');

    fireEvent.click(screen.getByTestId('invoice-modal-save-btn'));
    fireEvent.click(await screen.findByRole('button', { name: 'Ya, Perbarui' }));

    await waitFor(() => {
      expect(
        within(invoiceModal).getByTestId('invoice-modal-va-number')
      ).toHaveTextContent('70012123456789012');
    });
    expect(
      within(invoiceModal).getByTestId('invoice-modal-status')
    ).toHaveTextContent('Pending');
    expect(invoiceModal).toHaveTextContent('INV-CMO-1-FRESH901');
  });

  it('filters Screen 3 additional items to item_type Bahan when "Pesanan ini adalah reorder" is checked and persists is_reorder', async () => {
    const bahanItem: apiClient.Item = {
      id: 201,
      company_owner_id: 21,
      company_id: 21,
      code: 'BHN-01',
      name: 'Tepung Premix',
      type: 'Bahan',
    };
    const kelengkapanItem: apiClient.Item = {
      id: 203,
      company_owner_id: 21,
      company_id: 21,
      code: 'KLP-01',
      name: 'Gerobak Booth',
      type: 'Kelengkapan',
    };
    const sarprasItem: apiClient.Item = {
      id: 204,
      company_owner_id: 21,
      company_id: 21,
      code: 'SRP-01',
      name: 'Kompor Portable',
      type: 'Sarpras',
    };

    const mixedDefaultPackage: apiClient.DefaultPackage = {
      ...defaultPackages[0],
      ingredients: [
        {
          id: 1,
          default_package_id: 101,
          item_id: 201,
          price: 150000,
          item: bahanItem,
        },
        {
          id: 3,
          default_package_id: 101,
          item_id: 203,
          price: 1200000,
          item: kelengkapanItem,
        },
        {
          id: 4,
          default_package_id: 101,
          item_id: 204,
          price: 350000,
          item: sarprasItem,
        },
      ],
    };

    vi.mocked(apiClient.fetchDefaultPackages).mockResolvedValue({
      data: [mixedDefaultPackage],
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchItems).mockResolvedValue({
      data: [bahanItem, kelengkapanItem, sarprasItem],
      meta: { count: 3 },
    });
    vi.mocked(apiClient.fetchIngredients).mockResolvedValue({
      data: mixedDefaultPackage.ingredients ?? [],
      meta: { count: 3 },
    });

    packetsStore = [
      {
        ...packetsStore[0],
        is_reorder: true,
        default_package: mixedDefaultPackage,
      },
    ];

    renderPage();

    // Edit existing packet with is_reorder=true and walk through Screen 1 -> 2 -> 3
    expect(await screen.findByText('Budi Existing')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('edit-row-1'));

    fireEvent.click(screen.getByTestId('payment-packet-wizard-next-1'));
    expect(await screen.findByTestId('payment-packet-wizard-step-2')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('payment-packet-wizard-save-2'));
    fireEvent.click(await screen.findByRole('button', { name: 'Ya, Simpan' }));

    expect(await screen.findByTestId('payment-packet-wizard-step-3')).toBeInTheDocument();

    // Checkbox is hydrated as checked when editing a reorder packet
    const reorderCheckbox = screen.getByLabelText(
      'Pesanan ini adalah reorder'
    ) as HTMLInputElement;
    expect(reorderCheckbox).toBeChecked();

    // While checked, only Bahan items appear in Tambah Bahan Baku dropdown
    const searchInput = screen.getByTestId('payment-packet-additional-item-search');
    fireEvent.focus(searchInput);
    expect(await screen.findByTestId('additional-item-option-201')).toBeInTheDocument();
    expect(screen.queryByTestId('additional-item-option-203')).not.toBeInTheDocument();
    expect(screen.queryByTestId('additional-item-option-204')).not.toBeInTheDocument();

    // Unchecking restores Kelengkapan & Sarpras items
    fireEvent.click(reorderCheckbox);
    expect(reorderCheckbox).not.toBeChecked();
    fireEvent.focus(searchInput);
    expect(await screen.findByTestId('additional-item-option-201')).toBeInTheDocument();
    expect(screen.getByTestId('additional-item-option-203')).toBeInTheDocument();
    expect(screen.getByTestId('additional-item-option-204')).toBeInTheDocument();

    // Re-check, pick Bahan item, and submit Screen 3 -> persists is_reorder=true
    fireEvent.click(reorderCheckbox);
    expect(reorderCheckbox).toBeChecked();
    fireEvent.focus(searchInput);
    expect(screen.queryByTestId('additional-item-option-203')).not.toBeInTheDocument();
    expect(screen.queryByTestId('additional-item-option-204')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('additional-item-option-201'));

    // Next without changing from hydrated true -> wait: first uncheck was local, re-checked is still true
    // Let's also verify a fresh packet checking reorder triggers patchPaymentPacket with is_reorder: true
    fireEvent.click(screen.getByTestId('payment-packet-wizard-next-3'));
    expect(await screen.findByTestId('payment-packet-wizard-step-4')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('payment-packet-wizard-ok-4'));
    expect(await screen.findByTestId('payment-packet-wizard-step-1')).toBeInTheDocument();

    // Fresh packet flow: defaults is_reorder to false on Screen 1, then checks reorder on Screen 3
    fireEvent.change(screen.getByTestId('payment-packet-nik-input'), {
      target: { value: '3273010101990010' },
    });
    fireEvent.change(screen.getByTestId('payment-packet-name-input'), {
      target: { value: 'Sari Reorder' },
    });
    fireEvent.change(screen.getByTestId('payment-packet-phone_number-input'), {
      target: { value: '081999888111' },
    });
    fireEvent.change(screen.getByTestId('payment-packet-send_address-input'), {
      target: { value: 'Jl. Asia Afrika No. 10' },
    });

    const provBox = screen.getByTestId('payment-packet-provinsi_id-select');
    fireEvent.focus(provBox);
    fireEvent.change(provBox, { target: { value: 'JAWA BARAT' } });
    fireEvent.click(await screen.findByRole('option', { name: 'JAWA BARAT' }));

    const kabBox = await screen.findByTestId('payment-packet-kabupaten_kota_id-select');
    fireEvent.focus(kabBox);
    fireEvent.change(kabBox, { target: { value: 'KOTA BANDUNG' } });
    fireEvent.click(await screen.findByRole('option', { name: 'KOTA BANDUNG' }));

    const kecBox = await screen.findByTestId('payment-packet-kecamatan_id-select');
    fireEvent.focus(kecBox);
    fireEvent.change(kecBox, { target: { value: 'SUKASARI' } });
    fireEvent.click(await screen.findByRole('option', { name: 'SUKASARI' }));

    const kelBox = await screen.findByTestId('payment-packet-kelurahan_id-select');
    fireEvent.focus(kelBox);
    fireEvent.change(kelBox, { target: { value: 'GEGERKALONG' } });
    fireEvent.click(await screen.findByRole('option', { name: 'GEGERKALONG' }));

    fireEvent.click(screen.getByTestId('payment-packet-wizard-next-1'));
    await waitFor(() => {
      expect(apiClient.createPaymentPacket).toHaveBeenCalledWith(
        expect.objectContaining({ is_reorder: false })
      );
    });

    expect(await screen.findByTestId('payment-packet-wizard-step-2')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('select-expedition-btn-301'));
    fireEvent.click(screen.getByTestId('payment-packet-wizard-save-2'));
    fireEvent.click(await screen.findByRole('button', { name: 'Ya, Simpan' }));

    expect(await screen.findByTestId('payment-packet-wizard-step-3')).toBeInTheDocument();
    const freshReorderCheckbox = screen.getByLabelText(
      'Pesanan ini adalah reorder'
    ) as HTMLInputElement;
    expect(freshReorderCheckbox).not.toBeChecked();

    fireEvent.click(freshReorderCheckbox);
    expect(freshReorderCheckbox).toBeChecked();

    fireEvent.click(screen.getByTestId('payment-packet-wizard-next-3'));
    await waitFor(() => {
      expect(apiClient.patchPaymentPacket).toHaveBeenCalledWith(2, {
        is_reorder: true,
      });
    });
  });

  it('creates a new PaymentPacket with pre-filled reference data and auto-checks reorder on Screen 3 when Reorder button is clicked', async () => {
    const bahanItem: apiClient.Item = {
      id: 202,
      company_owner_id: 21,
      company_id: 21,
      code: 'BHN-02',
      name: 'Saus Signature',
      type: 'Bahan',
    };
    const kelengkapanItem: apiClient.Item = {
      id: 203,
      company_owner_id: 21,
      company_id: 21,
      code: 'KLP-01',
      name: 'Gerobak Booth',
      type: 'Kelengkapan',
    };
    const mixedDefaultPackage: apiClient.DefaultPackage = {
      ...defaultPackages[0],
      ingredients: [
        ...(defaultPackages[0].ingredients ?? []),
        {
          id: 2,
          default_package_id: 101,
          item_id: 202,
          price: 50000,
          item: bahanItem,
        },
        {
          id: 3,
          default_package_id: 101,
          item_id: 203,
          price: 1200000,
          item: kelengkapanItem,
        },
      ],
    };

    vi.mocked(apiClient.fetchDefaultPackages).mockResolvedValue({
      data: [mixedDefaultPackage],
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchItems).mockResolvedValue({
      data: [ownerItems[0], bahanItem, kelengkapanItem],
      meta: { count: 3 },
    });
    vi.mocked(apiClient.fetchIngredients).mockResolvedValue({
      data: mixedDefaultPackage.ingredients ?? [],
      meta: { count: 3 },
    });

    packetsStore = [
      {
        ...packetsStore[0],
        is_reorder: false,
        default_package: mixedDefaultPackage,
        items: [
          ...(packetsStore[0].items ?? []),
          {
            id: 93,
            payment_packet_id: 1,
            item_id: 203,
            is_addition: true,
            quantity: 1,
            price: 1200000,
            total: 1200000,
            item: kelengkapanItem,
          },
        ],
      },
    ];

    renderPage();

    expect(await screen.findByText('Budi Existing')).toBeInTheDocument();
    expect(
      screen.getByRole('columnheader', { name: 'Ini Reorder?' })
    ).toBeInTheDocument();
    expect(screen.getByTestId('row-is-reorder-1')).toHaveTextContent('Tidak');

    // Click Reorder button on row 1
    const reorderBtn = screen.getByTestId('reorder-row-1');
    expect(reorderBtn).toHaveTextContent('Reorder');
    fireEvent.click(reorderBtn);

    expect(screen.getByText('Reorder Paket Pembayaran')).toBeInTheDocument();
    expect(screen.getByTestId('payment-packet-wizard-cancel')).toHaveTextContent(
      'Batal Reorder'
    );
    expect(screen.getByTestId('payment-packet-nik-input')).toHaveValue(
      '3273010101900001'
    );
    expect(screen.getByTestId('payment-packet-name-input')).toHaveValue(
      'Budi Existing'
    );
    expect(screen.getByTestId('payment-packet-email-input')).toHaveValue(
      'budi@example.com'
    );
    expect(screen.getByTestId('payment-packet-phone_number-input')).toHaveValue(
      '081234567890'
    );
    expect(screen.getByTestId('payment-packet-send_address-input')).toHaveValue(
      'Jl. Merdeka No. 1'
    );

    // Step 1 Next must CREATE a new PaymentPacket (not updatePacket) with is_reorder=true
    fireEvent.click(screen.getByTestId('payment-packet-wizard-next-1'));

    await waitFor(() => {
      expect(apiClient.createPaymentPacket).toHaveBeenCalledWith(
        expect.objectContaining({
          default_package_id: 101,
          expedition_id: 301,
          payment_type: 'DP',
          is_reorder: true,
          nik: '3273010101900001',
          name: 'Budi Existing',
          email: 'budi@example.com',
          phone_number: '081234567890',
          send_address: 'Jl. Merdeka No. 1',
          provinsi_id: 32,
          kabupaten_kota_id: 3273,
          kecamatan_id: 327301,
          kelurahan_id: 3273011001,
        })
      );
    });
    expect(apiClient.updatePaymentPacket).not.toHaveBeenCalled();

    // Step 2: Expedition is pre-selected from reference packet
    expect(
      await screen.findByTestId('payment-packet-wizard-step-2')
    ).toBeInTheDocument();
    expect(screen.getByTestId('select-expedition-btn-301')).toHaveTextContent(
      'Dipilih'
    );
    fireEvent.click(screen.getByTestId('payment-packet-wizard-save-2'));
    fireEvent.click(await screen.findByRole('button', { name: 'Ya, Simpan' }));

    await waitFor(() => {
      expect(apiClient.patchPaymentPacket).toHaveBeenCalledWith(2, {
        expedition_id: 301,
      });
    });

    // Step 3: "Pesanan ini adalah reorder" is auto-checked, only Bahan additional items carried/searchable
    expect(
      await screen.findByTestId('payment-packet-wizard-step-3')
    ).toBeInTheDocument();
    const reorderCheckbox = screen.getByLabelText(
      'Pesanan ini adalah reorder'
    ) as HTMLInputElement;
    expect(reorderCheckbox).toBeChecked();

    // Bahan additional item (Saus Signature) is carried over; Kelengkapan (Gerobak Booth) is not
    expect(screen.getByTestId('additional-item-row-0')).toHaveTextContent(
      'Saus Signature'
    );
    expect(
      screen.queryByTestId('additional-item-row-1')
    ).not.toBeInTheDocument();

    const searchInput = screen.getByTestId('payment-packet-additional-item-search');
    fireEvent.focus(searchInput);
    expect(
      await screen.findByTestId('additional-item-option-201')
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('additional-item-option-203')
    ).not.toBeInTheDocument();

    // Complete Step 3 -> syncs items and generates invoice on the NEW packet (id=2)
    fireEvent.click(screen.getByTestId('payment-packet-wizard-next-3'));
    await waitFor(() => {
      expect(apiClient.syncPaymentPacketItems).toHaveBeenCalledWith(
        2,
        expect.arrayContaining([
          expect.objectContaining({ item_id: 202, is_addition: true, quantity: 2 }),
        ])
      );
      expect(apiClient.generatePaymentPacketInvoice).toHaveBeenCalledWith(2, {
        bank: 'mandiri',
        use_midtrans: true,
      });
    });

    expect(
      await screen.findByTestId('payment-packet-wizard-step-4')
    ).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('payment-packet-wizard-ok-4'));
    expect(
      await screen.findByTestId('payment-packet-wizard-step-1')
    ).toBeInTheDocument();
    expect(screen.getByText('Input Paket Pembayaran')).toBeInTheDocument();
    expect(screen.getByTestId('row-is-reorder-2')).toHaveTextContent('Ya');
    expect(screen.getByTestId('row-is-reorder-1')).toHaveTextContent('Tidak');
  });

  it('cancels Reorder cleanly when Batal Reorder is clicked', async () => {
    renderPage();

    expect(await screen.findByText('Budi Existing')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('reorder-row-1'));
    expect(screen.getByText('Reorder Paket Pembayaran')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('payment-packet-wizard-cancel'));
    expect(screen.getByText('Input Paket Pembayaran')).toBeInTheDocument();
    expect(screen.getByTestId('payment-packet-nik-input')).toHaveValue('');
    expect(screen.getByTestId('payment-packet-name-input')).toHaveValue('');
  });
});
