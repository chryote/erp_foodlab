import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  COMPANY_MENU_MODULES,
  DashboardHeader,
} from '@/components/ui/DashboardHeader';

describe('DashboardHeader', () => {
  it('keeps Presensi out of the CHO menubar because it is a first-level dashboard link', () => {
    const choModule = COMPANY_MENU_MODULES.find(
      (module) => module.code === 'CHO'
    );
    const attendanceMenu = choModule?.items.find(
      (item) => item.code === 'INPUT_PRESENSI'
    );
    expect(attendanceMenu?.children).toContainEqual(
      expect.objectContaining({
        code: 'VIEW_PRESENSI',
        title: 'Lihat presensi',
      })
    );
    expect(attendanceMenu?.children).not.toContainEqual(
      expect.objectContaining({ code: 'PRESENSI' })
    );
  });

  it('opens company menus on click, not while scrolling the menubar', async () => {
    const user = userEvent.setup();
    render(
      <DashboardHeader
        companies={[
          { id: 1, name: 'PT ABC' },
          { id: 2, name: 'PT XYZ' },
        ]}
        selectedCompanyId={1}
      />
    );

    const firstCompany = screen.getByTestId('dashboard-company-tab-1');
    fireEvent.pointerDown(firstCompany, { pointerType: 'touch' });
    fireEvent.pointerMove(firstCompany, { pointerType: 'touch' });

    expect(screen.queryByText('CFO')).not.toBeInTheDocument();

    await user.click(firstCompany);
    expect(await screen.findByText('CFO')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByText('CFO')).not.toBeInTheDocument();
    await user.keyboard('{ArrowDown}');
    expect(await screen.findByText('CFO')).toBeInTheDocument();
  });

  it('shows the fixed company module hierarchy and handles leaf selection', async () => {
    const user = userEvent.setup();
    const onSelectCompany = vi.fn();
    const onSelectModule = vi.fn();
    const onSelectSubMenu = vi.fn();
    const onSelectChildSubMenu = vi.fn();

    const DashboardHeaderHarness = () => {
      const [selectedCompanyId, setSelectedCompanyId] = useState(1);
      return (
        <DashboardHeader
          companies={[
            { id: 1, name: 'PT ABC' },
            { id: 2, name: 'PT XYZ' },
          ]}
          selectedCompanyId={selectedCompanyId}
          onSelectCompany={(company) => {
            onSelectCompany(company);
            setSelectedCompanyId(company.id);
          }}
          onSelectModule={onSelectModule}
          onSelectSubMenu={onSelectSubMenu}
          onSelectChildSubMenu={onSelectChildSubMenu}
        />
      );
    };
    render(<DashboardHeaderHarness />);

    const firstCompany = screen.getByTestId('dashboard-company-tab-1');
    const secondCompany = screen.getByTestId('dashboard-company-tab-2');
    expect(firstCompany).toHaveClass('after:bg-primary');
    expect(secondCompany).not.toHaveClass('after:bg-primary');

    await user.click(secondCompany);
    expect(onSelectCompany).not.toHaveBeenCalled();
    expect(firstCompany).toHaveClass('after:bg-primary');
    expect(secondCompany).not.toHaveClass('after:bg-primary');

    await user.keyboard('{ArrowDown}{ArrowRight}{ArrowRight}');

    expect(await screen.findByText('Daftar pemegang saham')).toBeInTheDocument();
    expect(screen.getByText('Kelola pemegang saham')).toBeInTheDocument();
    expect(onSelectCompany).not.toHaveBeenCalled();
    expect(onSelectModule).not.toHaveBeenCalled();
    expect(onSelectSubMenu).not.toHaveBeenCalled();

    await user.keyboard('{Enter}');

    expect(onSelectCompany).toHaveBeenCalledWith(
      expect.objectContaining({ id: 2, name: 'PT XYZ' })
    );
    expect(secondCompany).toHaveClass('after:bg-primary');
    expect(firstCompany).not.toHaveClass('after:bg-primary');
    expect(onSelectModule).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'CFO' })
    );
    expect(onSelectSubMenu).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'INPUT_MODAL', title: 'Kelola pemegang saham' })
    );
    expect(onSelectChildSubMenu).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'DAFTAR_KAPITAL_PERUSAHAAN',
        title: 'Daftar pemegang saham',
      })
    );
  });

  it('shows CHO-specific employee and attendance menu children', async () => {
    const user = userEvent.setup();
    render(
      <DashboardHeader
        companies={[{ id: 1, name: 'PT ABC' }]}
        user={{
          id: 2,
          name: 'Regular User',
          email: 'user@foodlab.test',
          permissions: [
            'menu.cho.master_karyawan',
            'menu.cho.scanner_absensi',
          ],
        }}
        selectedCompanyId={1}
      />
    );

    await user.click(screen.getByTestId('dashboard-company-tab-1'));
    await user.hover(screen.getByText('CHO'));

    expect(await screen.findByText('Kelola karyawan (SDM)')).toBeInTheDocument();
    expect(screen.queryByText('Kelola presensi')).not.toBeInTheDocument();
    expect(screen.getByTestId('dashboard-presensi')).toBeInTheDocument();
    expect(screen.queryByText('Kelola pemegang saham')).not.toBeInTheDocument();
  });

  it('shows company management only to superadmins with its permission', async () => {
    const onNavigateAdminMasterModal = vi.fn();
    const { rerender } = render(
      <DashboardHeader
        companies={[]}
        user={{
          id: 1,
          name: 'Regular User',
          email: 'user@foodlab.test',
          role: 'user',
        }}
        onNavigateAdminMasterModal={onNavigateAdminMasterModal}
      />
    );
    expect(
      screen.queryByTestId('dashboard-admin-master-modal')
    ).not.toBeInTheDocument();

    rerender(
      <DashboardHeader
        companies={[]}
        user={{
          id: 1,
          name: 'Admin User',
          email: 'admin@foodlab.test',
          roles: ['superadmin'],
          permissions: [],
        }}
        onNavigateAdminMasterModal={onNavigateAdminMasterModal}
      />
    );
    expect(
      screen.queryByTestId('dashboard-admin-master-modal')
    ).not.toBeInTheDocument();

    rerender(
      <DashboardHeader
        companies={[]}
        user={{
          id: 1,
          name: 'Admin User',
          email: 'admin@foodlab.test',
          roles: ['superadmin'],
          permissions: ['menu.cfo.perusahaan'],
        }}
        onNavigateAdminMasterModal={onNavigateAdminMasterModal}
      />
    );
    await userEvent.setup().click(
      screen.getByTestId('dashboard-admin-master-modal')
    );
    expect(onNavigateAdminMasterModal).toHaveBeenCalledOnce();
  });

  it('shows user and role management only to superadmins with a management permission', () => {
    const { rerender } = render(
      <DashboardHeader
        companies={[]}
        user={{
          id: 1,
          name: 'Admin User',
          email: 'admin@foodlab.test',
          roles: ['superadmin'],
          permissions: [],
        }}
      />
    );
    expect(
      screen.queryByTestId('dashboard-admin-user-roles')
    ).not.toBeInTheDocument();

    rerender(
      <DashboardHeader
        companies={[]}
        user={{
          id: 1,
          name: 'Admin User',
          email: 'admin@foodlab.test',
          roles: ['superadmin'],
          permissions: ['menu.cho.kelola_role'],
        }}
      />
    );
    expect(
      screen.getByTestId('dashboard-admin-user-roles')
    ).toBeInTheDocument();
  });

  it('shows Presensi in the first header row only to users with scanner access', async () => {
    const user = userEvent.setup();
    const onNavigatePresensi = vi.fn();

    const { rerender } = render(
      <DashboardHeader
        companies={[{ id: 1, name: 'PT ABC' }]}
        selectedCompanyId={1}
        user={{
          id: 2,
          name: 'Regular User',
          email: 'user@foodlab.test',
          permissions: ['menu.cho.scanner_absensi'],
        }}
        onNavigatePresensi={onNavigatePresensi}
      />
    );

    const presensiButton = screen.getByTestId('dashboard-presensi');
    expect(presensiButton).toHaveTextContent('Presensi');

    await user.click(presensiButton);
    expect(onNavigatePresensi).toHaveBeenCalledOnce();

    rerender(
      <DashboardHeader
        companies={[{ id: 1, name: 'PT ABC' }]}
        selectedCompanyId={1}
        user={{
          id: 2,
          name: 'Regular User',
          email: 'user@foodlab.test',
          permissions: [],
        }}
        onNavigatePresensi={onNavigatePresensi}
      />
    );
    expect(screen.queryByTestId('dashboard-presensi')).not.toBeInTheDocument();
  });

  it('shows only the Presensi underline while the attendance page is active', () => {
    render(
      <DashboardHeader
        companies={[{ id: 1, name: 'PT ABC' }]}
        selectedCompanyId={1}
        isPresensiActive
        user={{
          id: 1,
          name: 'Admin User',
          email: 'admin@foodlab.test',
          roles: ['superadmin'],
          permissions: [
            'menu.cfo.perusahaan',
            'menu.cho.kelola_role',
            'menu.cho.scanner_absensi',
          ],
        }}
      />
    );

    expect(screen.getByTestId('dashboard-presensi')).toHaveClass(
      'after:bg-primary'
    );
    expect(screen.getByTestId('dashboard-presensi')).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(screen.getByTestId('dashboard-series-tab-1')).not.toHaveClass(
      'after:bg-primary'
    );
    expect(screen.getByTestId('dashboard-company-tab-1')).not.toHaveClass(
      'after:bg-primary'
    );
  });

  it('moves the underline from the admin page to series and company tabs when a series is opened', async () => {
    const user = userEvent.setup();
    const DashboardHeaderHarness = () => {
      const [selectedSeries, setSelectedSeries] = useState(2);
      return (
        <DashboardHeader
          companies={[
            { id: 1, name: 'PT ABC', series: 1 },
            { id: 2, name: 'PT XYZ', series: 2 },
          ]}
          selectedSeries={selectedSeries}
          selectedCompanyId={2}
          user={{
            id: 1,
            name: 'Admin User',
            email: 'admin@foodlab.test',
            roles: ['superadmin'],
            permissions: ['menu.cfo.perusahaan'],
          }}
          isAdminMasterModalActive
          onSelectSeries={setSelectedSeries}
        />
      );
    };

    render(
      <DashboardHeaderHarness />
    );

    const selectedSeries = screen.getByTestId('dashboard-series-tab-2');
    const selectedCompany = screen.getByTestId('dashboard-company-tab-2');
    const adminPage = screen.getByTestId('dashboard-admin-master-modal');

    expect(adminPage).toHaveClass('after:absolute');
    expect(selectedSeries).not.toHaveClass('after:absolute');
    expect(selectedCompany).not.toHaveClass('after:absolute');

    await user.click(selectedSeries);

    expect(adminPage).not.toHaveClass('after:absolute');
    expect(selectedSeries).toHaveClass('after:absolute');
    expect(selectedCompany).toHaveClass('after:absolute');
    expect(adminPage).toHaveAttribute('aria-current', 'page');
  });

  it('selects a module menu item directly when it has no child menu', async () => {
    const user = userEvent.setup();
    const onSelectCompany = vi.fn();
    const onSelectModule = vi.fn();
    const onSelectSubMenu = vi.fn();
    const onSelectChildSubMenu = vi.fn();
    render(
      <DashboardHeader
        companies={[{ id: 1, name: 'PT ABC' }]}
        selectedCompanyId={1}
        onSelectCompany={onSelectCompany}
        onSelectModule={onSelectModule}
        onSelectSubMenu={onSelectSubMenu}
        onSelectChildSubMenu={onSelectChildSubMenu}
      />
    );

    await user.click(screen.getByTestId('dashboard-company-tab-1'));
    await user.keyboard(
      '{ArrowDown}{ArrowRight}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{Enter}'
    );

    expect(onSelectCompany).toHaveBeenCalledWith(
      expect.objectContaining({ id: 1, name: 'PT ABC' })
    );
    expect(onSelectModule).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'CFO' })
    );
    expect(onSelectSubMenu).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'ARUS_KAS',
        title: 'Arus kas',
      })
    );
    expect(onSelectChildSubMenu).not.toHaveBeenCalled();
  });
});
