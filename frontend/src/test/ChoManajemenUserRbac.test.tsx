import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '@/api/client';
import { clearAuthToken } from '@/lib/authStorage';
import { DEFAULT_CDO_MODULE } from '@/modules/CDO/CdoModuleCard';
import { DEFAULT_CFO_MODULE } from '@/modules/CFO/CfoModuleCard';
import { DEFAULT_CHO_MODULE } from '@/modules/CHO/ChoModuleCard';
import { DEFAULT_CMO_MODULE } from '@/modules/CMO/CmoModuleCard';
import { DEFAULT_CPO_MODULE } from '@/modules/CPO/CpoModuleCard';
import DashboardFlowSimulator from '@/pages/DashboardFlowSimulator';

vi.mock('../api/client');

function renderFlowSimulator() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/dashboard-flow-simulator']}>
        <DashboardFlowSimulator />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('DashboardFlowSimulator RBAC & CHO Manajemen User', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.localStorage.setItem('erp_foodlab.auth_token', 'test-token');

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
      data: [{ id: 1, name: 'PT. Slaras Nusa Foodlab', series: 1 }],
      meta: { count: 1 },
    });
  });

  afterEach(() => {
    clearAuthToken();
    window.localStorage.clear();
  });

  it('limits visible modules and menus by role permissions in DashboardFlowSimulator', async () => {
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 10,
        name: 'Staf Keuangan',
        email: 'cfo.staff@foodlab.test',
        roles: ['cfo_ops'],
        permissions: [
          'menu.cfo.item_operasional',
          'menu.cfo.view_operasional',
        ],
        is_superadmin: false,
      },
    });

    renderFlowSimulator();

    fireEvent.click(await screen.findByTestId('company-tab-1'));

    expect(await screen.findByTestId('module-card-CFO')).toBeInTheDocument();
    expect(screen.queryByTestId('module-card-CHO')).not.toBeInTheDocument();
    expect(screen.queryByTestId('module-card-CPO')).not.toBeInTheDocument();
    expect(screen.queryByTestId('module-card-CDO')).not.toBeInTheDocument();
    expect(screen.queryByTestId('module-card-CMO')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('module-card-CFO'));
    expect(
      await screen.findByTestId('horizontal-menu-card-INPUT_OPERASIONAL')
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('horizontal-menu-card-INPUT_MODAL')
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('horizontal-menu-card-INPUT_ASET')
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('horizontal-menu-card-ARUS_KAS')
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByTestId('horizontal-menu-card-INPUT_OPERASIONAL')
    );
    expect(
      screen.getByTestId('horizontal-menu-card-ITEM_OPERASIONAL')
    ).toBeInTheDocument();
    expect(
      screen.getByTestId('horizontal-menu-card-VIEW_OPERASIONAL')
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('horizontal-menu-card-MASTER_OPERASIONAL')
    ).not.toBeInTheDocument();
  });

  it('shows empty access notice when a user has no permitted menus', async () => {
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 11,
        name: 'Guest User',
        email: 'guest@foodlab.test',
        roles: ['empty_role'],
        permissions: [],
        is_superadmin: false,
      },
    });

    renderFlowSimulator();

    fireEvent.click(await screen.findByTestId('company-tab-1'));
    expect(
      await screen.findByTestId('no-permitted-modules-notice')
    ).toBeInTheDocument();
    expect(screen.queryByTestId('module-card-CFO')).not.toBeInTheDocument();
    expect(screen.queryByTestId('module-card-CHO')).not.toBeInTheDocument();
  });

  it('allows superadmin to manage roles, assign roles to employee users, and change employee passwords, while blocking password change for non-superadmin', async () => {
    const permissionsCatalog: apiClient.PermissionOption[] = [
      {
        name: 'menu.cfo.view_operasional',
        label: 'View Operasional',
        module_code: 'CFO',
        menu_code: 'VIEW_OPERASIONAL',
        route: '/api/v1/modules/cfo/expense-items (view)',
      },
      {
        name: 'menu.cho.kelola_user',
        label: 'Kelola User',
        module_code: 'CHO',
        menu_code: 'KELOLA_USER',
        route: '/api/v1/modules/cho/users',
      },
      {
        name: 'menu.cho.kelola_role',
        label: 'Role & Permission',
        module_code: 'CHO',
        menu_code: 'KELOLA_ROLE',
        route: '/api/v1/modules/cho/roles, /permissions',
      },
    ];

    let rolesStore: apiClient.RoleRecord[] = [
      {
        id: 1,
        name: 'superadmin',
        guard_name: 'web',
        permissions: permissionsCatalog.map((p) => p.name),
        users_count: 1,
      },
      {
        id: 2,
        name: 'staff',
        guard_name: 'web',
        permissions: ['menu.cfo.view_operasional'],
        users_count: 1,
      },
    ];

    let usersStore: apiClient.AuthUser[] = [
      {
        id: 1,
        name: 'ERP Administrator',
        username: 'erp',
        email: 'admin@foodlab.test',
        roles: ['superadmin'],
        permissions: permissionsCatalog.map((p) => p.name),
        is_superadmin: true,
        employee: null,
      },
      {
        id: 2,
        name: 'Nadia Putri',
        username: 'nadia',
        email: 'nadia.putri@foodlab.test',
        roles: ['staff'],
        permissions: ['menu.cfo.view_operasional'],
        is_superadmin: false,
        employee: {
          id: 101,
          company_id: 1,
          name: 'Nadia Putri',
          nik_ktp: '3273011504960001',
          employee_position: { id: 10, name: 'Analis Pangan' },
        },
      },
      {
        id: 3,
        name: 'Rian Pratama',
        username: 'rian',
        email: null,
        roles: ['staff'],
        permissions: ['menu.cfo.view_operasional'],
        is_superadmin: false,
        employee: null,
        capital_companies: [
          {
            id: 50,
            company_id: 1,
            stakeholder_name: 'Rian Pratama',
            company: { id: 1, name: 'PT. Slaras Nusa Foodlab' },
          },
        ],
      },
    ];

    vi.mocked(apiClient.fetchChoPermissions).mockResolvedValue({
      data: permissionsCatalog,
    });
    vi.mocked(apiClient.fetchChoRoleCompanies).mockResolvedValue({
      data: [
        { id: 1, name: 'PT. Slaras Nusa Foodlab', series: 1 },
        { id: 2, name: 'PT. FoodLab Cabang Dua', series: 1 },
      ],
    });
    vi.mocked(apiClient.fetchChoRoles).mockImplementation(async () => ({
      data: [...rolesStore],
      meta: { count: rolesStore.length },
    }));
    vi.mocked(apiClient.createChoRole).mockImplementation(async (payload) => {
      const created: apiClient.RoleRecord = {
        id: 3,
        name: payload.name,
        guard_name: 'web',
        all_companies: false,
        company_ids: payload.company_ids ?? [],
        permissions: payload.permissions,
        users_count: 0,
      };
      rolesStore = [created, ...rolesStore];
      return { data: created };
    });
    vi.mocked(apiClient.fetchChoUsers).mockImplementation(async () => ({
      data: [...usersStore],
      meta: { count: usersStore.length },
    }));
    vi.mocked(apiClient.updateChoUser).mockImplementation(async (id, payload) => {
      const target = usersStore.find((u) => u.id === id)!;
      const updated: apiClient.AuthUser = {
        ...target,
        ...payload,
      };
      usersStore = usersStore.map((u) => (u.id === id ? updated : u));
      return { data: updated };
    });
    vi.mocked(apiClient.updateChoUserPassword).mockImplementation(
      async (id) => {
        const target = usersStore.find((u) => u.id === id)!;
        return { data: target };
      }
    );

    // 1. First render as non-superadmin CHO Manager
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 5,
        name: 'CHO Manager',
        email: 'cho.manager@foodlab.test',
        roles: ['cho_manager'],
        permissions: ['menu.cho.kelola_user', 'menu.cho.kelola_role'],
        is_superadmin: false,
      },
    });

    const { unmount } = renderFlowSimulator();

    fireEvent.click(await screen.findByTestId('company-tab-1'));
    fireEvent.click(await screen.findByTestId('module-card-CHO'));
    fireEvent.click(
      await screen.findByTestId('horizontal-menu-card-MANAJEMEN_USER')
    );
    fireEvent.click(
      await screen.findByTestId('horizontal-menu-card-KELOLA_USER')
    );

    const userModal = await screen.findByTestId('manajemen-user-crud-modal');
    expect(
      (await within(userModal).findAllByText('Nadia Putri')).length
    ).toBeGreaterThanOrEqual(1);
    expect(
      within(userModal).getByTestId('non-superadmin-password-notice')
    ).toBeInTheDocument();
    expect(
      within(userModal).queryByTestId('password-user-row-2')
    ).not.toBeInTheDocument();

    unmount();

    // 2. Render as superadmin: can create role and change Nadia's password
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: usersStore[0],
    });

    renderFlowSimulator();

    fireEvent.click(await screen.findByTestId('company-tab-1'));
    fireEvent.click(await screen.findByTestId('module-card-CHO'));
    fireEvent.click(
      await screen.findByTestId('horizontal-menu-card-MANAJEMEN_USER')
    );
    fireEvent.click(
      await screen.findByTestId('horizontal-menu-card-KELOLA_ROLE')
    );

    const roleModal = await screen.findByTestId('manajemen-role-crud-modal');
    fireEvent.change(within(roleModal).getByLabelText('Nama Role'), {
      target: { value: 'hr_viewer' },
    });
    fireEvent.click(within(roleModal).getByTestId('role-company-checkbox-1'));
    fireEvent.click(
      within(roleModal).getByTestId(
        'role-permission-checkbox-menu.cho.kelola_user'
      )
    );
    fireEvent.click(within(roleModal).getByRole('button', { name: 'Tambah' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(apiClient.createChoRole).toHaveBeenCalledWith({
        name: 'hr_viewer',
        permissions: ['menu.cho.kelola_user'],
        company_ids: [1],
      });
    });

    fireEvent.click(within(roleModal).getByRole('button', { name: 'Tutup Modal' }));
    fireEvent.click(
      await screen.findByTestId('horizontal-menu-card-KELOLA_USER')
    );

    const superUserModal = await screen.findByTestId(
      'manajemen-user-crud-modal'
    );
    const changePwBtn = await within(superUserModal).findByTestId(
      'password-user-row-2'
    );
    fireEvent.click(changePwBtn);

    const pwModal = await screen.findByTestId('ubah-password-user-modal');
    fireEvent.change(within(pwModal).getByLabelText('Kata Sandi Baru'), {
      target: { value: 'supernewpass123' },
    });
    fireEvent.click(
      within(pwModal).getByRole('button', { name: 'Simpan Password' })
    );
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(apiClient.updateChoUserPassword).toHaveBeenCalledWith(
        2,
        'supernewpass123'
      );
    });

    // Pemegang Saham row shows badge, @username, and can be edited without a delete button
    expect(within(superUserModal).getByText('Pemegang Saham')).toBeInTheDocument();
    expect(within(superUserModal).getByText('@rian')).toBeInTheDocument();
    expect(within(superUserModal).queryByTestId('delete-user-row-3')).not.toBeInTheDocument();

    fireEvent.click(within(superUserModal).getByTestId('edit-user-row-3'));
    const usernameInput = within(superUserModal).getByLabelText('Username') as HTMLInputElement;
    expect(usernameInput.value).toBe('rian');
    fireEvent.change(usernameInput, { target: { value: 'rian.edited' } });
    fireEvent.click(within(superUserModal).getByRole('button', { name: 'Perbarui' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(apiClient.updateChoUser).toHaveBeenCalledWith(3, {
        name: 'Rian Pratama',
        username: 'rian.edited',
        email: null,
        roles: ['staff'],
      });
    });

    // Adding a new user auto-generates username from first word of Nama Pengguna
    vi.mocked(apiClient.createChoUser).mockImplementation(async (payload) => {
      const created: apiClient.AuthUser = {
        id: 4,
        name: payload.name,
        username: payload.username ?? 'siti',
        email: payload.email ?? null,
        roles: payload.roles,
        is_superadmin: false,
        employee: null,
      };
      usersStore = [created, ...usersStore];
      return { data: created };
    });

    fireEvent.change(within(superUserModal).getByLabelText('Nama Pengguna'), {
      target: { value: 'Siti Aminah' },
    });
    expect(
      (within(superUserModal).getByLabelText('Username') as HTMLInputElement).value
    ).toBe('siti');
    fireEvent.click(within(superUserModal).getByRole('button', { name: 'Tambah' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(apiClient.createChoUser).toHaveBeenCalledWith({
        name: 'Siti Aminah',
        username: 'siti',
        email: null,
        roles: [],
      });
    });
  });

  it('restricts visible company header tabs in DashboardFlowSimulator by allowed_company_ids', async () => {
    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: [
        { id: 1, name: 'PT. Slaras Nusa Foodlab', series: 1 },
        { id: 2, name: 'PT. FoodLab Cabang Dua', series: 1 },
      ],
      meta: { count: 2 },
    });
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 21,
        name: 'Branch Alpha Staff',
        username: 'branchalpha',
        email: null,
        roles: ['branch_alpha'],
        permissions: ['menu.cfo.view_operasional'],
        is_superadmin: false,
        allowed_company_ids: [1],
      },
    });

    renderFlowSimulator();

    expect(await screen.findByTestId('company-tab-1')).toBeInTheDocument();
    expect(screen.queryByTestId('company-tab-2')).not.toBeInTheDocument();
  });

  it('shows empty company notice and hides tabs when user has empty allowed_company_ids', async () => {
    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: [
        { id: 1, name: 'PT. Slaras Nusa Foodlab', series: 1 },
        { id: 2, name: 'PT. FoodLab Cabang Dua', series: 1 },
      ],
      meta: { count: 2 },
    });
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 22,
        name: 'No Company User',
        username: 'nocompany',
        email: null,
        roles: ['empty_company_role'],
        permissions: ['menu.cfo.view_operasional'],
        is_superadmin: false,
        allowed_company_ids: [],
      },
    });

    renderFlowSimulator();

    expect(
      await screen.findByTestId('no-permitted-companies-notice')
    ).toBeInTheDocument();
    expect(screen.queryByTestId('company-tab-1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('company-tab-2')).not.toBeInTheDocument();
  });
});
