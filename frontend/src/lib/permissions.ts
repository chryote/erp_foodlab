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

export function hasAttendancePagePermission(
  user?: AuthUser | null
): boolean {
  return Boolean(
    isSuperAdminUser(user) ||
      user?.permissions?.includes('menu.cho.scanner_absensi')
  );
}

export function hasSuperAdminPermission(
  user: AuthUser | null | undefined,
  permission: string
): boolean {
  return Boolean(
    user?.roles?.includes(SUPERADMIN_ROLE) &&
      user.permissions?.includes(permission)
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
  if (permission === 'menu.cho.scanner_absensi') {
    return hasAttendancePagePermission(user);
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
  if (isSuperAdminUser(user)) {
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

const ROUTE_TO_PERMISSION: Record<string, string> = {
  'cdo/overview': 'menu.cdo.overview',
  'cfo/perusahaan': 'menu.cfo.perusahaan',
  'cfo/outlet': 'menu.cfo.outlet',
  'cfo/daftar_kapital_perusahaan': 'menu.cfo.daftar_kapital_perusahaan',
  'cfo/master_rekening_perusahaan': 'menu.cfo.master_rekening_perusahaan',
  'cfo/master_operasional': 'menu.cfo.master_operasional',
  'cfo/item_operasional': 'menu.cfo.item_operasional',
  'cfo/view_operasional': 'menu.cfo.view_operasional',
  'cfo/master_aset': 'menu.cfo.master_aset',
  'cfo/view_aset': 'menu.cfo.view_aset',
  'cfo/arus_kas': 'menu.cfo.arus_kas',
  'cfo/laba_rugi': 'menu.cfo.laba_rugi',
  'cfo/neraca': 'menu.cfo.neraca',
  'cho/master_karyawan': 'menu.cho.master_karyawan',
  'cho/input_karyawan': 'menu.cho.input_karyawan',
  'cho/master_presensi': 'menu.cho.master_presensi',
  'cho/presensi': 'menu.cho.scanner_absensi',
  'cho/input_absensi': 'menu.cho.input_absensi',
  'cho/view_presensi': 'menu.cho.view_presensi',
  'cho/input_payroll': 'menu.cho.input_payroll',
  'cho/kelola_user': 'menu.cho.kelola_user',
  'cho/kelola_role': 'menu.cho.kelola_role',
  'cho/manajemen_wilayah': 'menu.cho.manajemen_wilayah',
  'cpo/kelola_vendor': 'menu.cpo.kelola_vendor',
  'cpo/input_item': 'menu.cpo.master_item',
  'cpo/input_paket': 'menu.cpo.master_paket',
  'cpo/master_ekspedisi': 'menu.cmo.input_ekspedisi',
  'cmo/overview': 'menu.cmo.overview',
  'cmo/master_brand': 'menu.cmo.master_brand',
  'cmo/paket_usaha': 'menu.cmo.paket_usaha',
  'cmo/daftar_mitra': 'menu.cmo.paket_usaha',
  'cmo/lihat_peta_persebaran': 'menu.cmo.paket_usaha',
  'cmo/analisis_potensi': 'menu.cmo.paket_usaha',
  'cmo/batas_wilayah': 'menu.cmo.paket_usaha',
  'cmo/simulasi_ongkir': 'menu.cmo.input_ekspedisi',
};

export function canAccessDashboardMenuRoute(
  pathname: string,
  user?: AuthUser | null
): boolean {
  const route = /^\/(cdo|cfo|cho|cmo|cpo)\/\d+\/([a-z0-9_]+)$/.exec(pathname);
  if (!route) return false;

  const routeKey = `${route[1]}/${route[2]}`;
  if (routeKey === 'cho/presensi') {
    return hasAttendancePagePermission(user);
  }
  if (!isRbacEnforced(user) || isSuperAdminUser(user)) {
    return true;
  }

  const permission = ROUTE_TO_PERMISSION[routeKey];
  return Boolean(permission && hasPermission(user, permission));
}
