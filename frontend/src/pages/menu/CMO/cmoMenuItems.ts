import type { HorizontalMenuItem } from '@/components/ui/HorizontalMenuCard';

export const CMO_PAGE_MENU_ITEMS: HorizontalMenuItem[] = [
  {
    code: 'INPUT_EKSPEDISI',
    title: 'Kelola ekspedisi',
    permission: 'menu.cmo.input_ekspedisi',
  },
  {
    code: 'PAKET_USAHA',
    title: 'Input paket pembayaran',
    permission: 'menu.cmo.paket_usaha',
  },
  {
    code: 'LIHAT_PETA_PERSEBARAN',
    title: 'Lihat peta persebaran',
    permission: 'menu.cmo.paket_usaha',
  },
];
