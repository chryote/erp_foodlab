import { describe, expect, it } from 'vitest';
import { COMPANY_MENU_MODULES } from '../components/ui/DashboardHeader';
import {
  getDashboardMenuCompanyId,
  getDashboardMenuPage,
  getDashboardMenuRoute,
} from '../pages/menuPages';

describe('Dashboard menu pages', () => {
  it('resolves a page for every selectable menu leaf', () => {
    COMPANY_MENU_MODULES.forEach((module) => {
      module.items.forEach((menuItem) => {
        const selectableItems = menuItem.children?.length
          ? menuItem.children
          : [undefined];

        selectableItems.forEach((childItem) => {
          const route = getDashboardMenuRoute(
            1,
            module.code,
            menuItem,
            childItem
          );
          expect(getDashboardMenuPage(route), route).not.toBeNull();
          expect(getDashboardMenuCompanyId(route)).toBe(1);
        });
      });
    });
  });

  it('removes Daftar Karyawan navigation and route', () => {
    const inputSdmMenu = COMPANY_MENU_MODULES.find(
      (module) => module.code === 'CHO'
    )?.items.find((menuItem) => menuItem.code === 'INPUT_SDM');

    expect(inputSdmMenu?.children?.map((item) => item.code)).toEqual([
      'MASTER_KARYAWAN',
      'INPUT_KARYAWAN',
    ]);
    expect(
      getDashboardMenuPage(
        '/dashboard/company/1/menu/CHO/INPUT_SDM/daftar-karyawan'
      )
    ).toBeNull();
  });

  it('resolves CDO overview route', () => {
    const cdoMenu = COMPANY_MENU_MODULES.find(
      (module) => module.code === 'CDO'
    )?.items[0];
    if (!cdoMenu) {
      throw new Error('CDO overview menu must be configured');
    }

    expect(
      getDashboardMenuPage(getDashboardMenuRoute(1, 'CDO', cdoMenu))
    ).not.toBeNull();
  });

  it('places Kelola Vendor at CPO top level and groups package pages under Kelola paket awal', () => {
    const cpoMenu = COMPANY_MENU_MODULES.find(
      (module) => module.code === 'CPO'
    );
    const kelolaVendorItem = cpoMenu?.items.find(
      (menuItem) => menuItem.code === 'KELOLA_VENDOR'
    );
    const paketMenu = cpoMenu?.items.find(
      (menuItem) => menuItem.code === 'INPUT_PAKET'
    );
    const paketChildren = paketMenu?.children ?? [];
    const paketAwalItem = paketChildren.find(
      (childItem) => childItem.code === 'MASTER_PAKET_PAKET_AWAL'
    );

    expect(kelolaVendorItem).toEqual({
      code: 'KELOLA_VENDOR',
      title: 'Kelola Vendor',
    });
    expect(
      paketChildren.map((childItem) => childItem.code)
    ).toEqual(['MASTER_PAKET_PAKET_AWAL', 'VIEW_PAKET_AWAL']);
    expect(paketAwalItem?.title).toBe('Kelola paket awal');
    expect(
      paketMenu && paketAwalItem
        ? getDashboardMenuPage(
            getDashboardMenuRoute(1, 'CPO', paketMenu, paketAwalItem)
          )
        : null
    ).not.toBeNull();
    expect(
      kelolaVendorItem
        ? getDashboardMenuPage(
            getDashboardMenuRoute(1, 'CPO', kelolaVendorItem)
          )
        : null
    ).not.toBeNull();
  });

  it('places Input Ekspedisi under Master Ekspedisi in CMO and resolves its page', () => {
    const cmoMenu = COMPANY_MENU_MODULES.find(
      (module) => module.code === 'CMO'
    );
    const masterEkspedisiMenu = cmoMenu?.items.find(
      (menuItem) => menuItem.code === 'MASTER_EKSPEDISI'
    );
    const inputEkspedisiItem = masterEkspedisiMenu?.children?.find(
      (childItem) => childItem.code === 'INPUT_EKSPEDISI'
    );

    expect(masterEkspedisiMenu?.title).toBe('Master Ekspedisi');
    expect(inputEkspedisiItem).toEqual({
      code: 'INPUT_EKSPEDISI',
      title: 'Input Ekspedisi',
    });

    const route =
      masterEkspedisiMenu && inputEkspedisiItem
        ? getDashboardMenuRoute(
            1,
            'CMO',
            masterEkspedisiMenu,
            inputEkspedisiItem
          )
        : '';
    expect(route).toBe(
      '/dashboard/company/1/menu/CMO/MASTER_EKSPEDISI/input-ekspedisi'
    );
    expect(getDashboardMenuPage(route)).not.toBeNull();
  });

  it('places Paket Usaha in CMO and resolves its page', () => {
    const cmoMenu = COMPANY_MENU_MODULES.find(
      (module) => module.code === 'CMO'
    );
    const paketUsahaMenu = cmoMenu?.items.find(
      (menuItem) => menuItem.code === 'PAKET_USAHA'
    );

    expect(paketUsahaMenu).toEqual({
      code: 'PAKET_USAHA',
      title: 'Paket Usaha',
    });

    const route = paketUsahaMenu
      ? getDashboardMenuRoute(1, 'CMO', paketUsahaMenu)
      : '';
    expect(route).toBe('/dashboard/company/1/menu/CMO/PAKET_USAHA/direct');
    expect(getDashboardMenuPage(route)).not.toBeNull();
  });
});
