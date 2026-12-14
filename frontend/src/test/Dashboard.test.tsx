import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';
import Dashboard from '@/pages/Dashboard';
import { getActiveCompanyId } from '@/lib/activeCompanyStorage';
import * as apiClient from '@/api/client';

vi.mock('../api/client');

const CurrentPath = () => {
  const { pathname } = useLocation();
  return <output data-testid="current-path">{pathname}</output>;
};

describe('Dashboard', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 1,
        name: 'ERP Administrator',
        email: 'admin@foodlab.test',
        roles: ['superadmin'],
        permissions: ['menu.cfo.perusahaan'],
      },
    });
    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.mocked(apiClient.fetchCapitalCompanies).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.mocked(apiClient.fetchCompanyAssets).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.mocked(apiClient.fetchExpenseCategories).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.mocked(apiClient.fetchExpenseTypes).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.mocked(apiClient.fetchExpenseItems).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
  });

  it('shows the signed-in user and calls the logout action', async () => {
    const onLogout = vi.fn();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <Dashboard onLogout={onLogout} />
        </QueryClientProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('ERP Administrator')).toBeInTheDocument();
    expect(screen.getByText('admin@foodlab.test')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Keluar' }));

    expect(await screen.findByTestId('logout-confirm-dialog')).toBeInTheDocument();
    expect(onLogout).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('logout-confirm-dialog-cancel'));
    expect(screen.queryByTestId('logout-confirm-dialog')).not.toBeInTheDocument();
    expect(onLogout).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Keluar' }));
    expect(await screen.findByTestId('logout-confirm-dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('logout-confirm-dialog-confirm'));
    expect(onLogout).toHaveBeenCalledOnce();
    await waitFor(() => {
      expect(screen.queryByTestId('logout-confirm-dialog')).not.toBeInTheDocument();
    });
  });

  it('does not fetch CFO resources when entering the dashboard', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <QueryClientProvider client={queryClient}>
          <Dashboard />
        </QueryClientProvider>
      </MemoryRouter>
    );

    await screen.findByText('ERP Administrator');
    expect(apiClient.fetchCompanies).toHaveBeenCalledOnce();
    expect(apiClient.fetchCfoEnums).not.toHaveBeenCalled();
    expect(apiClient.fetchCapitalCompanies).not.toHaveBeenCalled();
    expect(apiClient.fetchCompanyAssets).not.toHaveBeenCalled();
    expect(apiClient.fetchExpenseCategories).not.toHaveBeenCalled();
    expect(apiClient.fetchExpenseTypes).not.toHaveBeenCalled();
    expect(apiClient.fetchExpenseItems).not.toHaveBeenCalled();
  });

  it('does not fetch company or menu data for an unauthorized direct route', async () => {
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 2,
        name: 'Regular User',
        email: 'user@foodlab.test',
        permissions: [],
      },
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <MemoryRouter initialEntries={['/cfo/1/perusahaan']}>
        <QueryClientProvider client={queryClient}>
          <CurrentPath />
          <Dashboard />
        </QueryClientProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('current-path')).toHaveTextContent('/404');
    });
    expect(apiClient.fetchCompanies).not.toHaveBeenCalled();
    expect(apiClient.fetchCfoEnums).not.toHaveBeenCalled();
    expect(apiClient.fetchCapitalCompanies).not.toHaveBeenCalled();
    expect(apiClient.fetchCompanyAssets).not.toHaveBeenCalled();
    expect(apiClient.fetchExpenseCategories).not.toHaveBeenCalled();
    expect(apiClient.fetchExpenseTypes).not.toHaveBeenCalled();
    expect(apiClient.fetchExpenseItems).not.toHaveBeenCalled();
  });

  it('shows an authorized non-superadmin their personal QR on the Presensi page', async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 2,
        name: 'Regular User',
        email: 'user@foodlab.test',
        permissions: ['menu.cho.scanner_absensi'],
        employee: {
          id: 2,
          company_id: 1,
          name: 'Regular User',
          employee_attendance_code: 'EMP-USER-2',
        },
      },
    });
    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: [{ id: 1, name: 'PT ABC', series: 1 }],
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchErpModules).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.mocked(apiClient.fetchEmployeeAttendances).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <CurrentPath />
        <QueryClientProvider client={queryClient}>
          <Dashboard />
        </QueryClientProvider>
      </MemoryRouter>
    );

    await user.click(await screen.findByTestId('dashboard-presensi'));
    expect(await screen.findByTestId('attendance-user-qr')).toBeInTheDocument();
    expect(screen.getByTestId('current-path')).toHaveTextContent(
      '/attendance'
    );
    expect(apiClient.fetchEmployeeAttendances).toHaveBeenCalledWith(
      expect.objectContaining({
        employee_id: 2,
        attendance_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        per_page: 1,
      })
    );
  });

  it('blocks the Presensi page when the user lacks scanner permission', async () => {
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 4,
        name: 'View-only User',
        email: 'viewer@foodlab.test',
        permissions: ['menu.cho.view_presensi'],
      },
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <MemoryRouter initialEntries={['/cho/1/presensi']}>
        <CurrentPath />
        <QueryClientProvider client={queryClient}>
          <Dashboard />
        </QueryClientProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('current-path')).toHaveTextContent('/404');
    });
    expect(apiClient.fetchEmployeeAttendances).not.toHaveBeenCalled();
  });

  it('changes the visible series without changing the active company', async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: [
        { id: 1, name: 'FoodLab Utama', series: 1 },
        { id: 2, name: 'FoodLab Barat', series: 2 },
        { id: 3, name: 'FoodLab Timur', series: 2 },
      ],
      meta: { count: 3 },
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <CurrentPath />
          <Dashboard />
        </QueryClientProvider>
      </MemoryRouter>
    );

    await user.click(await screen.findByTestId('dashboard-series-tab-2'));
    expect(
      await screen.findByTestId('dashboard-company-tab-2')
    ).toHaveAttribute('aria-selected', 'false');
    expect(getActiveCompanyId()).toBe(1);

    await user.click(screen.getByTestId('dashboard-company-tab-3'));
    await user.keyboard('{ArrowDown}{ArrowRight}{ArrowRight}{Enter}');
    expect(screen.getByTestId('dashboard-company-tab-3')).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByTestId('current-path')).toHaveTextContent(
      '/cfo/3/daftar_kapital_perusahaan'
    );
    expect(getActiveCompanyId()).toBe(3);

    await user.click(screen.getByTestId('dashboard-series-tab-1'));
    expect(await screen.findByTestId('dashboard-company-tab-1')).toHaveAttribute(
      'aria-selected',
      'false'
    );
    expect(screen.getByTestId('dashboard-series-tab-1')).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByTestId('current-path')).toHaveTextContent(
      '/cfo/3/daftar_kapital_perusahaan'
    );
    expect(getActiveCompanyId()).toBe(3);
    expect(apiClient.syncActiveCompany).not.toHaveBeenCalledWith(1);
  });

  it('navigates from a nested menu leaf to the capital companies view', async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: [{ id: 1, name: 'FoodLab Utama', series: 1 }],
      meta: { count: 1 },
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <QueryClientProvider client={queryClient}>
          <CurrentPath />
          <Dashboard />
        </QueryClientProvider>
      </MemoryRouter>
    );

    await user.click(await screen.findByTestId('dashboard-company-tab-1'));
    await user.keyboard('{ArrowDown}{ArrowRight}{ArrowRight}{Enter}');

    expect(screen.getByTestId('current-path')).toHaveTextContent(
      '/cfo/1/daftar_kapital_perusahaan'
    );
    expect(await screen.findByTestId('view-modal-card')).toBeInTheDocument();
  });

  it('routes admins to the standalone master modal and blocks non-admin direct access', async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 1,
        name: 'ERP Administrator',
        email: 'admin@foodlab.test',
        roles: ['superadmin'],
        permissions: ['menu.cfo.perusahaan'],
      },
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <QueryClientProvider client={queryClient}>
          <CurrentPath />
          <Dashboard />
        </QueryClientProvider>
      </MemoryRouter>
    );

    await user.click(
      await screen.findByTestId('dashboard-admin-master-modal')
    );
    expect(screen.getByTestId('current-path')).toHaveTextContent(
      '/dashboard/admin/master-modal'
    );
    expect(await screen.findByTestId('master-modal-card')).toHaveTextContent(
      'Kelola Perusahaan'
    );
  });

  it('redirects users without strict company access away from the master modal', async () => {
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 2,
        name: 'Regular User',
        email: 'user@foodlab.test',
        role: 'admin',
        roles: ['superadmin'],
        permissions: [],
      },
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <MemoryRouter initialEntries={['/dashboard/admin/master-modal']}>
        <QueryClientProvider client={queryClient}>
          <CurrentPath />
          <Dashboard />
        </QueryClientProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('current-path')).toHaveTextContent('/404');
    });
    expect(screen.queryByTestId('master-modal-card')).not.toBeInTheDocument();
    expect(apiClient.fetchCompanies).not.toHaveBeenCalled();
  });

  it('only loads the active user or role management tab for an authorized superadmin', async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 3,
        name: 'Super Admin',
        email: 'superadmin@foodlab.test',
        roles: ['superadmin'],
        permissions: ['menu.cho.kelola_user', 'menu.cho.kelola_role'],
      },
    });
    vi.mocked(apiClient.fetchChoUsers).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.mocked(apiClient.fetchChoRoles).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.mocked(apiClient.fetchChoPermissions).mockResolvedValue({ data: [] });
    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: [{ id: 7, name: 'FoodLab Header Company', series: 1 }],
      meta: { count: 1 },
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <MemoryRouter initialEntries={['/dashboard/admin/user-roles']}>
        <QueryClientProvider client={queryClient}>
          <CurrentPath />
          <Dashboard />
        </QueryClientProvider>
      </MemoryRouter>
    );

    expect(await screen.findByTestId('admin-user-role-page')).toBeInTheDocument();
    expect(await screen.findByTestId('dashboard-series-tab-1')).toBeInTheDocument();
    expect(await screen.findByTestId('dashboard-company-tab-7')).toBeInTheDocument();
    expect(await screen.findByTestId('manajemen-user-form')).toBeInTheDocument();
    expect(apiClient.fetchChoUsers).toHaveBeenCalledOnce();
    expect(apiClient.fetchChoRoles).toHaveBeenCalledOnce();
    expect(apiClient.fetchChoPermissions).not.toHaveBeenCalled();
    expect(apiClient.fetchCompanies).toHaveBeenCalledOnce();
    expect(apiClient.fetchErpModules).not.toHaveBeenCalled();

    await user.click(screen.getByTestId('admin-role-management-tab'));
    expect(await screen.findByTestId('manajemen-role-form')).toBeInTheDocument();
    expect(apiClient.fetchChoPermissions).toHaveBeenCalledOnce();
  });

  it('blocks the user and role management route without its superadmin permission', async () => {
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 4,
        name: 'Regular User',
        email: 'user@foodlab.test',
        roles: ['superadmin'],
        permissions: [],
      },
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <MemoryRouter initialEntries={['/dashboard/admin/user-roles']}>
        <QueryClientProvider client={queryClient}>
          <CurrentPath />
          <Dashboard />
        </QueryClientProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('current-path')).toHaveTextContent('/404');
    });
    expect(apiClient.fetchChoUsers).not.toHaveBeenCalled();
    expect(apiClient.fetchChoRoles).not.toHaveBeenCalled();
    expect(apiClient.fetchChoPermissions).not.toHaveBeenCalled();
    expect(apiClient.fetchCompanies).not.toHaveBeenCalled();
    expect(apiClient.fetchErpModules).not.toHaveBeenCalled();
  });
});
