import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import * as apiClient from '../api/client';
import { MasterPresensiCrudModal } from '../modules/cho/MasterPresensiCrudModal';

vi.mock('../api/client');

describe('MasterPresensiCrudModal sorting', () => {
  it('keeps shift requests on a supported sort when switching to assignments', async () => {
    vi.mocked(apiClient.fetchEmployeeShifts).mockResolvedValue({
      data: [],
      meta: { count: 0, last_page: 1 },
    });
    vi.mocked(apiClient.fetchEmployeeShiftAssignments).mockResolvedValue({
      data: [],
      meta: { count: 0, last_page: 1 },
    });
    vi.mocked(apiClient.fetchEmployees).mockResolvedValue({
      data: [],
      meta: { count: 0, last_page: 1 },
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <MasterPresensiCrudModal
          isOpen
          pageMode
          company={{ id: 1, name: 'Company', series: 1 }}
          onClose={vi.fn()}
        />
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByTestId('master-presensi-tab-assignment'));
    await waitFor(() =>
      expect(
        screen.getByTestId('master-presensi-tab-assignment')
      ).toHaveAttribute('aria-selected', 'true')
    );

    const shiftQueries = queryClient
      .getQueryCache()
      .findAll({ queryKey: ['cho', 'hr', 'employee-shifts', 'infinite', 1] });
    const allowedSorts = new Set([
      'id',
      'code',
      'name',
      'start_time',
      'created_at',
    ]);
    expect(shiftQueries.length).toBeGreaterThan(0);
    expect(
      shiftQueries.every((query) =>
        String(query.queryKey[5])
          .split(',')
          .every((sort) => allowedSorts.has(sort.replace(/^-/, '')))
      )
    ).toBe(true);
  });
});
