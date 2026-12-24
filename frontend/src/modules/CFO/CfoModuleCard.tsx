import React from 'react';
import type { ErpModuleOverview } from '@/api/client';
import {
  CascadingHorizontalMenu,
  type HorizontalMenuItem,
} from '@/components/ui/HorizontalMenuCard';
import { ModuleLauncherCard } from '@/components/ui/ModuleLauncherCard';

export const CFO_INPUT_MODAL_ITEMS: HorizontalMenuItem[] = [
  { code: 'PERUSAHAAN', title: 'Master Modal', permission: 'menu.cfo.perusahaan' },
  {
    code: 'DAFTAR_KAPITAL_PERUSAHAAN',
    title: 'View Modal',
    permission: 'menu.cfo.daftar_kapital_perusahaan',
  },
];

export const CFO_INPUT_OPERASIONAL_ITEMS: HorizontalMenuItem[] = [
  {
    code: 'MASTER_OPERASIONAL',
    title: 'Master Operasional',
    permission: 'menu.cfo.master_operasional',
  },
  {
    code: 'ITEM_OPERASIONAL',
    title: 'Item Operasional',
    permission: 'menu.cfo.item_operasional',
  },
  {
    code: 'VIEW_OPERASIONAL',
    title: 'View Operasional',
    permission: 'menu.cfo.view_operasional',
  },
];

export const CFO_INPUT_ASET_ITEMS: HorizontalMenuItem[] = [
  { code: 'MASTER_ASET', title: 'Master Aset', permission: 'menu.cfo.master_aset' },
  { code: 'VIEW_ASET', title: 'View Aset', permission: 'menu.cfo.view_aset' },
];

export const CFO_MENU_ITEMS: HorizontalMenuItem[] = [
  {
    code: 'INPUT_MODAL',
    title: 'Input Modal',
    children: CFO_INPUT_MODAL_ITEMS,
  },
  {
    code: 'MASTER_REKENING_PERUSAHAAN',
    title: 'Master Rekening Perusahaan',
    permission: 'menu.cfo.master_rekening_perusahaan',
  },
  {
    code: 'MODAL_PERUSAHAAN',
    title: 'Modal Perusahaan',
    permission: 'menu.cfo.daftar_kapital_perusahaan',
  },
  {
    code: 'INPUT_OPERASIONAL',
    title: 'Input Operasional',
    children: CFO_INPUT_OPERASIONAL_ITEMS,
  },
  {
    code: 'INPUT_ASET',
    title: 'Input Aset',
    children: CFO_INPUT_ASET_ITEMS,
  },
  { code: 'ARUS_KAS', title: 'Arus Kas', permission: 'menu.cfo.arus_kas' },
  { code: 'LABA_RUGI', title: 'Laba Rugi', permission: 'menu.cfo.laba_rugi' },
  { code: 'NERACA', title: 'Neraca', permission: 'menu.cfo.neraca' },
];

export const DEFAULT_CFO_MODULE: ErpModuleOverview = {
  code: 'CFO',
  title: 'CFO (Keuangan)',
  subtitle: 'Manajemen Keuangan, Arus Kas, Buku Besar & Anggaran',
  status: 'active',
  primary_kpi: {
    label: 'Kas & Setara Kas Bulan Ini',
    value: 'Rp 1.450.000.000',
    trend: '+12.4%',
  },
  highlights: [
    { label: 'Piutang Usaha (AR)', value: 'Rp 320.500.000' },
    { label: 'Utang Dagang (AP)', value: 'Rp 185.000.000' },
    { label: 'Margin Laba Bersih', value: '21.8%' },
  ],
  recent_items: [
    { id: 'INV-CFO-001', name: 'Jurnal Penutupan Bulanan FoodLab', status: 'Verified' },
    { id: 'INV-CFO-002', name: 'Pembayaran Bahan Baku Dairy', status: 'Paid' },
  ],
};

interface CfoModuleCardProps {
  data?: ErpModuleOverview;
  isSelected?: boolean;
  onSelect?: (module: ErpModuleOverview) => void;
}

export const CfoModuleCard: React.FC<CfoModuleCardProps> = ({
  data = DEFAULT_CFO_MODULE,
  isSelected = false,
  onSelect,
}) => {
  return (
    <ModuleLauncherCard
      code={data.code}
      title={data.title}
      accent="cfo"
      isSelected={isSelected}
      onClick={() => onSelect?.(data)}
    />
  );
};

interface CfoHorizontalMenuProps {
  items?: HorizontalMenuItem[];
  selectedCode?: string | null;
  selectedChildCode?: string | null;
  onSelect?: (item: HorizontalMenuItem) => void;
  onSelectChild?: (item: HorizontalMenuItem) => void;
}

export const CfoHorizontalMenu: React.FC<CfoHorizontalMenuProps> = ({
  items = CFO_MENU_ITEMS,
  selectedCode,
  selectedChildCode,
  onSelect,
  onSelectChild,
}) => {
  return (
    <CascadingHorizontalMenu
      items={items}
      accent="cfo"
      selectedCode={selectedCode}
      selectedChildCode={selectedChildCode}
      ariaLabel="CFO Submenu"
      testId="cfo-horizontal-menu"
      onSelect={onSelect}
      onSelectChild={onSelectChild}
    />
  );
};
