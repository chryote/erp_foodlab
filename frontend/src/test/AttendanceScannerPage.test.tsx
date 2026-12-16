import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '@/api/client';
import { DEFAULT_CHO_ENUMS } from '@/lib/choResources';
import { DEFAULT_CDO_MODULE } from '@/modules/CDO/CdoModuleCard';
import { DEFAULT_CFO_MODULE } from '@/modules/CFO/CfoModuleCard';
import { DEFAULT_CHO_MODULE } from '@/modules/CHO/ChoModuleCard';
import { DEFAULT_CMO_MODULE } from '@/modules/CMO/CmoModuleCard';
import { DEFAULT_CPO_MODULE } from '@/modules/CPO/CpoModuleCard';
import { ViewKaryawanModal } from '@/modules/CHO/ViewKaryawanModal';
import { AttendanceScannerPage } from '@/pages/AttendanceScannerPage';
import { AttendanceDashboardPage } from '@/pages/AttendanceDashboardPage';
import DashboardFlowSimulator from '@/pages/DashboardFlowSimulator';

vi.mock('../api/client');

let originalWakeLockDescriptor: PropertyDescriptor | undefined;

function renderAttendanceFlow(initialEntry = '/dashboard-flow-simulator') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route
            path="/dashboard-flow-simulator"
            element={<DashboardFlowSimulator />}
          />
          <Route
            path="/attendance"
            element={<AttendanceScannerPage />}
          />
          <Route
            path="/cho/:companyId/presensi"
            element={<AttendanceDashboardPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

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
    originalWakeLockDescriptor = Object.getOwnPropertyDescriptor(
      navigator,
      'wakeLock'
    );
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    window.localStorage.setItem('erp_foodlab.auth_token', 'test-token');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (originalWakeLockDescriptor) {
      Object.defineProperty(navigator, 'wakeLock', originalWakeLockDescriptor);
    } else {
      Reflect.deleteProperty(navigator, 'wakeLock');
    }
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

  it('navigates to /attendance, scans QR codes, dismisses scan success, and auto-clears it after five seconds', async () => {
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
        name: 'Super Admin Absensi',
        email: 'superadmin@foodlab.test',
        roles: ['superadmin'],
        permissions: [],
        is_superadmin: true,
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

    renderAttendanceFlow();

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
    fireEvent.click(
      within(scannerPage).getByTestId('attendance-scan-success-dismiss')
    );
    expect(
      within(scannerPage).queryByTestId('attendance-scan-success')
    ).not.toBeInTheDocument();
    expect(within(scannerPage).getByTestId('attendance-qr-scan-form')).not.toHaveClass(
      'sr-only'
    );
    expect(qrInput).toHaveValue('');

    const table = await within(scannerPage).findByRole('table');
    // Verify requested DataTable column headers
    for (const headerText of [
      'Pegawai',
      'Perusahaaan',
      'Tim',
      'Jam Presensi Masuk',
      'Jam Presensi Pulang',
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
      expect(within(table).getByText('08:02')).toBeInTheDocument();
      expect(within(table).getByText('17:15')).toBeInTheDocument();
    });
    await waitFor(
      () => {
        expect(
          within(scannerPage).queryByTestId('attendance-scan-success')
        ).not.toBeInTheDocument();
      },
      { timeout: 6500 }
    );
  }, 15000);

  it('searches, sorts, and lazy loads the dashboard attendance table', async () => {
    const today = getTodayDateString();
    vi.stubGlobal('IntersectionObserver', undefined);
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 1,
        name: 'Super Admin Absensi',
        email: 'superadmin@foodlab.test',
        roles: ['superadmin'],
        permissions: [],
        is_superadmin: true,
      },
    });
    vi.mocked(apiClient.fetchEmployeeAttendances).mockImplementation(
      async (params) => {
        const page = params?.page ?? 1;
        const makeAttendance = (id: number): apiClient.EmployeeAttendance => ({
          id,
          company_id: 1,
          employee_id: id,
          attendance_date: today,
          late_minutes: 0,
          overtime_minutes: 0,
          status: 'late',
          employee: {
            id,
            company_id: 1,
            name: `Pegawai ${id}`,
            employee_attendance_code: `EMP-${id}`,
          },
        });

        return {
          data:
            page === 1
              ? Array.from({ length: 20 }, (_, index) =>
                  makeAttendance(index + 1)
                )
              : [makeAttendance(21)],
          meta: {
            count: 21,
            total: 21,
            page,
            per_page: 20,
            last_page: 2,
          },
        };
      }
    );

    renderAttendanceFlow('/cho/1/presensi');

    const searchInput = await screen.findByLabelText('Cari absensi hari ini');
    fireEvent.change(searchInput, { target: { value: 'Pegawai' } });

    await waitFor(() => {
      expect(apiClient.fetchEmployeeAttendances).toHaveBeenCalledWith(
        expect.objectContaining({
          attendance_date: today,
          page: 1,
          per_page: 20,
          search: 'Pegawai',
          sort: '-clock_in_at,-id',
        })
      );
    });
    expect(await screen.findByText('Pegawai 1')).toBeInTheDocument();

    const table = screen.getByRole('table');
    for (const header of [
      'Pegawai',
      'Perusahaaan',
      'Tim',
      'Jam Presensi Masuk',
      'Jam Presensi Pulang',
    ]) {
      expect(
        within(table).getByRole('columnheader', { name: header })
      ).toBeInTheDocument();
    }

    fireEvent.click(
      within(table).getByRole('button', { name: 'Urutkan Jam Presensi Masuk' })
    );
    await waitFor(() => {
      expect(apiClient.fetchEmployeeAttendances).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 1,
          per_page: 20,
          search: 'Pegawai',
          sort: 'clock_in_at,-id',
        })
      );
    });
    expect(await screen.findByText('Pegawai 1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Urutkan Pegawai' }));
    await waitFor(() => {
      expect(apiClient.fetchEmployeeAttendances).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 1,
          per_page: 20,
          search: 'Pegawai',
          sort: 'employee_name,-id',
        })
      );
    });
    expect(await screen.findByText('Pegawai 1')).toBeInTheDocument();

    const scrollContainer = screen.getByTestId('attendance-today-scroll');
    Object.defineProperties(scrollContainer, {
      scrollHeight: { configurable: true, value: 1000 },
      scrollTop: { configurable: true, value: 900 },
      clientHeight: { configurable: true, value: 100 },
    });
    act(() => {
      fireEvent.scroll(scrollContainer);
    });

    await waitFor(() => {
      expect(apiClient.fetchEmployeeAttendances).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 2,
          per_page: 20,
          search: 'Pegawai',
          sort: 'employee_name,-id',
        })
      );
    });
    expect(await screen.findByText('Pegawai 21')).toBeInTheDocument();
  });

  it('shows an authorized non-superadmin only their personal QR code', async () => {
    const today = getTodayDateString();
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 3,
        name: 'Ayu Pratiwi',
        email: 'ayu@foodlab.test',
        roles: ['staff'],
        permissions: ['menu.cho.scanner_absensi'],
        is_superadmin: false,
        employee: {
          id: 31,
          company_id: 1,
          name: 'Ayu Pratiwi',
          employee_attendance_code: 'EMP-AYU-31',
        },
      },
    });
    vi.mocked(apiClient.fetchEmployeeAttendances).mockResolvedValue({
      data: [
        {
          id: 501,
          company_id: 1,
          employee_id: 31,
          attendance_date: today,
          clock_in_at: new Date(`${today}T08:02:00`).toISOString(),
          clock_out_at: null,
          late_minutes: 0,
          overtime_minutes: 0,
          status: 'present',
        },
      ],
      meta: { count: 1 },
    });

    renderAttendanceFlow('/cho/1/presensi');

    const qrCode = await screen.findByTestId('attendance-user-qr');
    expect(qrCode).toHaveAttribute('role', 'img');
    expect(qrCode).toHaveAttribute('viewBox');
    expect(qrCode).not.toHaveTextContent('EMP-AYU-31');
    expect(qrCode).toHaveClass('max-h-full', 'max-w-full');
    expect(screen.getByTestId('attendance-scanner-page')).toHaveClass(
      'h-[calc(100dvh-10rem)]',
      'overflow-hidden'
    );
    expect(
      await screen.findByTestId('attendance-clock-in-status')
    ).toHaveTextContent('Sudah • 08:02');
    expect(screen.getByTestId('attendance-clock-out-status')).toHaveTextContent(
      'Belum'
    );
    expect(screen.getByTestId('attendance-brightness-hint')).toHaveTextContent(
      'Atur kecerahan layar perangkat secara manual'
    );
    expect(apiClient.fetchEmployeeAttendances).toHaveBeenCalledWith({
      employee_id: 31,
      attendance_date: today,
      per_page: 1,
    });
    expect(screen.queryByTestId('attendance-qr-scan-form')).not.toBeInTheDocument();
    expect(apiClient.scanEmployeeAttendance).not.toHaveBeenCalled();
  });

  it('can refocus the hidden scanner input from the dashboard view', async () => {
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 1,
        name: 'Super Admin Absensi',
        email: 'superadmin@foodlab.test',
        roles: ['superadmin'],
        permissions: [],
        is_superadmin: true,
      },
    });
    vi.mocked(apiClient.fetchEmployeeAttendances).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });

    renderAttendanceFlow('/cho/1/presensi');

    const qrInput = await screen.findByTestId('attendance-qr-input');
    const activateScannerButton = screen.getByTestId(
      'attendance-focus-scanner-btn'
    );
    expect(activateScannerButton).toHaveTextContent('Scanner aktif');
    expect(activateScannerButton).toHaveClass('text-emerald-600');
    expect(activateScannerButton.querySelector('svg')).toHaveClass(
      'size-4',
      'shrink-0'
    );
    expect(activateScannerButton.parentElement).toHaveClass('flex-wrap');
    expect(screen.getByTestId('attendance-scan-status')).toHaveClass(
      'min-w-0',
      'flex-1'
    );

    act(() => {
      qrInput.blur();
    });
    expect(activateScannerButton).toHaveTextContent('Aktifkan scanner');
    expect(activateScannerButton).toHaveClass('bg-primary');

    fireEvent.click(activateScannerButton);
    expect(qrInput).toHaveFocus();
    expect(activateScannerButton).toHaveTextContent('Scanner aktif');
  });

  it('keeps the screen awake for QR users and superadmins when supported', async () => {
    const requestWakeLock = vi.fn().mockResolvedValue({
      released: false,
      release: vi.fn(),
    });
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: { request: requestWakeLock },
    });
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValueOnce({
      data: {
        id: 3,
        name: 'Ayu Pratiwi',
        email: 'ayu@foodlab.test',
        roles: ['staff'],
        permissions: ['menu.cho.scanner_absensi'],
        is_superadmin: false,
        employee: {
          id: 31,
          company_id: 1,
          name: 'Ayu Pratiwi',
          employee_attendance_code: 'EMP-AYU-31',
        },
      },
    });
    vi.mocked(apiClient.fetchEmployeeAttendances).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });

    const personalPage = renderAttendanceFlow('/cho/1/presensi');
    await screen.findByTestId('attendance-user-qr');
    await waitFor(() => {
      expect(requestWakeLock).toHaveBeenNthCalledWith(1, 'screen');
    });
    personalPage.unmount();

    window.localStorage.removeItem('erp_foodlab.auth_user');
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValueOnce({
      data: {
        id: 1,
        name: 'Super Admin Absensi',
        email: 'superadmin@foodlab.test',
        roles: ['superadmin'],
        permissions: [],
        is_superadmin: true,
      },
    });

    const superAdminPage = renderAttendanceFlow('/cho/1/presensi');
    await screen.findByTestId('attendance-qr-input');
    await waitFor(() => {
      expect(requestWakeLock).toHaveBeenNthCalledWith(2, 'screen');
    });
    superAdminPage.unmount();
  });

  it('shows a device hint when screen wake lock is unavailable', async () => {
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 1,
        name: 'Super Admin Absensi',
        email: 'superadmin@foodlab.test',
        roles: ['superadmin'],
        permissions: [],
        is_superadmin: true,
      },
    });
    vi.mocked(apiClient.fetchEmployeeAttendances).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });

    renderAttendanceFlow('/cho/1/presensi');

    expect(
      await screen.findByTestId('attendance-wake-lock-unavailable')
    ).toHaveTextContent(
      'Layar perangkat perlu tetap dalam kondisi menyala agar QR dapat dipindai.'
    );
  });

  it('shows an error when the scanner rejects a QR code', async () => {
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 1,
        name: 'Super Admin Absensi',
        email: 'superadmin@foodlab.test',
        roles: ['superadmin'],
        permissions: [],
        is_superadmin: true,
      },
    });
    vi.mocked(apiClient.fetchEmployeeAttendances).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.mocked(apiClient.scanEmployeeAttendance).mockImplementation(
      async () =>
        new Promise((_, reject) => {
          setTimeout(() => reject(new Error('Kode QR tidak valid.')), 200);
        })
    );

    renderAttendanceFlow('/attendance');

    const qrInput = await screen.findByTestId('attendance-qr-input');
    fireEvent.change(qrInput, { target: { value: 'INVALID-CODE' } });
    fireEvent.submit(screen.getByTestId('attendance-qr-scan-form'));
    expect(await screen.findByTestId('attendance-scan-error')).toHaveTextContent(
      'Gagal mencatat absensi melalui kode QR.'
    );
    fireEvent.click(screen.getByTestId('attendance-scan-error-dismiss'));
    expect(screen.queryByTestId('attendance-scan-error')).not.toBeInTheDocument();
  });

  it('dismisses scan failures and returns to ready after five seconds', async () => {
    const alreadyCompletedMessage =
      'Attendance for this employee on the specified date already has both clock-in and clock-out recorded.';
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 1,
        name: 'Super Admin Absensi',
        email: 'superadmin@foodlab.test',
        roles: ['superadmin'],
        permissions: [],
        is_superadmin: true,
      },
    });
    vi.mocked(apiClient.fetchEmployeeAttendances).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.mocked(apiClient.scanEmployeeAttendance).mockRejectedValue(
      new Error(
        `Failed to scan employee attendance: 422 - ${alreadyCompletedMessage}`
      )
    );

    renderAttendanceFlow('/cho/1/presensi');

    const scannerInput = await screen.findByTestId('attendance-qr-input');
    fireEvent.change(scannerInput, { target: { value: 'BagusOutlet7' } });
    fireEvent.submit(screen.getByTestId('attendance-qr-scan-form'));

    expect(await screen.findByTestId('attendance-scan-error')).toHaveTextContent(
      'Presensi hadir dan pulang sudah tercatat untuk tanggal ini.'
    );
    expect(screen.getByTestId('attendance-scan-status')).toHaveTextContent(
      'Failed'
    );
    fireEvent.click(screen.getByTestId('attendance-scan-error-dismiss'));
    expect(screen.queryByTestId('attendance-scan-error')).not.toBeInTheDocument();
    expect(screen.getByTestId('attendance-scan-status')).toHaveTextContent(
      'Ready to scan'
    );
    expect(scannerInput).toHaveValue('');

    fireEvent.change(scannerInput, {
      target: { value: 'BuSTAFFB0002DiLokasi0005' },
    });
    fireEvent.submit(screen.getByTestId('attendance-qr-scan-form'));

    await waitFor(() => {
      expect(apiClient.scanEmployeeAttendance).toHaveBeenNthCalledWith(2, {
        employee_attendance_code: 'BuSTAFFB0002DiLokasi0005',
        attendance_date: getTodayDateString(),
      });
    });
    expect(await screen.findByTestId('attendance-scan-error')).toBeInTheDocument();
    await waitFor(
      () => {
        expect(
          screen.queryByTestId('attendance-scan-error')
        ).not.toBeInTheDocument();
        expect(
          screen.getByTestId('attendance-scan-status')
        ).toHaveTextContent('Ready to scan');
      },
      { timeout: 6500 }
    );
  }, 15000);

  it('shows "HRD belum assign shift" alert when scanning an employee without a shift assignment', async () => {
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
        id: 1,
        name: 'Super Admin Absensi',
        email: 'superadmin@foodlab.test',
        roles: ['superadmin'],
        permissions: [],
        is_superadmin: true,
      },
    });
    vi.mocked(apiClient.fetchEmployeeAttendances).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.mocked(apiClient.scanEmployeeAttendance).mockRejectedValue(
      new Error(
        'Failed to scan employee attendance: 422 - HRD belum assign shift'
      )
    );

    renderAttendanceFlow();

    const openScannerBtn = await screen.findByTestId('open-attendance-scanner-btn');
    fireEvent.click(openScannerBtn);

    const qrInput = await screen.findByTestId('attendance-qr-input');
    fireEvent.change(qrInput, { target: { value: 'RINA-NOSHIFT' } });
    fireEvent.submit(screen.getByTestId('attendance-qr-scan-form'));

    expect(await screen.findByTestId('attendance-scan-error')).toHaveTextContent(
      'HRD belum assign shift'
    );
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

    const { unmount } = renderAttendanceFlow();

    await screen.findByTestId('company-tab-1');
    expect(
      screen.queryByTestId('open-attendance-scanner-btn')
    ).not.toBeInTheDocument();

    unmount();

    renderAttendanceFlow('/attendance');

    expect(
      await screen.findByTestId('attendance-scanner-unauthorized')
    ).toBeInTheDocument();
    expect(apiClient.fetchEmployeeAttendances).not.toHaveBeenCalled();
  });
});
