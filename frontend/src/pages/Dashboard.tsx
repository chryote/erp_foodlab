import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  fetchCurrentUser,
  syncActiveCompany,
  type AuthUser,
  type Company,
  type ErpModuleOverview,
} from '@/api/client';
import {
  DashboardHeader,
  type HorizontalMenuItem,
} from '@/components/ui';
import { setActiveCompanyId } from '@/lib/activeCompanyStorage';
import {
  useCompaniesQuery,
  useErpModulesQuery,
} from '@/lib/cfoResources';
import {
  getDashboardMenuCompanyId,
  getDashboardMenuPage,
  getDashboardMenuRoute,
} from '@/pages/menuPages';
import {
  canAccessCompany,
  canAccessDashboardMenuRoute,
  filterCompaniesByAccess,
  hasAttendancePagePermission,
  hasSuperAdminPermission,
} from '@/lib/permissions';
import { useTheme } from '@/lib/theme';
import { PageSkeleton } from '@/components/PageSkeleton';

const CfoMasterModalPage = lazy(
  () => import('@/modules/CFO/pages/perusahaan')
);
const UserRoleManagementPage = lazy(
  () => import('@/modules/CHO/pages/user_role_management')
);
const AttendanceDashboardPage = lazy(
  () => import('@/pages/AttendanceDashboardPage')
);

export interface DashboardProps {
  onLogout?: () => void | Promise<void>;
}

// WIP: Replace this static role map when the auth API provides user roles.
const STATIC_USER_ROLES: Record<string, NonNullable<AuthUser['role']>> = {
  'admin@foodlab.test': 'admin',
};

export const Dashboard: React.FC<DashboardProps> = ({ onLogout }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const theme = useTheme();
  const routeCompanyId = getDashboardMenuCompanyId(location.pathname);
  const isAttendanceRoute = location.pathname === '/attendance';
  const isMenuRoute = /^\/(cdo|cfo|cho|cpo|cmo)\//.test(location.pathname);
  const isCmoPaketUsahaRoute = /^\/cmo\/\d+\/paket_usaha$/.test(
    location.pathname
  );
  const isAdminMasterModalRoute =
    location.pathname === '/dashboard/admin/master-modal';
  const isAdminUserRolesRoute =
    location.pathname === '/dashboard/admin/user-roles';
  const [selectedCompanyId, setSelectedCompanyId] = useState<number | null>(
    routeCompanyId
  );
  const [selectedSeries, setSelectedSeries] = useState<number | null>(null);
  const [activeCompanySyncError, setActiveCompanySyncError] = useState<
    string | null
  >(null);
  const [selectedModule, setSelectedModule] =
    useState<ErpModuleOverview | null>(null);
  const [selectedSubMenu, setSelectedSubMenu] =
    useState<HorizontalMenuItem | null>(null);
  const [selectedChildSubMenu, setSelectedChildSubMenu] =
    useState<HorizontalMenuItem | null>(null);
  const MenuPage = getDashboardMenuPage(location.pathname);
  const currentUserQuery = useQuery<AuthUser>({
    queryKey: ['auth', 'current-user'],
    queryFn: async () => {
      const response = await fetchCurrentUser();
      return response.data;
    },
  });
  const isAdminMasterModalAuthorized = hasSuperAdminPermission(
    currentUserQuery.data,
    'menu.cfo.perusahaan'
  );
  const canAccessAdminUserRoles = hasSuperAdminPermission(
    currentUserQuery.data,
    'menu.cho.kelola_role'
  );
  const { modulesMap, error: modulesError } = useErpModulesQuery(
    location.pathname !== '/404' &&
      !isAttendanceRoute &&
      !isAdminUserRolesRoute &&
      (!isAdminMasterModalRoute || isAdminMasterModalAuthorized)
  );
  const routeIsAuthorized =
    !isMenuRoute ||
    (Boolean(currentUserQuery.data) &&
      Boolean(MenuPage) &&
      canAccessDashboardMenuRoute(location.pathname, currentUserQuery.data) &&
      (routeCompanyId === null ||
        canAccessCompany(currentUserQuery.data, routeCompanyId)));
  const shouldLoadCompanies =
    location.pathname !== '/404' &&
    Boolean(currentUserQuery.data) &&
    (isAttendanceRoute
      ? hasAttendancePagePermission(currentUserQuery.data)
      : isMenuRoute
        ? routeIsAuthorized
        : isAdminMasterModalRoute
          ? isAdminMasterModalAuthorized
          : isAdminUserRolesRoute
            ? canAccessAdminUserRoles
            : true);
  const {
    companies,
    loading: companiesLoading,
    error: companiesError,
  } = useCompaniesQuery(shouldLoadCompanies);
  const allowedCompanies = filterCompaniesByAccess(
    companies,
    currentUserQuery.data
  );

  const activeCompanyId = routeCompanyId ?? selectedCompanyId;
  const selectedCompany =
    allowedCompanies.find((company) => company.id === activeCompanyId) ??
    (activeCompanyId === null ? allowedCompanies[0] : null) ??
    null;

  const syncCompany = useCallback(async (companyId: number | null) => {
    try {
      await syncActiveCompany(companyId);
      setActiveCompanySyncError(null);
    } catch (error) {
      setActiveCompanySyncError(
        error instanceof Error
          ? error.message
          : 'Gagal menyinkronkan perusahaan aktif.'
      );
    }
  }, []);

  useEffect(() => {
    setActiveCompanyId(selectedCompany?.id ?? null);
    if (
      routeCompanyId !== null &&
      selectedCompany?.id === routeCompanyId
    ) {
      setSelectedSeries(selectedCompany?.series ?? 1);
      void syncCompany(routeCompanyId);
    }
  }, [routeCompanyId, selectedCompany?.id, selectedCompany?.series, syncCompany]);

  const handleSelectSeries = (series: number) => {
    setSelectedSeries(series);
  };

  const handleSelectCompany = (company: Company) => {
    if (selectedCompanyId !== company.id) {
      setSelectedModule(null);
      setSelectedSubMenu(null);
      setSelectedChildSubMenu(null);
    }
    setSelectedCompanyId(company.id);
    setSelectedSeries(company.series ?? 1);
    setActiveCompanyId(company.id);
  };

  const handleSelectModule = (module: ErpModuleOverview) => {
    if (selectedModule?.code !== module.code) {
      setSelectedSubMenu(null);
      setSelectedChildSubMenu(null);
    }
    setSelectedModule(module);
  };

  const handleSelectSubMenu = (item: HorizontalMenuItem) => {
    if (selectedSubMenu?.code !== item.code) {
      setSelectedChildSubMenu(null);
    }
    setSelectedSubMenu(item);
  };

  const handleSelectChildSubMenu = (item: HorizontalMenuItem) => {
    setSelectedChildSubMenu(item);
  };

  const userError = currentUserQuery.error
    ? currentUserQuery.error instanceof Error
      ? currentUserQuery.error.message
      : 'Gagal memuat data pengguna.'
    : null;
  const errors = [
    userError,
    activeCompanySyncError,
    modulesError,
    companiesError,
  ].filter((message): message is string => Boolean(message));

  const userRole = currentUserQuery.data
    ? currentUserQuery.data.role ??
      STATIC_USER_ROLES[(currentUserQuery.data.email ?? '').trim().toLowerCase()] ??
      'user'
    : undefined;
  const dashboardUser = currentUserQuery.data
    ? { ...currentUserQuery.data, role: userRole }
    : undefined;
  const routeCompanyDoesNotExist =
    routeCompanyId !== null &&
    !companiesLoading &&
    !allowedCompanies.some((company) => company.id === routeCompanyId);

  if (
    (isAdminMasterModalRoute || isAdminUserRolesRoute || isMenuRoute) &&
    currentUserQuery.isLoading &&
    !currentUserQuery.data
  ) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p role="status" className="text-sm text-muted-foreground">
          Memuat pengguna...
        </p>
      </div>
    );
  }

  if (isAdminMasterModalRoute && !isAdminMasterModalAuthorized) {
    return <Navigate to="/404" replace />;
  }

  if (isAdminUserRolesRoute && !canAccessAdminUserRoles) {
    return <Navigate to="/404" replace />;
  }

  if (isMenuRoute && (!MenuPage || routeCompanyDoesNotExist || !routeIsAuthorized)) {
    return <Navigate to="/404" replace />;
  }

  return (
    <div
      className={
        isCmoPaketUsahaRoute
          ? 'flex min-h-screen flex-col bg-background lg:h-dvh lg:min-h-0 lg:overflow-hidden'
          : 'min-h-screen bg-background'
      }
    >
      <DashboardHeader
        companies={allowedCompanies}
        selectedSeries={selectedSeries ?? selectedCompany?.series ?? 1}
        selectedCompanyId={selectedCompany?.id ?? null}
        user={dashboardUser}
        userLoading={currentUserQuery.isLoading}
        modulesMap={modulesMap}
        selectedModuleCode={selectedModule?.code ?? null}
        selectedSubMenuCode={selectedSubMenu?.code ?? null}
        selectedChildSubMenuCode={selectedChildSubMenu?.code ?? null}
        onSelectSeries={handleSelectSeries}
        onNavigateAdminMasterModal={() =>
          navigate('/dashboard/admin/master-modal')
        }
        onNavigateAdminUserRoles={() =>
          navigate('/dashboard/admin/user-roles')
        }
        onNavigatePresensi={() => navigate('/attendance')}
        isAdminMasterModalActive={isAdminMasterModalRoute}
        isAdminUserRolesActive={isAdminUserRolesRoute}
        isPresensiActive={isAttendanceRoute}
        onSelectCompany={handleSelectCompany}
        onSelectModule={handleSelectModule}
        onSelectSubMenu={handleSelectSubMenu}
        onSelectChildSubMenu={handleSelectChildSubMenu}
        onSelectItem={(company, moduleCode, menuItem, childItem) => {
          navigate(
            getDashboardMenuRoute(
              company.id,
              moduleCode,
              menuItem,
              childItem
            )
          );
        }}
        onLogout={onLogout}
      />

      <main
        className={
          isCmoPaketUsahaRoute
            ? 'min-w-0 flex-1 lg:min-h-0 lg:overflow-hidden px-4 py-7 sm:px-6 lg:px-8'
            : 'mx-auto max-w-340 px-4 py-7 sm:px-6 lg:px-8'
        }
      >
        {errors.map((message) => (
          <div
            key={message}
            role="alert"
            className="mb-3 rounded-xl bg-primary/5 text-sm text-primary"
          >
            {message}
          </div>
        ))}
        {isAttendanceRoute ? (
          <Suspense fallback={<PageSkeleton />}>
            <AttendanceDashboardPage />
          </Suspense>
        ) : isAdminMasterModalRoute || isAdminUserRolesRoute || MenuPage ? (
          <Suspense fallback={<PageSkeleton />}>
            {isAdminMasterModalRoute ? (
              <CfoMasterModalPage />
            ) : isAdminUserRolesRoute && currentUserQuery.data ? (
              <UserRoleManagementPage currentUser={currentUserQuery.data} />
            ) : MenuPage ? (
              <MenuPage />
            ) : null}
          </Suspense>
        ) : (
          <div className="flex flex-col items-center justify-center gap-4 rounded-xl bg-card/50 p-6 text-center">
            <img src={theme === 'dark' ? '/white-logo.png' : '/black-logo.png'}
              alt="Dashboard Illustration"
              className="mx-auto max-h-96 opacity-30"
            />
            <p className="text-sm text-muted-foreground" />
          </div>
        )}
      </main>

    </div>
  );
};

export default Dashboard;
