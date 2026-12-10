import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '../api/client';
import { MasterItemCrudModal } from '../modules/cpo/MasterItemCrudModal';

vi.mock('../api/client');

describe('MasterItemCrudModal vendor-only flow', () => {
  const company: apiClient.Company = {
    id: 1,
    name: 'PT. Slaras Nusa Foodlab',
    series: 1,
    type: 'Utama',
  };

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(apiClient.fetchCpoEnums).mockResolvedValue({
      data: {
        item_type: [
          { value: 'Bahan', nama: 'Bahan' },
          { value: 'Kelengkapan', nama: 'Kelengkapan' },
          { value: 'Sarpras', nama: 'Sarpras' },
        ],
      },
    });
    vi.mocked(apiClient.fetchPacketVendors).mockResolvedValue({
      data: [{ id: 7, company_owner_id: 1, name: 'CV. Vendor A', type: 'Bahan' }],
      meta: { count: 1 },
    });
  });

  it('only shows Item Vendor and excludes company-owned items', async () => {
    vi.mocked(apiClient.fetchItems).mockResolvedValue({
      data: [
        {
          id: 11,
          company_id: 1,
          packet_vendor_id: null,
          code: 'ITM-011',
          name: 'Item Internal',
          type: 'Bahan',
        },
        {
          id: 12,
          company_id: null,
          packet_vendor_id: 7,
          code: 'ITM-012',
          name: 'Item Vendor',
          type: 'Kelengkapan',
          packet_vendor: {
            id: 7,
            company_owner_id: 1,
            name: 'CV. Vendor A',
            type: 'Bahan',
          },
        },
      ],
      meta: { count: 2 },
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MasterItemCrudModal
          isOpen
          pageMode
          company={company}
          companies={[company]}
          onClose={() => undefined}
        />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(
        screen.getByTestId('master-item-crud-modal-page')
      ).toBeInTheDocument();
    });

    expect(screen.getByTestId('master-item-tab-vendor')).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(
      screen.queryByTestId('master-item-tab-internal')
    ).not.toBeInTheDocument();
    expect(await screen.findByText('Item Vendor')).toBeInTheDocument();
    expect(screen.queryByText('Item Internal')).not.toBeInTheDocument();

    const vendorTypeSelect = screen.getByLabelText(
      'Tipe Item'
    ) as HTMLSelectElement;
    expect(Array.from(vendorTypeSelect.options).map((option) => option.value)).toEqual([
      '',
      'Bahan',
      'Kelengkapan',
      'Sarpras',
    ]);
  });
});
