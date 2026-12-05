import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CascadingHorizontalMenu } from '@/components/ui/HorizontalMenuCard';
import { CMO_PAGE_MENU_ITEMS } from '@/pages/menu/CMO/cmoMenuItems';

describe('CMO payment packet navigation', () => {
  it('shows direct links to expedition management, payment packet input, and outlet distribution', () => {
    const onSelect = vi.fn();

    expect(
      CMO_PAGE_MENU_ITEMS.map(({ code, title, children }) => ({
        code,
        title,
        hasChildren: Boolean(children?.length),
      }))
    ).toEqual([
      {
        code: 'INPUT_EKSPEDISI',
        title: 'Kelola ekspedisi',
        hasChildren: false,
      },
      {
        code: 'PAKET_USAHA',
        title: 'Input paket pembayaran',
        hasChildren: false,
      },
      {
        code: 'LIHAT_PETA_PERSEBARAN',
        title: 'Lihat peta persebaran',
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

    const expeditionLink = screen.getByTestId(
      'horizontal-menu-card-INPUT_EKSPEDISI'
    );
    const paymentPacketLink = screen.getByTestId(
      'horizontal-menu-card-PAKET_USAHA'
    );
    const distributionMapLink = screen.getByTestId(
      'horizontal-menu-card-LIHAT_PETA_PERSEBARAN'
    );

    fireEvent.click(expeditionLink);
    fireEvent.click(paymentPacketLink);
    fireEvent.click(distributionMapLink);

    expect(onSelect).toHaveBeenNthCalledWith(1, CMO_PAGE_MENU_ITEMS[0]);
    expect(onSelect).toHaveBeenNthCalledWith(2, CMO_PAGE_MENU_ITEMS[1]);
    expect(onSelect).toHaveBeenNthCalledWith(3, CMO_PAGE_MENU_ITEMS[2]);
    expect(
      screen.queryByTestId('horizontal-submenu-PAKET_USAHA')
    ).not.toBeInTheDocument();
  });
});
