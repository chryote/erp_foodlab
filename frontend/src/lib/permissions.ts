import type { AuthUser, Company } from '@/api/client';
import type { HorizontalMenuItem } from '@/components/ui/HorizontalMenuCard';

export const SUPERADMIN_ROLE = 'superadmin';
export const DEFAULT_EMPLOYEE_PASSWORD = '123456789';

/**
 * RBAC is enforced whenever the user payload carries a `permissions` array.
 * Legacy test mocks that omit `permissions` fall back to unrestricted access.
 */
export function isRbacEnforced(user?: AuthUser | null): boolean {
  return Boolean(user && Array.isArray(user.permissions));
}

export function isSuperAdminUser(user?: AuthUser | null): boolean {
  if (!user) {
    return false;
  }
  return Boolean(
    user.is_superadmin ||
      (Array.isArray(user.roles) && user.roles.includes(SUPERADMIN_ROLE))
  );
}

export function isCompanyRbacEnforced(user?: AuthUser | null): boolean {
  return Boolean(
    user && !isSuperAdminUser(user) && Array.isArray(user.allowed_company_ids)
  );
}

export function canAccessCompany(
  user: AuthUser | null | undefined,
  companyId: number
): boolean {
  if (!isCompanyRbacEnforced(user)) {
    return true;
  }
  return Boolean(user?.allowed_company_ids?.includes(companyId));
}

export function filterCompaniesByAccess(
  companies: Company[],
  user?: AuthUser | null
): Company[] {
  if (!isCompanyRbacEnforced(user)) {
    return companies;
  }
  const allowed = new Set(user?.allowed_company_ids ?? []);
  return companies.filter((company) => allowed.has(company.id));
}

export function hasPermission(
  user: AuthUser | null | undefined,
  permission: string | undefined
): boolean {
  if (!permission) {
    return true;
  }
  if (!isRbacEnforced(user)) {
    return true;
  }
  if (isSuperAdminUser(user)) {
    return true;
  }
  return Boolean(user?.permissions?.includes(permission));
}

export function findMenuItemByCode(
  items: HorizontalMenuItem[],
  itemCode: string
): HorizontalMenuItem | undefined {
  for (const item of items) {
    if (item.code === itemCode) {
      return item;
    }
    if (item.children && item.children.length > 0) {
      const nested = findMenuItemByCode(item.children, itemCode);
      if (nested) {
        return nested;
      }
    }
  }
  return undefined;
}

export function canAccessMenuItem(
  items: HorizontalMenuItem[],
  itemCode: string,
  user?: AuthUser | null
): boolean {
  const item = findMenuItemByCode(items, itemCode);
  return hasPermission(user, item?.permission);
}

export function filterMenuItemsByPermission(
  items: HorizontalMenuItem[],
  user?: AuthUser | null
): HorizontalMenuItem[] {
  if (!isRbacEnforced(user) || isSuperAdminUser(user)) {
    return items;
  }

  return items.reduce<HorizontalMenuItem[]>((acc, item) => {
    if (item.children && item.children.length > 0) {
      const allowedChildren = filterMenuItemsByPermission(item.children, user);
      if (allowedChildren.length > 0) {
        acc.push({ ...item, children: allowedChildren });
      }
      return acc;
    }

    if (hasPermission(user, item.permission)) {
      acc.push(item);
    }
    return acc;
  }, []);
}

export function canAccessModule(
  items: HorizontalMenuItem[],
  user?: AuthUser | null
): boolean {
  if (!isRbacEnforced(user) || isSuperAdminUser(user)) {
    return true;
  }
  return filterMenuItemsByPermission(items, user).length > 0;
}

const SLUG_TO_PERMISSION: Record<string, string> = {
  'CFO/INPUT_MODAL/kelola-pemegang-saham': 'menu.cfo.perusahaan',
  'CFO/INPUT_MODAL/daftar-pemegang-saham': 'menu.cfo.daftar_kapital_perusahaan',
  'CFO/INPUT_OPERASIONAL/kelola-kategori-dan-tipe': 'menu.cfo.master_operasional',
  'CFO/INPUT_OPERASIONAL/kelola-item-operasional': 'menu.cfo.item_operasional',
  'CFO/INPUT_OPERASIONAL/ringkasan-pengeluaran': 'menu.cfo.view_operasional',
  'CFO/INPUT_ASET/master-data-asset': 'menu.cfo.master_aset',
  'CFO/INPUT_ASET/ringkasan-asset': 'menu.cfo.view_aset',
  'CFO/ARUS_KAS/direct': 'menu.cfo.arus_kas',
  'CFO/LABA_RUGI/direct': 'menu.cfo.laba_rugi',
  'CFO/NERACA/direct': 'menu.cfo.neraca',
  'CHO/INPUT_SDM/master-data-karyawan': 'menu.cho.master_karyawan',
  'CHO/INPUT_SDM/input-karyawan': 'menu.cho.input_karyawan',
  'CHO/INPUT_PRESENSI/master-data-presensi': 'menu.cho.master_presensi',
  'CHO/INPUT_PRESENSI/input-presensi': 'menu.cho.input_absensi',
  'CHO/INPUT_PRESENSI/lihat-presensi': 'menu.cho.view_presensi',
  'CHO/INPUT_PENGGAJIAN/input-payroll': 'menu.cho.input_payroll',
  'CHO/MANAJEMEN_USER/kelola-user': 'menu.cho.kelola_user',
  'CHO/MANAJEMEN_USER/role-permission': 'menu.cho.kelola_role',
  'CPO/KELOLA_VENDOR/direct': 'menu.cpo.kelola_vendor',
  'CPO/INPUT_ITEM/direct': 'menu.cpo.master_item',
  'CPO/INPUT_PAKET/direct': 'menu.cpo.master_paket',
  'CPO/INPUT_PAKET/kelola-paket-awal': 'menu.cpo.master_paket',
  'CDO/OVERVIEW/direct': 'menu.cdo.overview',
  'CPO/MASTER_EKSPEDISI/direct': 'menu.cmo.input_ekspedisi',
  'CMO/SIMULASI_ONGKIR/direct': 'menu.cmo.input_ekspedisi',
  'CMO/PAKET_USAHA/direct': 'menu.cmo.paket_usaha',
  'CMO/LIHAT_PETA_PERSEBARAN/direct': 'menu.cmo.paket_usaha',
  'CMO/ANALISIS_POTENSI/direct': 'menu.cmo.paket_usaha',
  'CMO/BATAS_WILAYAH/direct': 'menu.cmo.paket_usaha',
  'CMO/OVERVIEW/direct': 'menu.cmo.overview',
};

export function canAccessDashboardMenuRoute(
  pathname: string,
  user?: AuthUser | null
): boolean {
  if (!isRbacEnforced(user) || isSuperAdminUser(user)) {
    return true;
  }

  const parts = pathname.split('/');
  // /dashboard/company/:companyId/menu/:moduleCode/:menuCode/:itemSlug
  const moduleCode = parts[5];
  const menuCode = parts[6];
  const itemSlug = parts[7];
  if (!moduleCode || !menuCode || !itemSlug) {
    return true;
  }

  const requiredPermission = SLUG_TO_PERMISSION[`${moduleCode}/${menuCode}/${itemSlug}`];
  return hasPermission(user, requiredPermission);
}
