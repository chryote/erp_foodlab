import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import * as apiClient from '../api/client';
import { DEFAULT_CHO_ENUMS } from '../lib/choResources';
import { DEFAULT_CDO_MODULE } from '../modules/CDO/CdoModuleCard';
import { DEFAULT_CFO_MODULE } from '../modules/CFO/CfoModuleCard';
import { DEFAULT_CHO_MODULE } from '../modules/CHO/ChoModuleCard';
import { DEFAULT_CMO_MODULE } from '../modules/CMO/CmoModuleCard';
import { DEFAULT_CPO_MODULE } from '../modules/CPO/CpoModuleCard';
import { ViewKaryawanModal } from '../modules/CHO/ViewKaryawanModal';

vi.mock('../api/client');

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

describe('Dedicated QR Attendance Scanner Page & View Karyawan Square QR', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    window.localStorage.setItem('erp_foodlab.auth_token', 'test-token');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('renders square QR code using Kode Absensi inside View Karyawan detail modal', async () => {
    const company: apiClient.Company = {
      id: 1,
      name: 'PT. Slaras Nusa Foodlab',
      series: 1,
    };

    vi.mocked(apiClient.fetchChoEnums).mockResolvedValue({
      data: DEFAULT_CHO_ENUMS,
    });
    vi.mocked(apiClient.fetchActiveCompanyEmployees).mockResolvedValue({
      data: [
        {
          id: 7,
          company_id: 1,
          name: 'Bagus Setiawan',
          employee_attendance_code: 'BagusOutlet7',
          company,
          employee_position: { id: 2, name: 'Outlet' },
          documents: [],
        },
      ],
      meta: { count: 1 },
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ViewKaryawanModal isOpen={true} company={company} onClose={vi.fn()} />
      </QueryClientProvider>
    );

    const detailBtn = await screen.findByTestId('detail-karyawan-row-7');
    fireEvent.click(detailBtn);

    const detailModal = await screen.findByTestId('view-karyawan-detail-modal');
    const qrSection = within(detailModal).getByTestId('view-karyawan-qr-section');
    const qrBox = within(qrSection).getByTestId('view-karyawan-qr-box');

    expect(qrBox).toHaveClass('aspect-square');
    expect(qrBox.querySelector('svg')).not.toBeNull();
    expect(
      within(qrSection).getByTestId('view-karyawan-qr-code-text')
    ).toHaveTextContent('BagusOutlet7');
  });

  it('navigates to /attendance, scans QR codes for clock-in and clock-out, and displays today DataTable with team name', async () => {
    const today = getTodayDateString();
    const company: apiClient.Company = {
      id: 1,
      name: 'PT. Slaras Nusa Foodlab',
      series: 1,
    };
    const employee: apiClient.Employee = {
      id: 7,
      company_id: 1,
      name: 'Bagus Setiawan',
      employee_attendance_code: 'BagusOutlet7',
      team_name: 'Tim Outlet A',
      company,
    };

    let todayAttendances: apiClient.EmployeeAttendance[] = [];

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
    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: [company],
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 1,
        name: 'Admin Absensi',
        email: 'admin@foodlab.test',
        roles: ['cho'],
        permissions: ['menu.cho.scanner_absensi'],
        is_superadmin: false,
      },
    });
    vi.mocked(apiClient.fetchEmployeeAttendances).mockImplementation(async () => ({
      data: [...todayAttendances],
      meta: { count: todayAttendances.length },
    }));
    vi.mocked(apiClient.scanEmployeeAttendance).mockImplementation(
      async (payload) => {
        const existing = todayAttendances.find(
          (row) =>
            row.employee?.employee_attendance_code ===
            payload.employee_attendance_code
        );

        if (!existing) {
          const clockInRow: apiClient.EmployeeAttendance = {
            id: 901,
            company_id: 1,
            employee_id: 7,
            attendance_date: today,
            clock_in_at: new Date(`${today}T08:02:00`).toISOString(),
            clock_out_at: null,
            late_minutes: 0,
            overtime_minutes: 0,
            status: 'present',
            company,
            employee,
          };
          todayAttendances = [clockInRow, ...todayAttendances];
          return { data: clockInRow, meta: { action: 'clock_in' } };
        }

        const clockOutRow: apiClient.EmployeeAttendance = {
          ...existing,
          clock_out_at: new Date(`${today}T17:15:00`).toISOString(),
        };
        todayAttendances = todayAttendances.map((row) =>
          row.id === existing.id ? clockOutRow : row
        );
        return { data: clockOutRow, meta: { action: 'clock_out' } };
      }
    );

    render(
      <MemoryRouter initialEntries={['/dashboard-flow-simulator']}>
        <App />
      </MemoryRouter>
    );

    const openScannerBtn = await screen.findByTestId('open-attendance-scanner-btn');
    fireEvent.click(openScannerBtn);

    const scannerPage = await screen.findByTestId('attendance-scanner-page');
    expect(scannerPage).toBeInTheDocument();
    expect(
      await within(scannerPage).findByTestId('attendance-today-empty')
    ).toBeInTheDocument();

    // 1. Scan for clock-in
    const qrInput = within(scannerPage).getByTestId('attendance-qr-input');
    fireEvent.change(qrInput, { target: { value: 'BagusOutlet7' } });
    fireEvent.submit(
      within(scannerPage).getByTestId('attendance-qr-scan-form')
    );

    await waitFor(() => {
      expect(apiClient.scanEmployeeAttendance).toHaveBeenCalledWith({
        employee_attendance_code: 'BagusOutlet7',
        attendance_date: today,
      });
    });

    expect(
      await within(scannerPage).findByTestId('attendance-scan-success')
    ).toHaveTextContent('Absen Masuk Tercatat');
    expect(qrInput).toHaveValue('');

    const table = await within(scannerPage).findByRole('table');
    // Verify requested DataTable column headers
    for (const headerText of [
      'Nama Pegawai',
      'Nama Perusahaan',
      'Nama Team',
      'Jam Absen Masuk',
      'Jam Absen Keluar',
    ]) {
      expect(
        within(table).getByRole('columnheader', { name: headerText })
      ).toBeInTheDocument();
    }

    await waitFor(() => {
      expect(within(table).getByText('Bagus Setiawan')).toBeInTheDocument();
    });
    expect(
      within(table).getByText('PT. Slaras Nusa Foodlab')
    ).toBeInTheDocument();
    expect(within(table).getByText('Tim Outlet A')).toBeInTheDocument();

    // 2. Scan again for clock-out
    fireEvent.change(qrInput, { target: { value: 'BagusOutlet7' } });
    fireEvent.submit(
      within(scannerPage).getByTestId('attendance-qr-scan-form')
    );

    await waitFor(() => {
      expect(
        within(scannerPage).getByTestId('attendance-scan-success')
      ).toHaveTextContent('Absen Keluar Tercatat');
    });

    // Both clock-in and clock-out times rendered in today's DataTable
    await waitFor(() => {
      expect(within(table).getByText('08:02:00')).toBeInTheDocument();
      expect(within(table).getByText('17:15:00')).toBeInTheDocument();
    });
  });

  it('hides Scanner Absensi button and blocks /attendance when user lacks menu.cho.scanner_absensi', async () => {
    vi.mocked(apiClient.fetchErpModules).mockResolvedValue({
      data: [DEFAULT_CHO_MODULE],
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: [{ id: 1, name: 'PT. Slaras Nusa Foodlab', series: 1 }],
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 2,
        name: 'Input Absensi Only',
        username: 'absensi',
        email: null,
        roles: ['absensi_only'],
        permissions: ['menu.cho.input_absensi'],
        is_superadmin: false,
      },
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/dashboard-flow-simulator']}>
        <App />
      </MemoryRouter>
    );

    await screen.findByTestId('company-tab-1');
    expect(
      screen.queryByTestId('open-attendance-scanner-btn')
    ).not.toBeInTheDocument();

    unmount();

    render(
      <MemoryRouter initialEntries={['/attendance']}>
        <App />
      </MemoryRouter>
    );

    expect(
      await screen.findByTestId('attendance-scanner-unauthorized')
    ).toBeInTheDocument();
    expect(apiClient.fetchEmployeeAttendances).not.toHaveBeenCalled();
  });
});
