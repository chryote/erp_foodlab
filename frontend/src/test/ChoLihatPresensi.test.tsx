import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '@/api/client';
import ChoLihatPresensiPage from '@/modules/CHO/pages/view_presensi';

vi.mock('../api/client');

const route =
  '/cho/1/view_presensi';
const companies: apiClient.Company[] = [
  { id: 1, name: 'PT Slaras Nusa Foodlab', series: 1 },
];
const employees: apiClient.Employee[] = Array.from(
  { length: 11 },
  (_, index) => ({
    id: 101 + index,
    company_id: 1,
    name: index === 0 ? 'Nadia Putri' : `Karyawan ${index + 1}`,
    employee_attendance_code: `EMP-${String(index + 1).padStart(3, '0')}`,
  })
);

function getCurrentMonthDateRange(monthOffset = 0) {
  const now = new Date();
  const month = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const formatDate = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return {
    date_start: formatDate(month),
    date_end: formatDate(
      new Date(month.getFullYear(), month.getMonth() + 1, 0)
    ),
  };
}

class TestResizeObserver implements ResizeObserver {
  constructor(_callback: ResizeObserverCallback) {}

  observe(_target: Element) {}

  unobserve(_target: Element) {}

  disconnect() {}
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route
            path="/cho/:companyId/view_presensi"
            element={<ChoLihatPresensiPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('CHO Lihat Presensi page', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', TestResizeObserver);
    vi.resetAllMocks();
    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: companies,
      meta: { count: companies.length },
    });
    vi.mocked(apiClient.fetchCfoEnums).mockResolvedValue({
      data: { company_type: [] },
    });
    vi.mocked(apiClient.fetchEmployees).mockImplementation(async (params) => {
      const page = Number(params?.page ?? 1);
      return {
        data: page === 2 ? employees.slice(10) : employees.slice(0, 10),
        meta: { count: employees.length, last_page: 2 },
      };
    });

    vi.mocked(apiClient.fetchHolidays).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.mocked(apiClient.fetchEmployeeShiftAssignments).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });

    const today = new Date();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const monthDate = `${today.getFullYear()}-${month}`;
    vi.mocked(apiClient.fetchEmployeeAttendances).mockImplementation(
      async (params) => ({
        data:
          Number(params?.page ?? 1) === 1
            ? [
                {
                  id: 1,
                  company_id: 1,
                  employee_id: 101,
                  attendance_date: `${monthDate}-01`,
                  clock_in_at: `${monthDate}-01T08:03:00`,
                  clock_out_at: `${monthDate}-01T17:05:00`,
                  late_minutes: 0,
                  overtime_minutes: 0,
                  status: 'present',
                  notes: 'Presensi tercatat',
                },
                {
                  id: 2,
                  company_id: 1,
                  employee_id: 101,
                  attendance_date: `${monthDate}-02`,
                  late_minutes: 12,
                  overtime_minutes: 0,
                  status: 'late',
                },
              ]
            : [],
        meta: { count: 2, last_page: 2 },
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders the monthly attendance matrix and lazy-loads more rows', async () => {
    renderPage();

    expect(await screen.findByTestId('cho-presensi-view')).toBeInTheDocument();
    expect(screen.getByText('Presensi Karyawan')).toBeInTheDocument();
    expect(await screen.findByTestId('presensi-status-101-1')).toHaveTextContent(
      'H'
    );
    expect(await screen.findByTestId('presensi-status-101-2')).toHaveTextContent(
      'TL'
    );
    const employeeRow = screen.getByTestId('presensi-employee-row-101');
    expect(employeeRow.querySelector('th')).toHaveClass(
      'max-w-[120px]',
      'xl:max-w-40'
    );
    expect(
      screen.getByTestId('presensi-toggle-employee-column')
    ).toHaveAttribute('aria-label', 'Ciutkan kolom karyawan');
    expect(
      screen.getByTestId('presensi-employee-name-101')
    ).toBeInTheDocument();
    expect(within(employeeRow).queryByText('EMP-001')).not.toBeInTheDocument();
    expect(screen.getByTestId('presensi-status-101-1')).toHaveClass(
      'h-full',
      'w-full',
      'dark:bg-emerald-900',
      'dark:text-emerald-300'
    );
    const statusLegend = screen.getByRole('list', {
      name: 'Keterangan status presensi',
    });
    expect(within(statusLegend).getByText('Libur (L)')).toBeInTheDocument();
    expect(within(statusLegend).getByText('Cuti (C)')).toBeInTheDocument();
    expect(within(statusLegend).getAllByRole('listitem')[0].querySelector('span'))
      .toHaveClass('bg-emerald-100', 'dark:bg-emerald-900');
    expect(
      screen.getByTestId('presensi-day-cell-101-3').querySelector('span')
    ).toHaveClass('h-full', 'w-full');
    const firstDayHeader = screen.getByTestId('presensi-day-header-1');
    expect(firstDayHeader).toHaveClass('min-w-7', 'lg:w-auto', 'lg:min-w-0');
    const firstOfCurrentMonth = new Date(
      new Date().getFullYear(),
      new Date().getMonth(),
      1
    );
    expect(firstDayHeader).toHaveTextContent('01');
    expect(firstDayHeader).not.toHaveAttribute('title');
    await userEvent.hover(within(firstDayHeader).getByText('01'));
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      firstOfCurrentMonth.toLocaleDateString('id-ID', { weekday: 'long' })
    );
    const scrollContainer = screen.getByTestId('presensi-calendar-scroll');
    expect(scrollContainer).toHaveClass('w-full');
    expect(scrollContainer.querySelector('table')).toHaveClass(
      'w-full',
      'text-[11px]',
      'lg:table-fixed',
      'lg:min-w-0',
      'xl:text-xs'
    );
    expect(screen.getByTestId('presensi-action-column-header')).toHaveClass(
      'lg:max-w-8',
      'lg:px-0'
    );
    const actionCell = screen.getByTestId('presensi-action-cell-101');
    expect(actionCell).toHaveClass('lg:max-w-8', 'lg:p-0');
    expect(within(actionCell).getByRole('button')).toHaveClass('lg:size-6');
    expect(apiClient.fetchEmployees).toHaveBeenCalledWith(
      expect.objectContaining({
        company_id: 1,
        per_page: 10,
        sort: 'name,id',
      })
    );
    expect(apiClient.fetchEmployeeAttendances).toHaveBeenCalledWith(
      expect.objectContaining({
        company_id: 1,
        sort: '-attendance_date,employee_id',
        ...getCurrentMonthDateRange(),
      })
    );
    expect(apiClient.fetchEmployeeShiftAssignments).toHaveBeenCalledWith(
      expect.objectContaining({
        company_id: 1,
        include: 'employeeShift',
        sort: '-effective_date,-created_at',
      })
    );

    Object.defineProperties(scrollContainer, {
      scrollHeight: { configurable: true, value: 1000 },
      clientHeight: { configurable: true, value: 500 },
      scrollTop: { configurable: true, writable: true, value: 500 },
    });
    fireEvent.scroll(scrollContainer);

    await waitFor(() => {
      expect(apiClient.fetchEmployees).toHaveBeenCalledWith(
        expect.objectContaining({ company_id: 1, page: 2 })
      );
      expect(apiClient.fetchEmployeeAttendances).toHaveBeenCalledWith(
        expect.objectContaining({
          company_id: 1,
          page: 2,
          ...getCurrentMonthDateRange(),
        })
      );
    });

    expect(
      await screen.findByTestId('presensi-employee-row-111')
    ).toBeInTheDocument();
  });

  it('updates attendance date filters when navigating to another month', async () => {
    renderPage();

    expect(await screen.findByTestId('presensi-status-101-1')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('presensi-previous-month'));

    await waitFor(() => {
      expect(apiClient.fetchEmployeeAttendances).toHaveBeenCalledWith(
        expect.objectContaining({
          company_id: 1,
          ...getCurrentMonthDateRange(-1),
        })
      );
    });
  });

  it('collapses the employee column and floats a selected name without resizing its row', async () => {
    renderPage();

    const columnToggle = await screen.findByTestId(
      'presensi-toggle-employee-column'
    );
    expect(columnToggle).toHaveAttribute(
      'aria-label',
      'Ciutkan kolom karyawan'
    );
    expect(columnToggle).toHaveClass('xl:hidden');
    expect(
      (await screen.findByTestId('presensi-employee-row-101')).querySelector('th')
    ).toHaveClass('max-w-[120px]');
    expect(
      screen.getByTestId('presensi-employee-name-101').parentElement
    ).not.toHaveClass('hidden');
    expect(
      screen.queryByTestId('presensi-employee-initials-101')
    ).not.toBeInTheDocument();

    fireEvent.click(columnToggle);
    expect(columnToggle).toHaveAttribute(
      'aria-label',
      'Perluas kolom karyawan'
    );
    expect(
      screen.getByTestId('presensi-employee-row-101').querySelector('th')
    ).toHaveClass('w-12');
    expect(
      screen.getByTestId('presensi-employee-name-101').parentElement
    ).toHaveClass('hidden', 'xl:block');
    expect(
      screen.getByTestId('presensi-employee-initials-101')
    ).toBeVisible();

    fireEvent.click(screen.getByTestId('presensi-employee-initials-101'));

    const floatingName = await screen.findByTestId(
      'presensi-floating-employee-name-101'
    );
    expect(floatingName).toHaveTextContent('Nadia Putri');
    expect(floatingName).toHaveClass('absolute');
    expect(
      screen.getByTestId('presensi-employee-row-101')
    ).toContainElement(floatingName);

    fireEvent.click(columnToggle);
    expect(
      screen.getByTestId('presensi-employee-row-101').querySelector('th')
    ).toHaveClass('max-w-[120px]', 'xl:max-w-40');
    expect(columnToggle).toHaveAttribute(
      'aria-label',
      'Ciutkan kolom karyawan'
    );
    expect(screen.getByTestId('presensi-employee-name-101')).toHaveTextContent(
      'Nadia Putri'
    );
    expect(
      screen.queryByTestId('presensi-floating-employee-name-101')
    ).not.toBeInTheDocument();
  });

  it('opens a daily detail modal from attendance cells, including unrecorded days', async () => {
    renderPage();

    fireEvent.click(await screen.findByTestId('presensi-day-cell-101-1'));

    const detailModal = await screen.findByTestId(
      'presensi-day-detail-modal'
    );
    expect(detailModal).toHaveAttribute('aria-label', 'Nadia Putri');
    expect(
      within(detailModal).getByRole('heading', { name: 'Nadia Putri' })
    ).toBeInTheDocument();
    expect(within(detailModal).getAllByText('Nadia Putri')).toHaveLength(1);
    const firstOfCurrentMonth = new Date(
      new Date().getFullYear(),
      new Date().getMonth(),
      1
    );
    expect(detailModal).toHaveTextContent(
      firstOfCurrentMonth.toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    );
    expect(detailModal).toHaveTextContent('Tepat waktu');
    expect(detailModal).toHaveTextContent('08:03');
    expect(detailModal).toHaveTextContent('17:05');
    expect(within(detailModal).queryByText('ID Karyawan')).not.toBeInTheDocument();
    expect(within(detailModal).queryByText('Catatan')).not.toBeInTheDocument();
    expect(detailModal).not.toHaveTextContent('Presensi tercatat');

    fireEvent.click(screen.getByRole('button', { name: 'Tutup Modal' }));
    fireEvent.click(screen.getByTestId('presensi-day-cell-101-3'));

    const unrecordedDetail = await screen.findByTestId(
      'presensi-day-detail-modal'
    );
    expect(unrecordedDetail).toHaveTextContent('Belum ada data');
    expect(
      within(unrecordedDetail).queryByText('Catatan')
    ).not.toBeInTheDocument();
  });

  it('opens a monthly recap using server-filtered attendance for the selected month', async () => {
    renderPage();

    fireEvent.click(await screen.findByTestId('presensi-recap-button-101'));

    const recapModal = await screen.findByTestId(
      'presensi-monthly-recap-modal'
    );
    expect(recapModal).toHaveAttribute('aria-label', 'Nadia Putri');
    expect(
      within(recapModal).getByRole('heading', { name: 'Nadia Putri' })
    ).toBeInTheDocument();
    expect(within(recapModal).getAllByText('Nadia Putri')).toHaveLength(1);
    expect(recapModal).toHaveTextContent(
      `${companies[0].name} • ${
        screen.getByTestId('presensi-current-month').textContent ?? ''
      }`
    );

    expect(
      await screen.findByTestId('presensi-summary-count-present')
    ).toHaveTextContent('1');
    expect(screen.getByTestId('presensi-summary-count-late')).toHaveTextContent(
      '1'
    );
    await waitFor(() => {
      expect(apiClient.fetchEmployeeAttendances).toHaveBeenCalledWith(
        expect.objectContaining({
          company_id: 1,
          employee_id: 101,
          per_page: 100,
          sort: '-attendance_date',
          ...getCurrentMonthDateRange(),
        })
      );
    });
  });

  it('defaults Sundays and holidays table dates to Libur, leaves Saturdays unrecorded, and renders Lembur status', async () => {
    const today = new Date();
    const year = today.getFullYear();
    const monthIndex = today.getMonth();
    const monthStr = String(monthIndex + 1).padStart(2, '0');
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

    let firstSundayDay = 1;
    let firstSaturdayDay = 1;
    let firstWeekdayHolidayDay = 1;
    let overtimeDay = 1;
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dow = new Date(year, monthIndex, d).getDay();
      if (dow === 0 && firstSundayDay === 1 && d > 3) {
        firstSundayDay = d;
      }
      if (dow === 6 && firstSaturdayDay === 1 && d > 3) {
        firstSaturdayDay = d;
      }
      if (dow >= 1 && dow <= 5 && d > 3) {
        if (firstWeekdayHolidayDay === 1) {
          firstWeekdayHolidayDay = d;
        } else if (overtimeDay === 1) {
          overtimeDay = d;
        }
      }
    }

    const holidayDateStr = `${year}-${monthStr}-${String(firstWeekdayHolidayDay).padStart(2, '0')}`;
    const overtimeDateStr = `${year}-${monthStr}-${String(overtimeDay).padStart(2, '0')}`;

    vi.mocked(apiClient.fetchHolidays).mockResolvedValue({
      data: [
        {
          id: 99,
          holiday_date: holidayDateStr,
          name: 'Hari Libur Nasional Uji',
          year,
          month: monthIndex + 1,
          source: 'google_calendar',
        },
      ],
      meta: { count: 1 },
    });

    vi.mocked(apiClient.fetchEmployeeAttendances).mockResolvedValue({
      data: [
        {
          id: 501,
          company_id: 1,
          employee_id: 101,
          attendance_date: overtimeDateStr,
          late_minutes: 0,
          overtime_minutes: 60,
          status: 'overtime',
        },
      ],
      meta: { count: 1, last_page: 1 },
    });

    renderPage();

    // Sunday defaults to Libur
    expect(
      await screen.findByTestId(`presensi-status-101-${firstSundayDay}`)
    ).toHaveTextContent('L');

    // Public holiday defaults to Libur and shows holiday name on click
    expect(
      await screen.findByTestId(
        `presensi-status-101-${firstWeekdayHolidayDay}`
      )
    ).toHaveTextContent('L');
    fireEvent.click(
      screen.getByTestId(`presensi-day-cell-101-${firstWeekdayHolidayDay}`)
    );
    expect(await screen.findByText('Catatan')).toBeInTheDocument();
    expect(
      await screen.findByTestId('presensi-day-holiday-name')
    ).toHaveTextContent('Hari Libur Nasional: Hari Libur Nasional Uji');
    fireEvent.click(screen.getByRole('button', { name: 'Tutup Modal' }));

    // Unrecorded Saturday is NOT defaulted to Libur
    expect(
      screen.queryByTestId(`presensi-status-101-${firstSaturdayDay}`)
    ).not.toBeInTheDocument();

    // Overtime status renders Lembur
    expect(
      screen.getByTestId(`presensi-status-101-${overtimeDay}`)
    ).toHaveTextContent('LM');
  });

  it('defaults Saturdays to Libur for employees assigned to a Mon-Fri shift', async () => {
    const today = new Date();
    const year = today.getFullYear();
    const monthIndex = today.getMonth();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

    let firstSaturdayDay = 1;
    for (let d = 1; d <= daysInMonth; d += 1) {
      if (new Date(year, monthIndex, d).getDay() === 6) {
        firstSaturdayDay = d;
        break;
      }
    }

    vi.mocked(apiClient.fetchEmployeeAttendances).mockResolvedValue({
      data: [],
      meta: { count: 0, last_page: 1 },
    });
    vi.mocked(apiClient.fetchEmployeeShiftAssignments).mockResolvedValue({
      data: [
        {
          id: 77,
          company_id: 1,
          employee_id: 101,
          employee_shift_id: 5,
          effective_date: `${year}-01-01`,
          end_date: null,
          employee_shift: {
            id: 5,
            company_id: 1,
            name: 'Office 9-5',
            start_time: '09:00:00',
            end_time: '17:00:00',
            break_minutes: 60,
            grace_period_minutes: 15,
            is_overnight: false,
            work_days: [1, 2, 3, 4, 5],
            status: 'active',
          },
        },
      ],
      meta: { count: 1 },
    });

    renderPage();

    // Employee 101 (Mon-Fri) has Saturday defaulted to Libur
    expect(
      await screen.findByTestId(`presensi-status-101-${firstSaturdayDay}`)
    ).toHaveTextContent('L');

    // Employee 102 (no assignment -> default Mon-Sat) leaves Saturday unrecorded
    expect(
      screen.queryByTestId(`presensi-status-102-${firstSaturdayDay}`)
    ).not.toBeInTheDocument();
  });

  it('shows Tidak Absen Pulang indicator, detail badge, and monthly recap count when clock_out is missing', async () => {
    const today = new Date();
    const monthStr = String(today.getMonth() + 1).padStart(2, '0');
    const monthDate = `${today.getFullYear()}-${monthStr}`;

    vi.mocked(apiClient.fetchEmployeeAttendances).mockResolvedValue({
      data: [
        {
          id: 901,
          company_id: 1,
          employee_id: 101,
          attendance_date: `${monthDate}-01`,
          clock_in_at: `${monthDate}-01T08:00:00`,
          clock_out_at: null,
          late_minutes: 0,
          overtime_minutes: 0,
          status: 'present',
          is_missing_clock_out: true,
        },
      ],
      meta: { count: 1, last_page: 1 },
    });

    renderPage();

    // Primary status remains H (payroll/status unaffected), with missing clock-out corner indicator
    expect(await screen.findByTestId('presensi-status-101-1')).toHaveTextContent('H');
    expect(
      screen.getByTestId('presensi-missing-clock-out-101-1')
    ).toBeInTheDocument();

    // Day detail modal surfaces Tidak Absen Pulang badge
    fireEvent.click(screen.getByTestId('presensi-day-cell-101-1'));
    expect(
      await screen.findByTestId('presensi-day-missing-clock-out')
    ).toHaveTextContent('Tidak Absen Pulang');
    fireEvent.click(screen.getByRole('button', { name: 'Tutup Modal' }));

    // Monthly recap modal counts Tidak Absen Pulang while keeping present count intact
    fireEvent.click(screen.getByTestId('presensi-recap-button-101'));
    expect(
      await screen.findByTestId('presensi-summary-count-present')
    ).toHaveTextContent('1');
    expect(
      screen.getByTestId('presensi-summary-count-missing-clock-out')
    ).toHaveTextContent('1');
  });
});
