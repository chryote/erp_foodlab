import React, { useEffect, useMemo, useState } from 'react';
import { LogOut } from 'lucide-react';
import {
  type AuthUser,
  type Company,
  type ErpModuleCode,
  type ErpModuleOverview,
} from '@/api/client';
import { Button } from './Button';
import { ConfirmDialog } from './Modal';
import { ThemeToggle } from './ThemeToggle';
import { cn } from '@/lib/utils';
import {
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger,
} from '@/components/ui/shadcn/menubar';
import type { HorizontalMenuItem } from './HorizontalMenuCard';
import {
  DEFAULT_CFO_MODULE,
} from '@/modules/CFO/CfoModuleCard';
import {
  DEFAULT_CHO_MODULE,
} from '@/modules/CHO/ChoModuleCard';
import {
  DEFAULT_CPO_MODULE,
} from '@/modules/CPO/CpoModuleCard';
import {
  CDO_MENU_ITEMS,
  DEFAULT_CDO_MODULE,
} from '@/modules/CDO/CdoModuleCard';
import {
  DEFAULT_CMO_MODULE,
} from '@/modules/CMO/CmoModuleCard';
import { CMO_PAGE_MENU_ITEMS } from '@/modules/CMO/cmoMenuItems';
import {
  canAccessModule,
  filterMenuItemsByPermission,
  hasAttendancePagePermission,
  hasSuperAdminPermission,
  isRbacEnforced,
} from '@/lib/permissions';
import { useTheme } from '@/lib/theme';

const CPO_DASHBOARD_MENU_ITEMS: HorizontalMenuItem[] = [
  { code: 'KELOLA_VENDOR', title: 'Kelola Vendor', permission: 'menu.cpo.kelola_vendor' },
  { code: 'INPUT_ITEM', title: 'Kelola Item', permission: 'menu.cpo.master_item' },
  { code: 'INPUT_PAKET', title: 'Kelola Paket Awal', permission: 'menu.cpo.master_paket' },
  {
    code: 'MASTER_EKSPEDISI',
    title: 'Ekspedisi & tarif',
    permission: 'menu.cmo.input_ekspedisi',
  },
];

const CFO_DASHBOARD_MENU_ITEMS: HorizontalMenuItem[] = [
  {
    code: 'INPUT_MODAL',
    title: 'Kelola pemegang saham',
    children: [
      { code: 'PERUSAHAAN', title: 'Kelola pemegang saham', permission: 'menu.cfo.perusahaan' },
      {
        code: 'DAFTAR_KAPITAL_PERUSAHAAN',
        title: 'Daftar pemegang saham',
        permission: 'menu.cfo.daftar_kapital_perusahaan',
      },
    ],
  },
  {
    code: 'MASTER_REKENING_PERUSAHAAN',
    title: 'Master Rekening Perusahaan',
    permission: 'menu.cfo.master_rekening_perusahaan',
  },
  {
    code: 'OUTLET',
    title: 'Master Outlet',
    permission: 'menu.cfo.outlet',
  },
  {
    code: 'INPUT_OPERASIONAL',
    title: 'Kelola data operasional',
    children: [
      {
        code: 'MASTER_OPERASIONAL',
        title: 'Kelola kategori dan tipe',
        permission: 'menu.cfo.master_operasional',
      },
      {
        code: 'ITEM_OPERASIONAL',
        title: 'Kelola item operasional',
        permission: 'menu.cfo.item_operasional',
      },
      {
        code: 'VIEW_OPERASIONAL',
        title: 'Ringkasan pengeluaran',
        permission: 'menu.cfo.view_operasional',
      },
    ],
  },
  {
    code: 'INPUT_ASET',
    title: 'Kelola asset',
    children: [
      { code: 'MASTER_ASET', title: 'Master data asset', permission: 'menu.cfo.master_aset' },
      { code: 'VIEW_ASET', title: 'Ringkasan asset', permission: 'menu.cfo.view_aset' },
    ],
  },
  { code: 'ARUS_KAS', title: 'Arus kas', permission: 'menu.cfo.arus_kas' },
  { code: 'LABA_RUGI', title: 'Laba dan rugi', permission: 'menu.cfo.laba_rugi' },
  { code: 'NERACA', title: 'Neraca', permission: 'menu.cfo.neraca' },
];

const CHO_DASHBOARD_MENU_ITEMS: HorizontalMenuItem[] = [
  {
    code: 'INPUT_SDM',
    title: 'Kelola karyawan (SDM)',
    children: [
      {
        code: 'MASTER_KARYAWAN',
        title: 'Master data karyawan',
        permission: 'menu.cho.master_karyawan',
      },
      {
        code: 'INPUT_KARYAWAN',
        title: 'Input karyawan',
        permission: 'menu.cho.input_karyawan',
      },
    ],
  },
  {
    code: 'INPUT_PRESENSI',
    title: 'Kelola presensi',
    children: [
      {
        code: 'MASTER_PRESENSI',
        title: 'Master data presensi',
        permission: 'menu.cho.master_presensi',
      },
      {
        code: 'INPUT_ABSENSI',
        title: 'Input presensi',
        permission: 'menu.cho.input_absensi',
      },
      {
        code: 'VIEW_PRESENSI',
        title: 'Lihat presensi',
        permission: 'menu.cho.view_presensi',
      },
    ],
  },
  {
    code: 'INPUT_PENGGAJIAN',
    title: 'Kelola penggajian',
    children: [
      {
        code: 'INPUT_PAYROLL',
        title: 'Input payroll',
        permission: 'menu.cho.input_payroll',
      },
    ],
  },
];

export const COMPANY_MENU_MODULES: Array<{
  code: ErpModuleCode;
  fallback: ErpModuleOverview;
  items: HorizontalMenuItem[];
}> = [
  { code: 'CFO', fallback: DEFAULT_CFO_MODULE, items: CFO_DASHBOARD_MENU_ITEMS },
  { code: 'CHO', fallback: DEFAULT_CHO_MODULE, items: CHO_DASHBOARD_MENU_ITEMS },
  { code: 'CPO', fallback: DEFAULT_CPO_MODULE, items: CPO_DASHBOARD_MENU_ITEMS },
  { code: 'CDO', fallback: DEFAULT_CDO_MODULE, items: CDO_MENU_ITEMS },
  { code: 'CMO', fallback: DEFAULT_CMO_MODULE, items: CMO_PAGE_MENU_ITEMS },
];

export interface DashboardHeaderProps {
  companies: Company[];
  selectedSeries?: number;
  selectedCompanyId?: number | null;
  user?: AuthUser | null;
  userLoading?: boolean;
  modulesMap?: Partial<Record<ErpModuleCode, ErpModuleOverview>>;
  selectedModuleCode?: ErpModuleCode | null;
  selectedSubMenuCode?: string | null;
  selectedChildSubMenuCode?: string | null;
  onSelectSeries?: (series: number) => void;
  onSelectCompany?: (company: Company) => void;
  onSelectModule?: (module: ErpModuleOverview) => void;
  onSelectSubMenu?: (item: HorizontalMenuItem) => void;
  onSelectChildSubMenu?: (item: HorizontalMenuItem) => void;
  onSelectItem?: (
    company: Company,
    moduleCode: ErpModuleCode,
    menuItem: HorizontalMenuItem,
    childItem?: HorizontalMenuItem
  ) => void;
  onNavigateAdminMasterModal?: () => void;
  onNavigateAdminUserRoles?: () => void;
  onNavigatePresensi?: () => void;
  isAdminMasterModalActive?: boolean;
  isAdminUserRolesActive?: boolean;
  isPresensiActive?: boolean;
  onLogout?: () => void | Promise<void>;
}

export const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  companies,
  selectedSeries,
  selectedCompanyId,
  user,
  userLoading = false,
  modulesMap = {},
  selectedModuleCode = null,
  selectedSubMenuCode = null,
  selectedChildSubMenuCode = null,
  onSelectSeries,
  onSelectCompany,
  onSelectModule,
  onSelectSubMenu,
  onSelectChildSubMenu,
  onSelectItem,
  onNavigateAdminMasterModal,
  onNavigateAdminUserRoles,
  onNavigatePresensi,
  isAdminMasterModalActive = false,
  isAdminUserRolesActive = false,
  isPresensiActive = false,
  onLogout,
}) => {
  const theme = useTheme();
  const [logoutConfirmationOpen, setLogoutConfirmationOpen] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [openCompanyMenuId, setOpenCompanyMenuId] = useState<number | null>(
    null
  );
  const [seriesSelectedOnAdminPage, setSeriesSelectedOnAdminPage] =
    useState(false);
  useEffect(() => {
    setSeriesSelectedOnAdminPage(false);
  }, [isAdminMasterModalActive, isAdminUserRolesActive]);
  const seriesList = useMemo(
    () =>
      Array.from(new Set(companies.map((company) => company.series ?? 1))).sort(
        (firstList, secondList) => firstList - secondList
      ),
    [companies]
  );
  const activeSeries =
    selectedSeries !== undefined && seriesList.includes(selectedSeries)
      ? selectedSeries
      : (seriesList[0] ?? 1);
  const showSeriesAndCompanyIndicators =
    !isPresensiActive &&
    (!(isAdminMasterModalActive || isAdminUserRolesActive) ||
      seriesSelectedOnAdminPage);
  const showAdminPageIndicator =
    (isAdminMasterModalActive || isAdminUserRolesActive) &&
    !seriesSelectedOnAdminPage;
  const companiesInActiveSeries = companies.filter(
    (company) => (company.series ?? 1) === activeSeries
  );

  const handleConfirmLogout = async () => {
    if (!onLogout) {
      return;
    }

    setLogoutLoading(true);
    try {
      await onLogout();
    } finally {
      setLogoutLoading(false);
      setLogoutConfirmationOpen(false);
    }
  };

  return (
    <>
    <header className="sticky top-0 z-40 border-b border-border bg-background shadow-sm">
      <nav className="mx-auto max-w-340 px-4 sm:px-6 lg:px-8">
        <div className="flex min-h-14 items-center gap-4 border-b border-border">
          <div className="flex shrink-0 items-center gap-2.5">
            <span
              role="img"
              aria-label="FoodLab logo"
              className="grid h-full place-items-center rounded-lg"
            >
              <img
                src="/black-logo.png"
                alt=""
                aria-hidden="true"
                width={64}
                height={64}
                className="dashboard-header-logo dashboard-header-logo--light"
              />
              <img
                src="/white-logo.png"
                alt=""
                aria-hidden="true"
                width={64}
                height={64}
                className="dashboard-header-logo dashboard-header-logo--dark"
              />
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Company series"
            className="flex min-w-0 flex-1 items-stretch gap-1 overflow-x-auto self-stretch"
          >
            {seriesList.map((series) => {
              const isSelected = series === activeSeries;
              return (
                <button
                  key={series}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  data-testid={`dashboard-series-tab-${series}`}
                  onClick={() => {
                    if (isAdminMasterModalActive || isAdminUserRolesActive) {
                      setSeriesSelectedOnAdminPage(true);
                    }
                    onSelectSeries?.(series);
                  }}
                  className={cn(
                    'relative shrink-0 px-3 text-xs font-semibold transition-colors sm:px-4',
                    isSelected && showSeriesAndCompanyIndicators
                      ? 'after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:bg-primary'
                      : ''
                  )}
                >
                  {`Seri ${series}`}
                </button>
              );
            })}
            {hasSuperAdminPermission(user, 'menu.cfo.perusahaan') && (
              <button
                type="button"
                aria-current={isAdminMasterModalActive ? 'page' : undefined}
                data-testid="dashboard-admin-master-modal"
                onClick={() => {
                  setSeriesSelectedOnAdminPage(false);
                  onNavigateAdminMasterModal?.();
                }}
                className={cn(
                  'relative shrink-0 px-3 text-xs font-semibold transition-colors sm:px-4',
                  isAdminMasterModalActive && showAdminPageIndicator
                    ? 'after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:bg-primary'
                    : ''
                )}
              >
                Kelola Perusahaan
              </button>
            )}
            {hasSuperAdminPermission(user, 'menu.cho.kelola_role') && (
              <button
                type="button"
                aria-current={isAdminUserRolesActive ? 'page' : undefined}
                data-testid="dashboard-admin-user-roles"
                onClick={() => {
                  setSeriesSelectedOnAdminPage(false);
                  onNavigateAdminUserRoles?.();
                }}
                className={cn(
                  'relative shrink-0 px-3 text-xs font-semibold transition-colors sm:px-4',
                  isAdminUserRolesActive && showAdminPageIndicator
                    ? 'after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:bg-primary'
                    : ''
                )}
              >
                Manajemen User & Role
              </button>
            )}
            {hasAttendancePagePermission(user) && (
              <button
                type="button"
                aria-current={isPresensiActive ? 'page' : undefined}
                data-testid="dashboard-presensi"
                disabled={!selectedCompanyId}
                onClick={() => onNavigatePresensi?.()}
                className={cn(
                  'relative shrink-0 px-3 text-xs font-semibold transition-colors sm:px-4',
                  isPresensiActive &&
                    'after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:bg-primary'
                )}
              >
                Presensi
              </button>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {user ? (
              <span
                aria-label={`Signed in as ${user.name}, ${user.email ?? user.username ?? ''}`}
                className="hidden max-w-48 sm:block"
              >
                <span className="block truncate text-xs font-medium text-foreground">
                  Hi, <span>{user.name}</span>
                </span>
                <span className="block truncate text-[10px] text-muted-foreground">
                  {user.email ?? (user.username ? `@${user.username}` : '-')}
                </span>
              </span>
            ) : userLoading ? (
              <span
                role="status"
                className="hidden text-xs text-muted-foreground sm:block"
              >
                Memuat pengguna...
              </span>
            ) : null}
            {onLogout && (
              <Button
                variant="secondary"
                aria-label="Keluar"
                onClick={() => setLogoutConfirmationOpen(true)}
                className="size-9 px-0"
              >
                <LogOut aria-hidden="true" className="size-4" />
              </Button>
            )}
          </div>
        </div>

        <div className="flex min-h-12 items-center justify-between gap-3">
          <Menubar
            aria-label="Companies"
            value={openCompanyMenuId?.toString() ?? ''}
            onValueChange={(value) => {
              if (!value) {
                setOpenCompanyMenuId(null);
              }
            }}
            className="flex h-auto min-h-12 min-w-0 flex-1 justify-start gap-1 overflow-x-auto rounded-none border-0 bg-transparent p-0 shadow-none"
          >
            {companiesInActiveSeries.map((company) => {
              const isSelected = selectedCompanyId === company.id;
              return (
                <MenubarMenu key={company.id} value={company.id.toString()}>
                  <MenubarTrigger
                    aria-selected={isSelected}
                    aria-current={isSelected ? 'page' : undefined}
                    data-testid={`dashboard-company-tab-${company.id}`}
                    onClick={() =>
                      setOpenCompanyMenuId(
                        openCompanyMenuId === company.id ? null : company.id
                      )
                    }
                    onKeyDown={(event) => {
                      if (event.key === 'ArrowDown') {
                        setOpenCompanyMenuId(company.id);
                      }
                    }}
                    className={cn(
                      'relative h-12 shrink-0 rounded-sm px-3 text-xs font-semibold transition-colors sm:px-4',
                      isSelected && showSeriesAndCompanyIndicators
                        ? 'after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:bg-primary'
                        : ''
                    )}
                  >
                    {company.name}
                  </MenubarTrigger>
                  <MenubarContent className={`max-w-max ${theme === "dark" ? 'border-gray-800' : 'border-gray-200'}`}>
                    {COMPANY_MENU_MODULES.map((moduleConfig) => {
                      const module =
                        modulesMap[moduleConfig.code] ?? moduleConfig.fallback;
                      const baseMenuItems =
                        moduleConfig.code === 'CFO'
                          ? moduleConfig.items.map((menuItem) =>
                              menuItem.code === 'INPUT_MODAL'
                                ? {
                                    ...menuItem,
                                    children: menuItem.children?.filter(
                                      (childItem) =>
                                        childItem.code !== 'PERUSAHAAN'
                                    ),
                                  }
                                : menuItem
                            )
                          : moduleConfig.items;

                      const menuItems = filterMenuItemsByPermission(
                        baseMenuItems,
                        user
                      );

                      if (
                        isRbacEnforced(user) &&
                        !canAccessModule(baseMenuItems, user)
                      ) {
                        return null;
                      }

                      return (
                        <MenubarSub key={moduleConfig.code}>
                          <MenubarSubTrigger
                            className="border-b last:border-none border-border"
                            aria-current={
                              selectedModuleCode === moduleConfig.code
                                ? 'page'
                                : undefined
                            }
                          >
                            {moduleConfig.code}
                          </MenubarSubTrigger>
                          <MenubarSubContent className={`w-max ${theme === "dark" ? 'border-gray-800' : 'border-gray-200'}`}>
                            {menuItems.map((menuItem) =>
                              menuItem.children?.length ? (
                                <MenubarSub key={menuItem.code}>
                                  <MenubarSubTrigger
                                    className="border-b last:border-none border-border"
                                    aria-current={
                                      selectedSubMenuCode === menuItem.code
                                        ? 'page'
                                        : undefined
                                    }
                                  >
                                    {menuItem.title}
                                  </MenubarSubTrigger>
                                  <MenubarSubContent className={`w-max ${theme === "dark" ? 'border-gray-800' : 'border-gray-200'}`}>
                                    {menuItem.children.map((childItem, index) => (
                                      <MenubarItem
                                        key={`${childItem.code}-${index}`}
                                        className="border-b last:border-none border-border"
                                        aria-current={
                                          selectedChildSubMenuCode === childItem.code
                                            ? 'page'
                                            : undefined
                                        }
                                        onSelect={() => {
                                          onSelectCompany?.(company);
                                          onSelectModule?.(module);
                                          onSelectSubMenu?.(menuItem);
                                          onSelectChildSubMenu?.(childItem);
                                          onSelectItem?.(
                                            company,
                                            moduleConfig.code,
                                            menuItem,
                                            childItem
                                          );
                                        }}
                                      >
                                        {childItem.title}
                                      </MenubarItem>
                                    ))}
                                  </MenubarSubContent>
                                </MenubarSub>
                              ) : (
                                <MenubarItem
                                  key={menuItem.code}
                                  className="border-b last:border-none border-border"
                                  aria-current={
                                    selectedSubMenuCode === menuItem.code
                                      ? 'page'
                                      : undefined
                                  }
                                  onSelect={() => {
                                    onSelectCompany?.(company);
                                    onSelectModule?.(module);
                                    onSelectSubMenu?.(menuItem);
                                    onSelectItem?.(company, moduleConfig.code, menuItem);
                                  }}
                                >
                                  {menuItem.title}
                                </MenubarItem>
                              )
                            )}
                          </MenubarSubContent>
                        </MenubarSub>
                      );
                    })}
                  </MenubarContent>
                </MenubarMenu>
              );
            })}
          </Menubar>

          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle showLabel />
          </div>
        </div>
      </nav>
    </header>
    <ConfirmDialog
      isOpen={logoutConfirmationOpen}
      title="Konfirmasi keluar"
      message="Anda yakin ingin keluar dari aplikasi?"
      confirmLabel={logoutLoading ? 'Keluar...' : 'Ya, keluar'}
      cancelLabel="Batal"
      loading={logoutLoading}
      testId="logout-confirm-dialog"
      onConfirm={handleConfirmLogout}
      onCancel={() => setLogoutConfirmationOpen(false)}
    />
    </>
  );
};
