import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '@/api/client';
import UserRoleManagementPage from '@/modules/CHO/pages/user_role_management';
import { useIsMobile } from '@/lib/useIsMobile';

vi.mock('@/api/client');
vi.mock('@/lib/useIsMobile', () => ({
  useIsMobile: vi.fn(() => false),
}));

const superAdmin = {
  id: 1,
  name: 'Super Admin',
  email: 'superadmin@foodlab.test',
  roles: ['superadmin'],
  permissions: ['menu.cho.kelola_user', 'menu.cho.kelola_role'],
};

function renderPage(
  currentUser: typeof superAdmin = superAdmin
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <UserRoleManagementPage currentUser={currentUser} />
    </QueryClientProvider>
  );
}

describe('UserRoleManagementPage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(useIsMobile).mockReturnValue(false);
    vi.mocked(apiClient.fetchChoUsers).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.mocked(apiClient.fetchChoRoles).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.mocked(apiClient.fetchChoPermissions).mockResolvedValue({ data: [] });
  });

  it('only shows and loads the role tab when the superadmin has role permission only', async () => {
    renderPage({
      ...superAdmin,
      permissions: ['menu.cho.kelola_role'],
    });

    expect(
      screen.queryByTestId('admin-user-management-tab')
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('admin-role-management-tab')).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(await screen.findByTestId('manajemen-role-form')).toBeVisible();
    expect(apiClient.fetchChoUsers).not.toHaveBeenCalled();
    expect(apiClient.fetchChoRoles).toHaveBeenCalledOnce();
    expect(apiClient.fetchChoPermissions).toHaveBeenCalledOnce();
  });

  it('does not load management APIs for a user-only permission grant', () => {
    renderPage({
      ...superAdmin,
      permissions: ['menu.cho.kelola_user'],
    });

    expect(screen.queryByTestId('admin-user-role-page')).not.toBeInTheDocument();
    expect(apiClient.fetchChoUsers).not.toHaveBeenCalled();
    expect(apiClient.fetchChoRoles).not.toHaveBeenCalled();
    expect(apiClient.fetchChoPermissions).not.toHaveBeenCalled();
  });

  it('shows icon-and-text select-all actions on the permission tab', async () => {
    vi.mocked(apiClient.fetchChoPermissions).mockResolvedValue({
      data: [
        {
          name: 'menu.cho.master_karyawan',
          label: 'Master Karyawan',
          module_code: 'CHO',
          menu_code: 'MASTER_KARYAWAN',
          route: '/cho/master_karyawan',
        },
      ],
    });

    renderPage({
      ...superAdmin,
      permissions: ['menu.cho.kelola_role'],
    });

    const selectAllButton = await screen.findByRole('button', {
      name: 'Pilih Semua',
    });
    expect(selectAllButton.querySelector('svg')).not.toBeNull();

    fireEvent.click(selectAllButton);

    const clearAllButton = await screen.findByRole('button', {
      name: 'Batal Semua',
    });
    expect(clearAllButton.querySelector('svg')).not.toBeNull();
  });

  it('opens the active tab form in a mobile dialog while keeping its table visible', async () => {
    vi.mocked(useIsMobile).mockReturnValue(true);
    renderPage();

    expect(
      await screen.findByTestId('manajemen-user-split-layout')
    ).toBeInTheDocument();
    expect(screen.getByTestId('manajemen-user-form-panel')).toHaveClass('hidden');
    expect(
      await screen.findByTestId('manajemen-user-table-scroll')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('manajemen-user-open-form-mobile'));
    expect(
      await screen.findByRole('dialog', { name: 'Tambah Pengguna Baru' })
    ).toBeVisible();
    expect(screen.getByTestId('manajemen-user-form-panel')).toHaveClass(
      'fixed'
    );
    expect(screen.getByTestId('manajemen-user-form')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));
    expect(screen.getByTestId('manajemen-user-form-panel')).toHaveClass('hidden');

    fireEvent.click(screen.getByTestId('admin-role-management-tab'));
    expect(
      await screen.findByTestId('manajemen-role-split-layout')
    ).toBeInTheDocument();
    expect(screen.getByTestId('manajemen-role-form-panel')).toHaveClass('hidden');
    fireEvent.click(screen.getByTestId('manajemen-role-open-form-mobile'));
    expect(
      await screen.findByRole('dialog', { name: 'Tambah Role Baru' })
    ).toBeVisible();
    expect(screen.getByTestId('manajemen-role-form-panel')).toHaveClass(
      'fixed'
    );
    expect(screen.getByTestId('manajemen-role-form')).toBeVisible();
  });

  it('freezes each Aksi column and uses secondary icon buttons in page mode', async () => {
    vi.mocked(apiClient.fetchChoUsers).mockResolvedValue({
      data: [
        {
          id: 8,
          name: 'Nadia Putri',
          email: 'nadia@foodlab.test',
          roles: ['staff'],
        },
      ],
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchChoRoles).mockResolvedValue({
      data: [
        {
          id: 3,
          name: 'staff',
          guard_name: 'web',
          permissions: [],
          users_count: 1,
        },
      ],
      meta: { count: 1 },
    });

    renderPage();

    await screen.findByText('Nadia Putri');
    expect(screen.getByRole('columnheader', { name: 'Aksi' })).toHaveClass(
      'sticky',
      'right-0'
    );
    expect(
      screen.getByTestId('user-actions-row-8').closest('td')
    ).toHaveClass('sticky', 'right-0');
    const editUserButton = screen.getByTestId('edit-user-row-8');
    expect(editUserButton.querySelector('svg')).not.toBeNull();
    expect(editUserButton).toHaveAccessibleName('Edit pengguna Nadia Putri');
    expect(editUserButton).not.toHaveTextContent('Edit');

    fireEvent.click(screen.getByTestId('admin-role-management-tab'));
    await screen.findByText('staff');
    expect(screen.getByRole('columnheader', { name: 'Aksi' })).toHaveClass(
      'sticky',
      'right-0'
    );
    expect(
      screen.getByTestId('role-actions-row-3').closest('td')
    ).toHaveClass('sticky', 'right-0');
    const editRoleButton = screen.getByTestId('edit-role-row-3');
    expect(editRoleButton.querySelector('svg')).not.toBeNull();
    expect(editRoleButton).toHaveAccessibleName('Edit role staff');
    expect(editRoleButton).not.toHaveTextContent('Edit');
  });

  it('loads the next user table page when the lazy table is scrolled', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    vi.mocked(apiClient.fetchChoUsers).mockImplementation(async (params) => {
      const page = params?.page ?? 1;
      const start = (page - 1) * 10;
      const count = page === 1 ? 10 : 1;
      return {
        data: Array.from({ length: count }, (_, index) => ({
          id: start + index + 1,
          name: `User ${start + index + 1}`,
          email: `user${start + index + 1}@foodlab.test`,
          roles: ['staff'],
        })),
        meta: { count: 11, page, per_page: 10, last_page: 2 },
      };
    });

    renderPage();
    expect(await screen.findByText('User 1')).toBeInTheDocument();
    const tableScroll = screen.getByTestId('manajemen-user-table-scroll');
    Object.defineProperties(tableScroll, {
      scrollHeight: { configurable: true, value: 300 },
      scrollTop: { configurable: true, value: 250 },
      clientHeight: { configurable: true, value: 50 },
    });

    fireEvent.scroll(tableScroll);

    expect(await screen.findByText('User 11')).toBeInTheDocument();
    expect(apiClient.fetchChoUsers).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ page: 2, per_page: 10 })
    );
  });

  it('loads the next role table page when the lazy table is scrolled', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    vi.mocked(apiClient.fetchChoRoles).mockImplementation(async (params) => {
      const page = params?.page ?? 1;
      const start = (page - 1) * 10;
      const count = page === 1 ? 10 : 1;
      return {
        data: Array.from({ length: count }, (_, index) => ({
          id: start + index + 1,
          name: `Role ${start + index + 1}`,
          guard_name: 'web',
          permissions: [],
          users_count: 0,
        })),
        meta: { count: 11, page, per_page: 10, last_page: 2 },
      };
    });

    renderPage({
      ...superAdmin,
      permissions: ['menu.cho.kelola_role'],
    });
    expect(await screen.findByText('Role 1')).toBeInTheDocument();
    const tableScroll = screen.getByTestId('manajemen-role-table-scroll');
    Object.defineProperties(tableScroll, {
      scrollHeight: { configurable: true, value: 300 },
      scrollTop: { configurable: true, value: 250 },
      clientHeight: { configurable: true, value: 50 },
    });

    fireEvent.scroll(tableScroll);

    expect(await screen.findByText('Role 11')).toBeInTheDocument();
    expect(apiClient.fetchChoRoles).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ page: 2, per_page: 10 })
    );
  });
});
