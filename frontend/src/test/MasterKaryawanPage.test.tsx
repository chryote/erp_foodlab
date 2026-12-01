import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '@/api/client';
import ChoMasterKaryawanPage from '@/pages/menu/CHO/INPUT_SDM/master-karyawan';

vi.mock('@/api/client');

const listResponse = <T,>(data: T[]) => ({
  data,
  meta: { count: data.length, total: data.length, page: 1, per_page: 50, last_page: 1 },
});

describe('Master Karyawan page', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(apiClient.fetchEmployeePositions).mockResolvedValue(
      listResponse([{ id: 1, code: 'POS-01', name: 'Analis' }])
    );
    vi.mocked(apiClient.fetchEmploymentStatuses).mockResolvedValue(
      listResponse([{ id: 2, code: 'STATUS-01', name: 'Tetap' }])
    );
    vi.mocked(apiClient.fetchPayrollGrades).mockResolvedValue(
      listResponse([
        {
          id: 3,
          grade: 1,
          sub_grade: 'A',
          base_salary: 5000000,
          position_allowance: 0,
          total_gross: 5000000,
          bpjs_kesehatan_company: 200000,
          bpjs_kesehatan_employee: 50000,
          bpjs_ketenagakerjaan_company: 197000,
          bpjs_ketenagakerjaan_employee: 100000,
          net_employee_received: 4850000,
          total_company_cost: 5397000,
        },
      ])
    );
    vi.mocked(apiClient.fetchTaxStatuses).mockResolvedValue(
      listResponse([{ id: 4, code: 'TAX-01', name: 'TK/0' }])
    );
    vi.mocked(apiClient.createEmployeePosition).mockImplementation(
      async (payload) => ({ data: { id: 5, ...payload } })
    );
    vi.mocked(apiClient.createEmploymentStatus).mockImplementation(
      async (payload) => ({ data: { id: 6, ...payload } })
    );
    vi.mocked(apiClient.createPayrollGrade).mockImplementation(
      async (payload) => ({
        data: {
          id: 7,
          ...payload,
          grade: payload.grade,
          sub_grade: payload.sub_grade,
          base_salary: payload.base_salary,
          position_allowance: payload.position_allowance ?? 0,
          total_gross: payload.base_salary,
          bpjs_kesehatan_company: 0,
          bpjs_kesehatan_employee: 0,
          bpjs_ketenagakerjaan_company: 0,
          bpjs_ketenagakerjaan_employee: 0,
          net_employee_received: 0,
          total_company_cost: 0,
        },
      })
    );
    vi.mocked(apiClient.createTaxStatus).mockImplementation(
      async (payload) => ({ data: { id: 8, ...payload } })
    );
  });

  it('submits codes for non-payroll master data only', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <ChoMasterKaryawanPage />
      </QueryClientProvider>
    );

    const form = screen.getByTestId('master-karyawan-form');
    await screen.findByText('Analis');
    const positionEditButton = screen.getByRole('button', {
      name: 'Ubah Analis',
    });
    const positionDeleteButton = screen.getByRole('button', {
      name: 'Hapus Analis',
    });
    expect(positionEditButton).toHaveClass('h-8', 'w-8', 'p-0');
    expect(positionDeleteButton).toHaveClass('h-8', 'w-8', 'p-0');
    expect(positionEditButton.querySelector('svg')).toBeInTheDocument();
    expect(positionDeleteButton.querySelector('svg')).toBeInTheDocument();
    fireEvent.change(within(form).getByTestId('master-karyawan-code'), {
      target: { value: 'POS-NEW' },
    });
    fireEvent.change(within(form).getByTestId('master-karyawan-name'), {
      target: { value: 'Supervisor' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Tambah' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() => {
      expect(apiClient.createEmployeePosition).toHaveBeenCalledWith({
        code: 'POS-NEW',
        name: 'Supervisor',
      });
    });

    fireEvent.click(screen.getByTestId('master-karyawan-tab-status'));
    await screen.findByText('Tetap');
    fireEvent.change(within(form).getByTestId('master-karyawan-code'), {
      target: { value: 'STATUS-NEW' },
    });
    fireEvent.change(within(form).getByTestId('master-karyawan-name'), {
      target: { value: 'Kontrak' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Tambah' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() => {
      expect(apiClient.createEmploymentStatus).toHaveBeenCalledWith({
        code: 'STATUS-NEW',
        name: 'Kontrak',
      });
    });

    fireEvent.click(screen.getByTestId('master-karyawan-tab-grade'));
    expect(
      await screen.findByRole('columnheader', { name: 'Sub Grade' })
    ).toBeInTheDocument();
    expect(
      within(form).queryByTestId('master-karyawan-code')
    ).not.toBeInTheDocument();
    fireEvent.change(within(form).getByTestId('master-karyawan-grade'), {
      target: { value: '2' },
    });
    fireEvent.change(within(form).getByTestId('master-karyawan-sub-grade'), {
      target: { value: 'B' },
    });
    fireEvent.change(within(form).getByTestId('master-karyawan-base-salary'), {
      target: { value: '7000000' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Tambah' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() => {
      expect(apiClient.createPayrollGrade).toHaveBeenCalledWith({
        grade: 2,
        sub_grade: 'B',
        level_label: null,
        base_salary: 7000000,
        position_allowance: 0,
      });
    });

    fireEvent.click(screen.getByTestId('master-karyawan-tab-pajak'));
    await screen.findByText('TK/0');
    fireEvent.change(within(form).getByTestId('master-karyawan-code'), {
      target: { value: 'TAX-NEW' },
    });
    fireEvent.change(within(form).getByTestId('master-karyawan-name'), {
      target: { value: 'K/0' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Tambah' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() => {
      expect(apiClient.createTaxStatus).toHaveBeenCalledWith({
        code: 'TAX-NEW',
        name: 'K/0',
      });
    });
  });
});
