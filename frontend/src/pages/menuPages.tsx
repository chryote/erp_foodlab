import type React from 'react';
import { lazy } from 'react';
import type { ErpModuleCode } from '@/api/client';
import type { HorizontalMenuItem } from '@/components/ui/HorizontalMenuCard';

const menuPageModules = import.meta.glob<React.ComponentType>(
  '../modules/*/pages/*/index.tsx',
  { import: 'default' }
);

const menuPages = Object.fromEntries(
  Object.entries(menuPageModules).map(([path, loadPage]) => [
    path.toLowerCase(),
    lazy(() => loadPage().then((page) => ({ default: page }))),
  ])
) as Record<string, React.LazyExoticComponent<React.ComponentType>>;

const toRouteSegment = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

export const getDashboardMenuRoute = (
  companyId: number,
  moduleCode: ErpModuleCode,
  menuItem: HorizontalMenuItem,
  childItem?: HorizontalMenuItem
) => {
  const routeItem = childItem ?? menuItem;
  return `/${moduleCode.toLowerCase()}/${companyId}/${toRouteSegment(routeItem.code)}`;
};

const parseDashboardMenuRoute = (pathname: string) => {
  const match = pathname.match(
    /^\/(cdo|cfo|cho|cmo|cpo)\/(\d+)\/([a-z0-9_]+)$/
  );
  if (!match) return null;

  const companyId = Number(match[2]);
  if (!Number.isSafeInteger(companyId) || companyId <= 0) return null;

  return { moduleCode: match[1], companyId, pageSlug: match[3] };
};

export const getDashboardMenuCompanyId = (pathname: string) =>
  parseDashboardMenuRoute(pathname)?.companyId ?? null;

export const getDashboardMenuPage = (pathname: string) => {
  const route = parseDashboardMenuRoute(pathname);
  if (!route) return null;

  return (
    menuPages[
      `../modules/${route.moduleCode}/pages/${route.pageSlug}/index.tsx`
    ] ?? null
  );
};
