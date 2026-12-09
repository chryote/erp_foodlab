import { type PropsWithChildren } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '@/api/client';
import {
  useInfiniteKabupatenKotasQuery,
  useInfiniteKecamatansQuery,
  useInfiniteKelurahansQuery,
  useInfiniteProvinsiQuery,
} from '@/lib/cmoResources';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('CMO region queries', () => {
  it('fetches all regions without pagination only when requested', async () => {
    vi.spyOn(apiClient, 'fetchProvinsi').mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.spyOn(apiClient, 'fetchKabupatenKotas').mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.spyOn(apiClient, 'fetchKecamatans').mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.spyOn(apiClient, 'fetchKelurahans').mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    );

    const { result } = renderHook(
      () => ({
        allProvinsi: useInfiniteProvinsiQuery('', true, 'shorthand', true),
        paginatedProvinsi: useInfiniteProvinsiQuery('', true),
        allKabupaten: useInfiniteKabupatenKotasQuery(
          1,
          '',
          true,
          'shorthand',
          true
        ),
        allKecamatan: useInfiniteKecamatansQuery(
          2,
          '',
          true,
          'shorthand',
          true
        ),
        allKelurahan: useInfiniteKelurahansQuery(
          3,
          '',
          true,
          'shorthand',
          true
        ),
      }),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.allProvinsi.isSuccess).toBe(true);
      expect(result.current.paginatedProvinsi.isSuccess).toBe(true);
      expect(result.current.allKabupaten.isSuccess).toBe(true);
      expect(result.current.allKecamatan.isSuccess).toBe(true);
      expect(result.current.allKelurahan.isSuccess).toBe(true);
    });

    const allProvinsiParams = vi.mocked(apiClient.fetchProvinsi).mock.calls
      .map(([params]) => params)
      .find((params) => params?.sort === 'shorthand,id');
    expect(allProvinsiParams).toEqual({
      search: undefined,
      sort: 'shorthand,id',
    });
    expect(allProvinsiParams).not.toHaveProperty('page');
    expect(allProvinsiParams).not.toHaveProperty('per_page');
    expect(apiClient.fetchProvinsi).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, per_page: 20 })
    );

    expect(apiClient.fetchKabupatenKotas).toHaveBeenCalledWith({
      provinsi_id: 1,
      search: undefined,
      sort: 'shorthand,id',
    });
    expect(apiClient.fetchKecamatans).toHaveBeenCalledWith({
      kabupaten_kota_id: 2,
      search: undefined,
      sort: 'shorthand,id',
    });
    expect(apiClient.fetchKelurahans).toHaveBeenCalledWith({
      kecamatan_id: 3,
      search: undefined,
      sort: 'shorthand,id',
    });
  });
});
