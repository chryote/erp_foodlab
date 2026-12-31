import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '@/api/client';
import { createAppQueryClient } from '@/lib/cfoResources';
import CmoMasterBrandPage from '@/modules/CMO/pages/master_brand';

vi.mock('@/api/client');

describe('CMO Master Brand page', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('lists, creates, updates, and deletes brands via the ERP API', async () => {
    let brands: apiClient.Brand[] = [
      { id: 1, name: 'Ossitea', outlets_count: 2 },
    ];

    vi.mocked(apiClient.fetchBrands).mockImplementation(async () => ({
      data: [...brands],
      meta: {
        count: brands.length,
        total: brands.length,
        page: 1,
        per_page: 10,
        last_page: 1,
      },
    }));

    vi.mocked(apiClient.createBrand).mockImplementation(async (payload) => {
      const created: apiClient.Brand = {
        id: 2,
        name: payload.name,
        outlets_count: 0,
      };
      brands = [...brands, created];
      return { data: created };
    });

    vi.mocked(apiClient.updateBrand).mockImplementation(
      async (id, payload) => {
        const updated: apiClient.Brand = {
          id,
          name: payload.name,
          outlets_count: 0,
        };
        brands = brands.map((item) => (item.id === id ? updated : item));
        return { data: updated };
      }
    );

    vi.mocked(apiClient.deleteBrand).mockImplementation(async (id) => {
      brands = brands.filter((item) => item.id !== id);
      return { message: 'Brand deleted successfully.' };
    });

    render(
      <QueryClientProvider client={createAppQueryClient()}>
        <CmoMasterBrandPage />
      </QueryClientProvider>
    );

    expect(await screen.findByText('Ossitea')).toBeInTheDocument();

    const form = screen.getByTestId('master-brand-crud-form');
    fireEvent.change(screen.getByLabelText('Nama Brand'), {
      target: { value: 'Kopiko' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Tambah' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(apiClient.createBrand).toHaveBeenCalledWith({ name: 'Kopiko' });
    });
    expect(await screen.findByText('Kopiko')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('edit-row-2'));
    fireEvent.change(screen.getByLabelText('Nama Brand'), {
      target: { value: 'Kopiko Express' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Perbarui' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(apiClient.updateBrand).toHaveBeenCalledWith(2, {
        name: 'Kopiko Express',
      });
    });
    expect(await screen.findByText('Kopiko Express')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('delete-row-2'));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(apiClient.deleteBrand).toHaveBeenCalledWith(2);
    });
    await waitFor(() => {
      expect(screen.queryByText('Kopiko Express')).not.toBeInTheDocument();
    });
  });
});
