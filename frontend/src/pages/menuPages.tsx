import type React from 'react';
import type { ErpModuleCode } from '@/api/client';
import type { HorizontalMenuItem } from '@/components/ui/HorizontalMenuCard';
import CdoPages from '@/pages/menu/CDO/cdoPages';
import { CMOOverviewPage } from '@/pages/menu/CMO/cmoPages';

const menuPages = import.meta.glob<{ default: React.ComponentType }>(
  './menu/**/*.tsx',
  { eager: true }
);

const moduleMenuPages: Record<string, React.ComponentType> = {
  'CDO/OVERVIEW/direct': CdoPages,
  'CMO/OVERVIEW/direct': CMOOverviewPage,
  'CFO/INPUT_MODAL/kelola-pemegang-saham': menuPages['./menu/CFO/INPUT_MODAL/master-modal.tsx']?.default,
  'CFO/INPUT_MODAL/daftar-pemegang-saham': menuPages['./menu/CFO/INPUT_MODAL/view-modal.tsx']?.default,
  'CFO/INPUT_OPERASIONAL/kelola-kategori-dan-tipe': menuPages['./menu/CFO/INPUT_OPERASIONAL/master-operasional.tsx']?.default,
  'CFO/INPUT_OPERASIONAL/kelola-item-operasional': menuPages['./menu/CFO/INPUT_OPERASIONAL/item-operasional.tsx']?.default,
  'CFO/INPUT_OPERASIONAL/ringkasan-pengeluaran': menuPages['./menu/CFO/INPUT_OPERASIONAL/view-operasional.tsx']?.default,
  'CFO/INPUT_ASET/master-data-asset': menuPages['./menu/CFO/INPUT_ASET/master-aset.tsx']?.default,
  'CFO/INPUT_ASET/ringkasan-asset': menuPages['./menu/CFO/INPUT_ASET/view-aset.tsx']?.default,
  'CHO/INPUT_SDM/master-data-karyawan': menuPages['./menu/CHO/INPUT_SDM/master-karyawan.tsx']?.default,
  'CHO/INPUT_SDM/input-karyawan': menuPages['./menu/CHO/INPUT_SDM/input-karyawan.tsx']?.default,
  'CHO/INPUT_PRESENSI/master-data-presensi': menuPages['./menu/CHO/INPUT_PRESENSI/master-presensi.tsx']?.default,
  'CHO/INPUT_PRESENSI/input-presensi': menuPages['./menu/CHO/INPUT_PRESENSI/input-absensi.tsx']?.default,
  'CHO/INPUT_PENGGAJIAN/input-payroll': menuPages['./menu/CHO/INPUT_PENGGAJIAN/input-payroll.tsx']?.default,
  'CPO/INPUT_ITEM/direct': menuPages['./menu/CPO/INPUT_ITEM/master-item.tsx']?.default,
  'CPO/INPUT_PAKET/direct': menuPages['./menu/CPO/INPUT_PAKET/master-paket-paket-awal.tsx']?.default,
  'CPO/INPUT_PAKET/kelola-paket-awal': menuPages['./menu/CPO/INPUT_PAKET/master-paket-paket-awal.tsx']?.default,
};

const toSlug = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export const getDashboardMenuRoute = (
  companyId: number,
  moduleCode: ErpModuleCode,
  menuItem: HorizontalMenuItem,
  childItem?: HorizontalMenuItem
) => {
  if (
    moduleCode === 'CMO' &&
    menuItem.code === 'INPUT_EKSPEDISI' &&
    !childItem
  ) {
    return `/dashboard/company/${companyId}/menu/CMO/MASTER_EKSPEDISI/input-ekspedisi`;
  }

  return `/dashboard/company/${companyId}/menu/${moduleCode}/${menuItem.code}/${childItem ? toSlug(childItem.title) : 'direct'}`;
};

export const getDashboardMenuCompanyId = (pathname: string) => {
  const match = pathname.match(/^\/dashboard\/company\/(\d+)\/menu\//);
  if (!match) {
    return null;
  }

  const companyId = Number(match[1]);
  return Number.isSafeInteger(companyId) && companyId > 0 ? companyId : null;
};

export const getDashboardMenuPage = (pathname: string) => {
  if (/^\/dashboard\/company\/\d+\/menu\/CDO\/OVERVIEW\/direct$/.test(pathname)) {
    return CdoPages;
  }
  if (/^\/dashboard\/company\/\d+\/menu\/CMO\/OVERVIEW\/direct$/.test(pathname)) {
    return CMOOverviewPage;
  }

  const [, , companySegment, companyId, menuSegment, moduleCode, menuCode, itemSlug] =
    pathname.split('/');
  if (
    companySegment !== 'company' ||
    !companyId ||
    menuSegment !== 'menu' ||
    !getDashboardMenuCompanyId(pathname) ||
    !moduleCode ||
    !menuCode ||
    !itemSlug
  ) {
    return null;
  }

  if (moduleCode === 'CDO' && menuCode === 'OVERVIEW') {
    return CdoPages;
  }
  if (moduleCode === 'CMO' && menuCode === 'OVERVIEW') {
    return CMOOverviewPage;
  }

  return (
    moduleMenuPages[`${moduleCode}/${menuCode}/${itemSlug}`] ??
    menuPages[`./menu/${moduleCode}/${menuCode}/${itemSlug}.tsx`]?.default ??
    null
  );
};
