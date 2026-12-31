import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CascadingHorizontalMenu } from '@/components/ui/HorizontalMenuCard';
import { CMO_PAGE_MENU_ITEMS } from '@/modules/CMO/cmoMenuItems';

describe('CMO payment packet navigation', () => {
  it('shows payment packet input and outlet distribution without expedition management', () => {
    const onSelect = vi.fn();

    expect(
      CMO_PAGE_MENU_ITEMS.map(({ code, title, children }) => ({
        code,
        title,
        hasChildren: Boolean(children?.length),
      }))
    ).toEqual([
      {
        code: 'PAKET_USAHA',
        title: 'Input paket pembayaran',
        hasChildren: false,
      },
      {
        code: 'INPUT_REORDER',
        title: 'Input reorder',
        hasChildren: false,
      },
      {
        code: 'LIHAT_PETA_PERSEBARAN',
        title: 'Lihat peta persebaran',
        hasChildren: false,
      },
      {
        code: 'ANALISIS_POTENSI',
        title: 'Analisis potensi wilayah',
        hasChildren: false,
      },
      {
        code: 'SIMULASI_ONGKIR',
        title: 'Simulasi ongkir',
        hasChildren: false,
      },
      {
        code: 'MASTER_BRAND',
        title: 'Master Brand',
        hasChildren: false,
      },
    ]);

    render(
      <CascadingHorizontalMenu
        items={CMO_PAGE_MENU_ITEMS}
        accent="cmo"
        ariaLabel="CMO Submenu"
        testId="cmo-horizontal-menu"
        onSelect={onSelect}
      />
    );

    const paymentPacketLink = screen.getByTestId(
      'horizontal-menu-card-PAKET_USAHA'
    );
    const inputReorderLink = screen.getByTestId(
      'horizontal-menu-card-INPUT_REORDER'
    );
    const distributionMapLink = screen.getByTestId(
      'horizontal-menu-card-LIHAT_PETA_PERSEBARAN'
    );
    const potentialAnalysisLink = screen.getByTestId(
      'horizontal-menu-card-ANALISIS_POTENSI'
    );
    const shippingSimulationLink = screen.getByTestId(
      'horizontal-menu-card-SIMULASI_ONGKIR'
    );
    const masterBrandLink = screen.getByTestId(
      'horizontal-menu-card-MASTER_BRAND'
    );

    expect(
      screen.queryByTestId('horizontal-menu-card-INPUT_EKSPEDISI')
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('horizontal-menu-card-DAFTAR_MITRA')
    ).not.toBeInTheDocument();
    fireEvent.click(paymentPacketLink);
    fireEvent.click(inputReorderLink);
    fireEvent.click(distributionMapLink);
    fireEvent.click(potentialAnalysisLink);
    fireEvent.click(shippingSimulationLink);
    fireEvent.click(masterBrandLink);

    expect(onSelect).toHaveBeenNthCalledWith(1, CMO_PAGE_MENU_ITEMS[0]);
    expect(onSelect).toHaveBeenNthCalledWith(2, CMO_PAGE_MENU_ITEMS[1]);
    expect(onSelect).toHaveBeenNthCalledWith(3, CMO_PAGE_MENU_ITEMS[2]);
    expect(onSelect).toHaveBeenNthCalledWith(4, CMO_PAGE_MENU_ITEMS[3]);
    expect(onSelect).toHaveBeenNthCalledWith(5, CMO_PAGE_MENU_ITEMS[4]);
    expect(onSelect).toHaveBeenNthCalledWith(6, CMO_PAGE_MENU_ITEMS[5]);
    expect(
      screen.queryByTestId('horizontal-submenu-PAKET_USAHA')
    ).not.toBeInTheDocument();
  });
});
