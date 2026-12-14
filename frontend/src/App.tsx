import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { type QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { logout as logoutRequest } from '@/api/client';
import {
  clearAuthToken,
  getAuthUser,
  getDevelopmentMode,
  getAuthToken,
  setDevelopmentMode as persistDevelopmentMode,
  setAuthToken,
} from '@/lib/authStorage';
import { createAppQueryClient } from '@/lib/cfoResources';
import { Route, Routes, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { PageSkeleton } from '@/components/PageSkeleton';

const AttendanceScannerPage = lazy(() => import('@/pages/AttendanceScannerPage'));
const DashboardFlowSimulator = lazy(() => import('@/pages/DashboardFlowSimulator'));
const Dashboard = lazy(() => import('@/pages/Dashboard'));
const PageNotFound = lazy(() => import('@/pages/PageNotFound'));
const LoginPage = lazy(() =>
  import('@/pages/LoginPage').then((module) => ({ default: module.LoginPage }))
);
const PublicContractSignPage = lazy(() =>
  import('@/pages/PublicContractSignPage').then((module) => ({
    default: module.PublicContractSignPage,
  }))
);

const dashboardModuleCodes = ['cdo', 'cfo', 'cho', 'cmo', 'cpo'] as const;

const withPageSuspense = (page: React.ReactNode, routeKey?: string) => (
  <Suspense key={routeKey} fallback={<PageSkeleton />}>
    {page}
  </Suspense>
);

export interface AppProps {
  queryClient?: QueryClient;
}

export const App: React.FC<AppProps> = ({ queryClient: providedClient }) => {
  const [defaultClient] = useState(() => createAppQueryClient());
  const client = providedClient ?? defaultClient;
  const { pathname, state } = useLocation();
  const navigate = useNavigate();
  const [token, setToken] = useState<string | null>(() => getAuthToken());
  const [developmentMode, setDevelopmentMode] = useState(getDevelopmentMode);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setToken(null);
      setDevelopmentMode(false);
    };
    window.addEventListener('erp:unauthorized', handleUnauthorized);

    return () => window.removeEventListener('erp:unauthorized', handleUnauthorized);
  }, []);

  const handleAuthenticated = useCallback(
    (nextToken: string, useDevelopmentMode: boolean) => {
      setAuthToken(nextToken);
      persistDevelopmentMode(useDevelopmentMode);
      client.clear();
      const storedUser = getAuthUser();
      if (storedUser) {
        client.setQueryData(['auth', 'current-user'], storedUser);
      }
      setToken(nextToken);
      setDevelopmentMode(useDevelopmentMode);
      const fromPath = (state as { from?: string } | null)?.from;
      const targetPath =
        fromPath === '/attendance'
          ? '/attendance'
          : useDevelopmentMode
            ? '/dashboard-flow-simulator'
            : '/';
      navigate(targetPath, { replace: true });
    },
    [client, navigate, state]
  );

  const handleLogout = useCallback(async () => {
    try {
      await logoutRequest();
    } catch {
      // The local session is cleared even if the API token was already revoked.
    }

    clearAuthToken();
    client.clear();
    setToken(null);
    setDevelopmentMode(false);
    navigate('/', { replace: true });
  }, [client, navigate]);

  if (!token) {
    return (
      <QueryClientProvider client={client}>
        <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route
            path="/login"
            element={withPageSuspense(
              <LoginPage onAuthenticated={handleAuthenticated} />
            )}
          />
          <Route
            path="/dashboard"
            element={<Navigate to="/login" state={{ from: '/dashboard' }} replace />}
          />
          {dashboardModuleCodes.map((moduleCode) => (
            <Route
              key={moduleCode}
              path={`/${moduleCode}/:companyId/:pageSlug`}
              element={<Navigate to="/login" state={{ from: pathname }} replace />}
            />
          ))}
          <Route
            path="/dashboard/admin/*"
            element={
              <Navigate
                to="/login"
                state={{ from: pathname }}
                replace
              />
            }
          />
          <Route
            path="/dashboard-flow-simulator"
            element={
              <Navigate to="/login" state={{ from: '/dashboard-flow-simulator' }} replace />
            }
          />
          <Route
            path="/attendance"
            element={
              <Navigate to="/login" state={{ from: '/attendance' }} replace />
            }
          />
          <Route
            path="/contracts/:contractId/sign"
            element={withPageSuspense(<PublicContractSignPage />, pathname)}
          />
          <Route path="/404" element={withPageSuspense(<PageNotFound />)} />
          <Route path="*" element={<Navigate to="/404" replace />} />
        </Routes>
      </QueryClientProvider>
    );
  }

  return (
    <>
      <QueryClientProvider client={client}>
        <Routes>
          <Route
            path="/"
            element={
              developmentMode ? (
                <Navigate to="/dashboard-flow-simulator" replace />
              ) : (
                withPageSuspense(<Dashboard onLogout={handleLogout} />, pathname)
              )
            }
          />
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route
            path="/dashboard"
            element={
              developmentMode ? (
                <Navigate to="/dashboard-flow-simulator" replace />
              ) : (
                withPageSuspense(<Dashboard onLogout={handleLogout} />, pathname)
              )
            }
          />
          {dashboardModuleCodes.map((moduleCode) => (
            <Route
              key={moduleCode}
              path={`/${moduleCode}/:companyId/:pageSlug`}
              element={
                developmentMode ? (
                  <Navigate to="/dashboard-flow-simulator" replace />
                ) : (
                  withPageSuspense(<Dashboard onLogout={handleLogout} />, pathname)
                )
              }
            />
          ))}
          <Route
            path="/dashboard/admin/*"
            element={
              developmentMode ? (
                <Navigate to="/dashboard-flow-simulator" replace />
              ) : (
                withPageSuspense(<Dashboard onLogout={handleLogout} />, pathname)
              )
            }
          />
          <Route
            path="/dashboard-flow-simulator"
            element={withPageSuspense(
              <DashboardFlowSimulator onLogout={handleLogout} />,
              pathname
            )}
          />
          <Route
            path="/attendance"
            element={
              developmentMode ? (
                withPageSuspense(<AttendanceScannerPage />)
              ) : (
                withPageSuspense(
                  <Dashboard onLogout={handleLogout} />,
                  pathname
                )
              )
            }
          />
          <Route
            path="/contracts/:contractId/sign"
            element={withPageSuspense(<PublicContractSignPage />, pathname)}
          />
          <Route path="/404" element={withPageSuspense(<PageNotFound />)} />
          <Route path="*" element={<Navigate to="/404" />} />
        </Routes>
      </QueryClientProvider>
    </>
  );
};

export default App;
