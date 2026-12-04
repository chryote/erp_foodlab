import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LogOut } from 'lucide-react';
import {
  fetchCmoEnums,
  fetchDefaultPackages,
  type AuthUser,
  type Company,
  type DefaultPackage,
  type EnumOption,
  type ErpModuleCode,
  type ErpModuleOverview,
} from '@/api/client';
import {
  CMO_LIST_PAGE_SIZE,
  DEFAULT_CMO_ENUMS,
  getPaymentTypeMenuTitle,
  groupDefaultPackagesByBrand,
} from '@/lib/cmoResources';
import { useDebouncedSearch } from '@/lib/useDebouncedValue';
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
} from './shadcn/menubar';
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
  CMO_MENU_ITEMS,
  DEFAULT_CMO_MODULE,
} from '@/modules/CMO/CmoModuleCard';
import {
  canAccessModule,
  filterMenuItemsByPermission,
  hasPermission,
  isRbacEnforced,
  isSuperAdminUser,
} from '@/lib/permissions';
import { useTheme } from '@/lib/theme';

const CPO_DASHBOARD_MENU_ITEMS: HorizontalMenuItem[] = [
  { code: 'KELOLA_VENDOR', title: 'Kelola Vendor', permission: 'menu.cpo.kelola_vendor' },
  { code: 'INPUT_ITEM', title: 'Kelola Item', permission: 'menu.cpo.master_item' },
  { code: 'INPUT_PAKET', title: 'Kelola Paket Awal', permission: 'menu.cpo.master_paket' },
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
  { code: 'CMO', fallback: DEFAULT_CMO_MODULE, items: CMO_MENU_ITEMS },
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
  onSelectPaketUsahaItem?: (
    company: Company,
    menuItem: HorizontalMenuItem,
    brandName: string,
    paymentType: EnumOption
  ) => void;
  onNavigateAdminMasterModal?: () => void;
  isAdminMasterModalActive?: boolean;
  onLogout?: () => void | Promise<void>;
}

interface PaketUsahaHeaderSubMenuProps {
  company: Company;
  module: ErpModuleOverview;
  menuItem: HorizontalMenuItem;
  theme: string;
  selectedSubMenuCode: string | null;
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
  onSelectPaketUsahaItem?: (
    company: Company,
    menuItem: HorizontalMenuItem,
    brandName: string,
    paymentType: EnumOption
  ) => void;
}

const PaketUsahaHeaderSubMenu: React.FC<PaketUsahaHeaderSubMenuProps> = ({
  company,
  module,
  menuItem,
  theme,
  selectedSubMenuCode,
  onSelectCompany,
  onSelectModule,
  onSelectSubMenu,
  onSelectChildSubMenu,
  onSelectItem,
  onSelectPaketUsahaItem,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search);
  const [packages, setPackages] = useState<DefaultPackage[]>([]);
  const [paymentTypes, setPaymentTypes] = useState(
    DEFAULT_CMO_ENUMS.payment_type
  );
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const requestId = useRef(0);

  const loadPage = useCallback(
    async (pageToLoad: number, searchTerm: string, append: boolean) => {
      const request = ++requestId.current;
      if (append) {
        setLoadingMore(true);
        setLoadMoreError(null);
      } else {
        setLoading(true);
        setError(null);
        setLoadMoreError(null);
      }

      try {
        const [response, enumsResponse] = await Promise.all([
          fetchDefaultPackages({
            page: pageToLoad,
            per_page: CMO_LIST_PAGE_SIZE,
            company_owner_id: company.id,
            search: searchTerm.trim() || undefined,
            sort: 'brand_name,id',
          }),
          append ? Promise.resolve(null) : fetchCmoEnums(),
        ]);
        if (request !== requestId.current) return;

        setPackages((current) =>
          append ? [...current, ...response.data] : response.data
        );
        setPage(pageToLoad);
        setHasMore(
          response.meta.last_page !== undefined
            ? pageToLoad < response.meta.last_page
            : response.data.length === CMO_LIST_PAGE_SIZE
        );
        if (enumsResponse?.data?.payment_type?.length) {
          setPaymentTypes(enumsResponse.data.payment_type);
        }
      } catch (requestError) {
        if (request !== requestId.current) return;
        const message =
          requestError instanceof Error
            ? requestError.message
            : 'Gagal memuat daftar Paket Usaha.';
        if (append) {
          setLoadMoreError(message);
        } else {
          setError(message);
        }
      } finally {
        if (request === requestId.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [company.id]
  );

  useEffect(() => {
    if (!isOpen) return;
    setPackages([]);
    setPage(0);
    setHasMore(false);
    void loadPage(1, debouncedSearch, false);
    return () => {
      requestId.current += 1;
    };
  }, [debouncedSearch, isOpen, loadPage]);

  const { brandNames } = useMemo(() => {
    const grouped = groupDefaultPackagesByBrand(packages, company.id);
    return {
      ...grouped,
      brandNames: grouped.brandNames.sort((first, second) =>
        first.localeCompare(second, 'id', { sensitivity: 'base' })
      ),
    };
  }, [company.id, packages]);

  const contentBorderClass =
    theme === 'dark' ? 'border-gray-800' : 'border-gray-200';

  return (
    <MenubarSub onOpenChange={setIsOpen}>
      <MenubarSubTrigger
        className="border-b last:border-none border-border"
        aria-current={
          selectedSubMenuCode === menuItem.code ? 'page' : undefined
        }
      >
        {menuItem.title}
      </MenubarSubTrigger>
      <MenubarSubContent
        className={`w-[250px] max-w-[250px] ${contentBorderClass}`}
      >
        <div className="w-full max-w-[250px] p-2">
          <label
            htmlFor={`dashboard-paket-usaha-search-${company.id}`}
            className="mb-1 block text-xs font-medium text-muted-foreground"
          >
            Cari Paket Usaha
          </label>
          <input
            id={`dashboard-paket-usaha-search-${company.id}`}
            type="search"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === 'Enter') {
                event.preventDefault();
                submitSearch();
              }
            }}
            placeholder="Cari nama brand..."
            data-testid="dashboard-paket-usaha-search"
            className="mb-2 h-8 w-full max-w-[250px] rounded-md border border-input bg-background px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        {loading ? (
          <MenubarItem disabled>Memuat paket usaha...</MenubarItem>
        ) : error ? (
          <div
            role="alert"
            className="max-w-64 whitespace-normal px-3 py-2 text-sm text-destructive"
          >
            <p>{error}</p>
            <button
              type="button"
              onClick={() =>
                void loadPage(1, debouncedSearch, false)
              }
              className="mt-1 underline"
            >
              Coba lagi
            </button>
          </div>
        ) : brandNames.length === 0 ? (
          <MenubarItem disabled>Belum ada paket usaha</MenubarItem>
        ) : (
          <div
            className="max-h-48 overflow-y-auto overscroll-contain"
            data-testid="dashboard-paket-usaha-brand-scroll"
            onScroll={(event) => {
              const element = event.currentTarget;
              if (
                element.scrollHeight - element.scrollTop - element.clientHeight <
                32 &&
                hasMore &&
                !loadingMore
              ) {
                void loadPage(page + 1, debouncedSearch, true);
              }
            }}
          >
            {brandNames.map((brandName) => (
              <MenubarSub key={brandName}>
                <MenubarSubTrigger className="min-h-10 border-b last:border-none border-border">
                  {brandName}
                </MenubarSubTrigger>
                <MenubarSubContent className={`w-max ${contentBorderClass}`}>
                  {paymentTypes.map((option) => {
                    const title = getPaymentTypeMenuTitle(option);
                    const childItem: HorizontalMenuItem = {
                      code: `PAKET_USAHA_${option.value.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`,
                      title: `${brandName} - ${title}`,
                    };
                    return (
                      <MenubarItem
                        key={option.value}
                        className="border-b last:border-none border-border"
                        onSelect={() => {
                          onSelectCompany?.(company);
                          onSelectModule?.(module);
                          onSelectSubMenu?.(menuItem);
                          onSelectChildSubMenu?.(childItem);
                          if (onSelectPaketUsahaItem) {
                            onSelectPaketUsahaItem(
                              company,
                              menuItem,
                              brandName,
                              option
                            );
                          } else {
                            onSelectItem?.(company, 'CMO', menuItem);
                          }
                        }}
                      >
                        {title}
                      </MenubarItem>
                    );
                  })}
                </MenubarSubContent>
              </MenubarSub>
            ))}
            {loadingMore && (
              <p role="status" className="py-2 text-center text-xs text-muted-foreground">
                Memuat lebih banyak...
              </p>
            )}
            {loadMoreError && (
              <button
                type="button"
                onClick={() => void loadPage(page + 1, debouncedSearch, true)}
                className="w-full py-2 text-xs text-destructive underline"
              >
                {loadMoreError} Coba lagi.
              </button>
            )}
          </div>
        )}
      </MenubarSubContent>
    </MenubarSub>
  );
};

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
  onSelectPaketUsahaItem,
  onNavigateAdminMasterModal,
  isAdminMasterModalActive = false,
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
  }, [isAdminMasterModalActive]);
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
    !isAdminMasterModalActive || seriesSelectedOnAdminPage;
  const showAdminPageIndicator =
    isAdminMasterModalActive && !seriesSelectedOnAdminPage;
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
                    if (isAdminMasterModalActive) {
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
            {(isRbacEnforced(user)
              ? isSuperAdminUser(user) || hasPermission(user, 'menu.cfo.perusahaan')
              : user?.role === 'admin') && (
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
                  showAdminPageIndicator
                    ? 'after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:bg-primary'
                    : ''
                )}
              >
                Kelola Perusahaan
              </button>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {user ? (
              <span
                aria-label={`Signed in as ${user.name}, ${user.email}`}
                className="hidden max-w-48 sm:block"
              >
                <span className="block truncate text-xs font-medium text-foreground">
                  Hi, <span>{user.name}</span>
                </span>
                <span className="block truncate text-[10px] text-muted-foreground">
                  {user.email}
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
                              moduleConfig.code === 'CMO' &&
                              menuItem.code === 'PAKET_USAHA' ? (
                                <PaketUsahaHeaderSubMenu
                                  key={menuItem.code}
                                  company={company}
                                  module={module}
                                  menuItem={menuItem}
                                  theme={theme}
                                  selectedSubMenuCode={selectedSubMenuCode}
                                  onSelectCompany={onSelectCompany}
                                  onSelectModule={onSelectModule}
                                  onSelectSubMenu={onSelectSubMenu}
                                  onSelectChildSubMenu={onSelectChildSubMenu}
                                  onSelectItem={onSelectItem}
                                  onSelectPaketUsahaItem={onSelectPaketUsahaItem}
                                />
                              ) : menuItem.children?.length ? (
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
