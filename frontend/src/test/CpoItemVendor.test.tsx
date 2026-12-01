import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import * as apiClient from '../api/client';
import { clearActiveCompanyId } from '../lib/activeCompanyStorage';
import { DEFAULT_CDO_MODULE } from '../modules/CDO/CdoModuleCard';
import { DEFAULT_CFO_MODULE } from '../modules/CFO/CfoModuleCard';
import { DEFAULT_CHO_MODULE } from '../modules/CHO/ChoModuleCard';
import { DEFAULT_CMO_MODULE } from '../modules/CMO/CmoModuleCard';
import { DEFAULT_CPO_MODULE } from '../modules/CPO/CpoModuleCard';

vi.mock('../api/client');

function renderApp() {
  return render(
    <MemoryRouter initialEntries={['/dashboard-flow-simulator']}>
      <App />
    </MemoryRouter>
  );
}

describe('CPO Input Item consolidated Master Item flow', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    clearActiveCompanyId();
    window.localStorage.setItem('erp_foodlab.auth_token', 'test-token');
  });

  afterEach(() => {
    clearActiveCompanyId();
    window.localStorage.clear();
  });

  it('opens Input Item -> Master Item with Item Vendor and Item Internal tabs, ItemType select options, and full CRUD for both', async () => {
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

    const companiesStore: apiClient.Company[] = [
      { id: 1, name: 'PT. Slaras Nusa Foodlab', series: 1, type: 'Utama' },
      { id: 3, name: 'PT. Company Bahan', series: 1, type: 'Bahan' },
    ];

    const packetVendorsStore: apiClient.PacketVendor[] = [
      { id: 10, name: 'CV. Vendor Bahan A', type: 'Bahan' },
      { id: 11, name: 'CV. Vendor Bahan B', type: 'Bahan' },
      { id: 12, name: 'CV. Vendor Kelengkapan', type: 'Kelengkapan' },
      { id: 13, name: 'CV. Vendor Sarpras', type: 'Sarpras' },
    ];

    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: [...companiesStore],
      meta: { count: companiesStore.length },
    });

    vi.mocked(apiClient.fetchPacketVendors).mockResolvedValue({
      data: [...packetVendorsStore],
      meta: { count: packetVendorsStore.length },
    });

    vi.mocked(apiClient.syncActiveCompany).mockImplementation(async (id) => ({
      data: companiesStore.find((c) => c.id === id) ?? null,
    }));

    vi.mocked(apiClient.fetchCpoEnums).mockResolvedValue({
      data: {
        item_type: [
          { value: 'Bahan', nama: 'Bahan' },
          { value: 'Kelengkapan', nama: 'Kelengkapan' },
          { value: 'Sarpras', nama: 'Sarpras' },
        ],
        packet_vendor_type: [
          { value: 'Bahan', nama: 'Bahan' },
          { value: 'Kelengkapan', nama: 'Kelengkapan' },
          { value: 'Sarpras', nama: 'Sarpras' },
        ],
      },
    });

    let itemsStore: apiClient.Item[] = [
      {
        id: 100,
        company_id: 1,
        packet_vendor_id: null,
        code: 'UTM-001',
        name: 'Apple Utama Non-Vendor',
        type: 'Bahan',
        company: companiesStore[0],
        packet_vendor: null,
      },
      {
        id: 101,
        company_id: 3,
        packet_vendor_id: null,
        code: 'CMP-BHN-001',
        name: 'Gula Company Bahan',
        type: 'Kelengkapan',
        company: companiesStore[1],
        packet_vendor: null,
      },
      {
        id: 102,
        company_id: null,
        packet_vendor_id: 10,
        code: 'BHN-001',
        name: 'Tepung Terigu Premium',
        type: 'Bahan',
        company: null,
        packet_vendor: packetVendorsStore[0],
      },
      {
        id: 103,
        company_id: null,
        packet_vendor_id: 12,
        code: 'KLP-001',
        name: 'Cup Sealer 16oz',
        type: 'Kelengkapan',
        company: null,
        packet_vendor: packetVendorsStore[2],
      },
      {
        id: 104,
        company_id: null,
        packet_vendor_id: 13,
        code: 'SRP-001',
        name: 'Booth Gerobak Portable',
        type: 'Sarpras',
        company: null,
        packet_vendor: packetVendorsStore[3],
      },
    ];

    vi.mocked(apiClient.fetchItems).mockImplementation(async () => ({
      data: [...itemsStore],
      meta: { count: itemsStore.length },
    }));

    let nextId = 200;
    vi.mocked(apiClient.createItem).mockImplementation(async (payload) => {
      nextId += 1;
      const created: apiClient.Item = {
        id: nextId,
        company_id: payload.company_id ?? null,
        packet_vendor_id: payload.packet_vendor_id ?? null,
        code: payload.code ?? null,
        name: payload.name,
        type: payload.type,
        company:
          companiesStore.find((c) => c.id === payload.company_id) ?? null,
        packet_vendor:
          packetVendorsStore.find((v) => v.id === payload.packet_vendor_id) ??
          null,
      };
      itemsStore = [created, ...itemsStore];
      return { data: created };
    });

    vi.mocked(apiClient.updateItem).mockImplementation(async (id, payload) => {
      const updated: apiClient.Item = {
        id,
        company_id: payload.company_id ?? null,
        packet_vendor_id: payload.packet_vendor_id ?? null,
        code: payload.code ?? null,
        name: payload.name,
        type: payload.type,
        company:
          companiesStore.find((c) => c.id === payload.company_id) ?? null,
        packet_vendor:
          packetVendorsStore.find((v) => v.id === payload.packet_vendor_id) ??
          null,
      };
      itemsStore = itemsStore.map((item) => (item.id === id ? updated : item));
      return { data: updated };
    });

    vi.mocked(apiClient.deleteItem).mockImplementation(async (id) => {
      itemsStore = itemsStore.filter((item) => item.id !== id);
      return { message: 'Item deleted successfully.' };
    });

    renderApp();

    // 1. Select company & open CPO module
    fireEvent.click(await screen.findByTestId('company-tab-1'));
    fireEvent.click(screen.getByTestId('module-card-CPO'));

    const cpoMenu = await screen.findByTestId('cpo-horizontal-menu');
    expect(
      within(cpoMenu).queryByTestId('horizontal-menu-card-INPUT_ITEM_VENDOR')
    ).not.toBeInTheDocument();
    expect(
      within(cpoMenu).queryByTestId('horizontal-menu-card-INPUT_PACKING')
    ).not.toBeInTheDocument();
    expect(
      within(cpoMenu).getByTestId('horizontal-menu-card-INPUT_PAKET')
    ).toBeInTheDocument();

    const inputItemCard = within(cpoMenu).getByTestId(
      'horizontal-menu-card-INPUT_ITEM'
    );
    expect(inputItemCard).toHaveTextContent('Input Item');
    expect(
      screen.queryByTestId('horizontal-submenu-INPUT_ITEM')
    ).not.toBeInTheDocument();

    // 2. Click Input Item -> displays single consolidated Master Item child
    fireEvent.click(inputItemCard);
    const submenu = screen.getByTestId('horizontal-submenu-INPUT_ITEM');
    const masterItemCard = within(submenu).getByTestId(
      'horizontal-menu-card-MASTER_ITEM'
    );
    expect(masterItemCard).toHaveTextContent('Master Item');
    expect(
      within(submenu).queryByTestId('horizontal-menu-card-MASTER_ITEM_VENDOR')
    ).not.toBeInTheDocument();
    expect(
      within(submenu).queryByTestId('horizontal-menu-card-MASTER_ITEM_INTERNAL')
    ).not.toBeInTheDocument();

    // 3. Click Master Item -> displays consolidated split CRUD modal with Item Vendor & Item Internal tabs
    fireEvent.click(masterItemCard);
    const modal = await screen.findByTestId('master-item-crud-modal');
    expect(modal).toBeInTheDocument();
    expect(modal).toHaveClass('max-w-[95vw]', 'h-[92vh]', 'max-h-[92vh]');
    expect(
      screen.getByTestId('master-item-crud-modal-split-layout')
    ).toContainElement(
      screen.getByTestId('master-item-crud-modal-form-panel')
    );
    expect(
      screen.getByTestId('master-item-crud-modal-split-layout')
    ).toContainElement(
      screen.getByTestId('master-item-crud-modal-table-panel')
    );

    const tabVendor = screen.getByTestId('master-item-tab-vendor');
    const tabInternal = screen.getByTestId('master-item-tab-internal');
    expect(tabVendor).toHaveAttribute('aria-selected', 'true');
    expect(tabInternal).toHaveAttribute('aria-selected', 'false');

    // Item Vendor tab: shows vendor items of all ItemTypes, hiding Company items
    const tablePanel = screen.getByTestId('master-item-crud-modal-table-panel');
    expect(
      await within(tablePanel).findByText('Tepung Terigu Premium')
    ).toBeInTheDocument();
    expect(within(tablePanel).getByText('Cup Sealer 16oz')).toBeInTheDocument();
    expect(
      within(tablePanel).getByText('Booth Gerobak Portable')
    ).toBeInTheDocument();
    expect(
      within(tablePanel).queryByText('Apple Utama Non-Vendor')
    ).not.toBeInTheDocument();
    expect(
      within(tablePanel).queryByText('Gula Company Bahan')
    ).not.toBeInTheDocument();

    const vendorSelect = within(modal).getByLabelText(
      'Pilih Vendor'
    ) as HTMLSelectElement;
    expect(
      Array.from(vendorSelect.options).map((opt) => opt.textContent)
    ).toEqual([
      'Pilih vendor...',
      'CV. Vendor Bahan A',
      'CV. Vendor Bahan B',
      'CV. Vendor Kelengkapan',
      'CV. Vendor Sarpras',
    ]);
    expect(vendorSelect.value).toBe('');

    const vendorTypeSelect = within(modal).getByLabelText(
      'Tipe Item'
    ) as HTMLSelectElement;
    expect(vendorTypeSelect).not.toBeDisabled();
    expect(vendorTypeSelect.value).toBe('Bahan');
    expect(
      Array.from(vendorTypeSelect.options).map((opt) => opt.textContent)
    ).toEqual(['Pilih tipe item...', 'Bahan', 'Kelengkapan', 'Sarpras']);

    // Create vendor item with selected ItemType Kelengkapan
    fireEvent.change(vendorSelect, { target: { value: '12' } });
    fireEvent.change(vendorTypeSelect, { target: { value: 'Kelengkapan' } });
    fireEvent.change(within(modal).getByLabelText('Kode Item'), {
      target: { value: 'KLP-002' },
    });
    fireEvent.change(within(modal).getByLabelText('Nama Item'), {
      target: { value: 'Sedotan Steril' },
    });
    fireEvent.click(within(modal).getByRole('button', { name: 'Tambah' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(apiClient.createItem).toHaveBeenCalledWith({
        packet_vendor_id: 12,
        code: 'KLP-002',
        name: 'Sedotan Steril',
        type: 'Kelengkapan',
      });
      expect(
        within(tablePanel).getByText('Sedotan Steril')
      ).toBeInTheDocument();
    });

    // Update vendor item including switching vendor & ItemType
    fireEvent.click(within(modal).getByTestId('edit-row-201'));
    fireEvent.change(vendorSelect, { target: { value: '10' } });
    fireEvent.change(vendorTypeSelect, { target: { value: 'Sarpras' } });
    fireEvent.change(within(modal).getByLabelText('Kode Item'), {
      target: { value: '' },
    });
    fireEvent.change(within(modal).getByLabelText('Nama Item'), {
      target: { value: 'Rak Stainless' },
    });
    fireEvent.click(within(modal).getByRole('button', { name: 'Perbarui' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(apiClient.updateItem).toHaveBeenCalledWith(201, {
        packet_vendor_id: 10,
        code: null,
        name: 'Rak Stainless',
        type: 'Sarpras',
      });
      expect(within(tablePanel).getByText('Rak Stainless')).toBeInTheDocument();
    });

    // Delete vendor item
    fireEvent.click(within(modal).getByTestId('delete-row-201'));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(apiClient.deleteItem).toHaveBeenCalledWith(201);
      expect(
        within(tablePanel).queryByText('Rak Stainless')
      ).not.toBeInTheDocument();
    });

    // 4. Switch to Item Internal tab inside the same modal
    fireEvent.click(tabInternal);
    expect(tabInternal).toHaveAttribute('aria-selected', 'true');

    expect(
      await within(tablePanel).findByText('Apple Utama Non-Vendor')
    ).toBeInTheDocument();
    expect(
      within(tablePanel).getByText('Gula Company Bahan')
    ).toBeInTheDocument();
    expect(
      within(tablePanel).queryByText('Tepung Terigu Premium')
    ).not.toBeInTheDocument();

    const companySelect = within(modal).getByLabelText(
      'Pilih Perusahaan'
    ) as HTMLSelectElement;
    expect(companySelect).toBeDisabled();
    expect(companySelect.value).toBe('1');
    expect(Array.from(companySelect.options).map((o) => o.textContent)).toEqual([
      'Pilih perusahaan...',
      'PT. Slaras Nusa Foodlab',
    ]);

    const internalTypeSelect = within(modal).getByLabelText(
      'Tipe Item'
    ) as HTMLSelectElement;
    expect(internalTypeSelect).not.toBeDisabled();
    expect(internalTypeSelect.value).toBe('Bahan');
    expect(
      Array.from(internalTypeSelect.options).map((o) => o.textContent)
    ).toEqual(['Pilih tipe item...', 'Bahan', 'Kelengkapan', 'Sarpras']);

    // Create internal item with ItemType Sarpras
    fireEvent.change(internalTypeSelect, { target: { value: 'Sarpras' } });
    fireEvent.change(within(modal).getByLabelText('Kode Item'), {
      target: { value: 'INT-SRP-02' },
    });
    fireEvent.change(within(modal).getByLabelText('Nama Item'), {
      target: { value: 'Timbangan Digital Internal' },
    });
    fireEvent.click(within(modal).getByRole('button', { name: 'Tambah' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(apiClient.createItem).toHaveBeenCalledWith({
        company_id: 1,
        code: 'INT-SRP-02',
        name: 'Timbangan Digital Internal',
        type: 'Sarpras',
      });
      expect(
        within(tablePanel).getByText('Timbangan Digital Internal')
      ).toBeInTheDocument();
    });

    // Update internal item
    fireEvent.click(within(modal).getByTestId('edit-row-202'));
    fireEvent.change(internalTypeSelect, { target: { value: 'Kelengkapan' } });
    fireEvent.change(within(modal).getByLabelText('Nama Item'), {
      target: { value: 'Kardus Packing Internal' },
    });
    fireEvent.click(within(modal).getByRole('button', { name: 'Perbarui' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(apiClient.updateItem).toHaveBeenCalledWith(202, {
        company_id: 1,
        code: 'INT-SRP-02',
        name: 'Kardus Packing Internal',
        type: 'Kelengkapan',
      });
    });

    // Delete internal item
    fireEvent.click(within(modal).getByTestId('delete-row-202'));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(apiClient.deleteItem).toHaveBeenCalledWith(202);
    });

    // Close modal
    fireEvent.click(
      within(modal).getByRole('button', { name: 'Tutup Modal' })
    );
    expect(
      screen.queryByTestId('master-item-crud-modal')
    ).not.toBeInTheDocument();
  });
});
