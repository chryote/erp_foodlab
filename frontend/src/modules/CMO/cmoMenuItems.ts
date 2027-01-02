import type { HorizontalMenuItem } from '@/components/ui/HorizontalMenuCard';

export const CMO_PAGE_MENU_ITEMS: HorizontalMenuItem[] = [
  {
    code: 'PAKET_USAHA',
    title: 'Input paket pembayaran',
    permission: 'menu.cmo.paket_usaha',
  },
  {
    code: 'INPUT_REORDER',
    title: 'Input reorder',
    permission: 'menu.cmo.paket_usaha',
  },
  {
    code: 'LIHAT_PETA_PERSEBARAN',
    title: 'Lihat peta persebaran',
    permission: 'menu.cmo.paket_usaha',
  },
  {
    code: 'ANALISIS_POTENSI',
    title: 'Analisis potensi wilayah',
    permission: 'menu.cmo.paket_usaha',
  },
  {
    code: 'SIMULASI_ONGKIR',
    title: 'Simulasi ongkir',
    permission: 'menu.cmo.input_ekspedisi',
  },
  {
    code: 'MASTER_BRAND',
    title: 'Master Brand',
    permission: 'menu.cmo.master_brand',
  },
];

export const CMO_SIMULATOR_MENU_ITEMS: HorizontalMenuItem[] = [
  ...CMO_PAGE_MENU_ITEMS,
  {
    code: 'BATAS_WILAYAH',
    title: 'Batas Wilayah',
    permission: 'menu.cmo.paket_usaha',
  },
];
