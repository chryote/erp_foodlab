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

  it('shows the active CPO dashboard pages, including expedition management', () => {
    const cpoMenu = COMPANY_MENU_MODULES.find(
      (module) => module.code === 'CPO'
    );
    expect(cpoMenu?.items.map(({ code, title, children }) => ({
      code,
      title,
      hasChildren: Boolean(children?.length),
    }))).toEqual([
      { code: 'KELOLA_VENDOR', title: 'Kelola Vendor', hasChildren: false },
      { code: 'INPUT_ITEM', title: 'Kelola Item', hasChildren: false },
      { code: 'INPUT_PAKET', title: 'Kelola Paket Awal', hasChildren: false },
      { code: 'MASTER_EKSPEDISI', title: 'Ekspedisi & tarif', hasChildren: false },
    ]);

    cpoMenu?.items.forEach((menuItem) => {
      expect(
        getDashboardMenuPage(getDashboardMenuRoute(1, 'CPO', menuItem))
      ).not.toBeNull();
    });
    expect(
      getDashboardMenuPage(
        '/dashboard/company/1/menu/CPO/INPUT_PAKET/daftar-paket-awal'
      )
    ).toBeNull();
  });

  it('places expedition management in CPO and shipping simulation in CMO', () => {
    const cmoMenu = COMPANY_MENU_MODULES.find(
      (module) => module.code === 'CMO'
    );
    const cpoMenu = COMPANY_MENU_MODULES.find(
      (module) => module.code === 'CPO'
    );
    const expeditionMenu = cpoMenu?.items.find(
      (menuItem) => menuItem.code === 'MASTER_EKSPEDISI'
    );
    const simulationMenu = cmoMenu?.items.find(
      (menuItem) => menuItem.code === 'SIMULASI_ONGKIR'
    );

    expect(cmoMenu?.items.some((menuItem) => menuItem.code === 'INPUT_EKSPEDISI')).toBe(false);
    expect(expeditionMenu?.title).toBe('Ekspedisi & tarif');
    expect(simulationMenu?.title).toBe('Simulasi ongkir');

    const expeditionRoute = expeditionMenu
      ? getDashboardMenuRoute(1, 'CPO', expeditionMenu)
      : '';
    const simulationRoute = simulationMenu
      ? getDashboardMenuRoute(1, 'CMO', simulationMenu)
      : '';
    expect(expeditionRoute).toBe(
      '/dashboard/company/1/menu/CPO/MASTER_EKSPEDISI/direct'
    );
    expect(simulationRoute).toBe(
      '/dashboard/company/1/menu/CMO/SIMULASI_ONGKIR/direct'
    );
    expect(getDashboardMenuPage(expeditionRoute)).not.toBeNull();
    expect(getDashboardMenuPage(simulationRoute)).not.toBeNull();
    expect(
      getDashboardMenuPage(
        '/dashboard/company/1/menu/CPO/SIMULASI_ONGKIR/direct'
      )
    ).toBeNull();
    expect(
      getDashboardMenuPage(
        '/dashboard/company/1/menu/CMO/MASTER_EKSPEDISI/input-ekspedisi'
      )
    ).toBeNull();
  });

  it('places Input paket pembayaran in CMO and resolves its page', () => {
    const cmoMenu = COMPANY_MENU_MODULES.find(
      (module) => module.code === 'CMO'
    );
    const paketUsahaMenu = cmoMenu?.items.find(
      (menuItem) => menuItem.code === 'PAKET_USAHA'
    );

    expect(paketUsahaMenu).toEqual(
      expect.objectContaining({
        code: 'PAKET_USAHA',
        title: 'Input paket pembayaran',
      })
    );

    const route = paketUsahaMenu
      ? getDashboardMenuRoute(1, 'CMO', paketUsahaMenu)
      : '';
    expect(route).toBe('/dashboard/company/1/menu/CMO/PAKET_USAHA/direct');
    expect(getDashboardMenuPage(route)).not.toBeNull();
  });

  it('places Lihat peta persebaran in CMO and resolves its page route', () => {
    const cmoMenu = COMPANY_MENU_MODULES.find(
      (module) => module.code === 'CMO'
    );
    const distributionMapMenu = cmoMenu?.items.find(
      (menuItem) => menuItem.code === 'LIHAT_PETA_PERSEBARAN'
    );

    expect(distributionMapMenu).toEqual(
      expect.objectContaining({
        code: 'LIHAT_PETA_PERSEBARAN',
        title: 'Lihat peta persebaran',
        permission: 'menu.cmo.paket_usaha',
      })
    );

    const route = distributionMapMenu
      ? getDashboardMenuRoute(1, 'CMO', distributionMapMenu)
      : '';
    expect(route).toBe(
      '/dashboard/company/1/menu/CMO/LIHAT_PETA_PERSEBARAN/direct'
    );
    expect(getDashboardMenuPage(route)).not.toBeNull();
  });

  it('places Analisis potensi wilayah in CMO and resolves its page route', () => {
    const cmoMenu = COMPANY_MENU_MODULES.find(
      (module) => module.code === 'CMO'
    );
    const potentialAnalysisMenu = cmoMenu?.items.find(
      (menuItem) => menuItem.code === 'ANALISIS_POTENSI'
    );

    expect(potentialAnalysisMenu).toEqual(
      expect.objectContaining({
        code: 'ANALISIS_POTENSI',
        title: 'Analisis potensi wilayah',
        permission: 'menu.cmo.paket_usaha',
      })
    );

    const route = potentialAnalysisMenu
      ? getDashboardMenuRoute(1, 'CMO', potentialAnalysisMenu)
      : '';
    expect(route).toBe(
      '/dashboard/company/1/menu/CMO/ANALISIS_POTENSI/direct'
    );
    expect(getDashboardMenuPage(route)).not.toBeNull();
  });
});
