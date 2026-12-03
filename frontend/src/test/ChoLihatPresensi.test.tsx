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
import * as apiClient from '../api/client';
import { getDashboardMenuPage } from '../pages/menuPages';

vi.mock('../api/client');

const route =
  '/dashboard/company/1/menu/CHO/INPUT_PRESENSI/lihat-presensi';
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
  const MenuPage = getDashboardMenuPage(route);
  if (!MenuPage) {
    throw new Error('Lihat Presensi route did not resolve to a page.');
  }

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route
            path="/dashboard/company/:companyId/menu/CHO/INPUT_PRESENSI/lihat-presensi"
            element={<MenuPage />}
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

  it('resolves the route, renders the monthly attendance matrix, and lazy-loads more rows', async () => {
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
      'max-w-12',
      'xl:max-w-40'
    );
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
        expect.objectContaining({ company_id: 1, page: 2 })
      );
    });

    expect(
      await screen.findByTestId('presensi-employee-row-111')
    ).toBeInTheDocument();
  });

  it('collapses the employee column and floats a selected name without resizing its row', async () => {
    renderPage();

    const columnToggle = await screen.findByTestId(
      'presensi-toggle-employee-column'
    );
    expect(columnToggle).toHaveAttribute(
      'aria-label',
      'Perluas kolom karyawan'
    );
    expect(columnToggle).toHaveClass('xl:hidden');
    expect(
      screen.getByTestId('presensi-employee-row-101').querySelector('th')
    ).toHaveClass('w-12');
    expect(
      screen.getByTestId('presensi-employee-initials-101')
    ).toHaveClass('xl:hidden');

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
    expect(detailModal).toHaveTextContent('Nadia Putri');
    expect(detailModal).toHaveTextContent('Tepat waktu');
    expect(detailModal).toHaveTextContent('08:03');
    expect(detailModal).toHaveTextContent('17:05');
    expect(detailModal).toHaveTextContent('Presensi tercatat');

    fireEvent.click(screen.getByRole('button', { name: 'Tutup Modal' }));
    fireEvent.click(screen.getByTestId('presensi-day-cell-101-3'));

    expect(
      await screen.findByText(
        'Belum ada data presensi yang tercatat untuk tanggal ini.'
      )
    ).toBeInTheDocument();
  });

  it('opens a monthly recap using employee-filtered attendance pages', async () => {
    renderPage();

    fireEvent.click(await screen.findByTestId('presensi-recap-button-101'));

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
          page: 2,
          sort: '-attendance_date',
        })
      );
    });
  });
});
