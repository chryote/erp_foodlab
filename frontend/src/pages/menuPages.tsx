import type React from 'react';
import { lazy } from 'react';
import type { ErpModuleCode } from '@/api/client';
import type { HorizontalMenuItem } from '@/components/ui/HorizontalMenuCard';

const pageLoaders = import.meta.glob<React.ComponentType>(
  '../modules/*/pages/*/index.tsx',
  { import: 'default' }
);

const pages = Object.fromEntries(
  Object.entries(pageLoaders).map(([path, loadPage]) => {
    const [, , moduleCode, , pageSlug] = path.split('/');
    return [
      `${moduleCode.toLowerCase()}/${pageSlug}`,
      lazy(() => loadPage().then((page) => ({ default: page }))),
    ];
  })
) as Record<string, React.LazyExoticComponent<React.ComponentType>>;

const getRouteSegment = (code: string) =>
  code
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
  return `/${moduleCode.toLowerCase()}/${companyId}/${getRouteSegment(routeItem.code)}`;
};

const parseMenuRoute = (pathname: string) => {
  const match = /^\/(cdo|cfo|cho|cmo|cpo)\/(\d+)\/([a-z0-9_]+)$/.exec(
    pathname
  );
  if (!match) return null;

  const companyId = Number(match[2]);
  if (!Number.isSafeInteger(companyId) || companyId <= 0) return null;

  return { moduleCode: match[1], companyId, pageSlug: match[3] };
};

export const getDashboardMenuCompanyId = (pathname: string) =>
  parseMenuRoute(pathname)?.companyId ?? null;

export const getDashboardMenuPage = (pathname: string) => {
  const route = parseMenuRoute(pathname);
  if (!route) return null;
  return pages[`${route.moduleCode}/${route.pageSlug}`] ?? null;
};
