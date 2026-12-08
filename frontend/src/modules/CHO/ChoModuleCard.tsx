import React from 'react';
import type { ErpModuleOverview } from '../../api/client';
import {
  CascadingHorizontalMenu,
  type HorizontalMenuItem,
  ModuleLauncherCard,
} from '../../components/ui';

export const CHO_INPUT_SDM_ITEMS: HorizontalMenuItem[] = [
  {
    code: 'MASTER_KARYAWAN',
    title: 'Master Karyawan',
    permission: 'menu.cho.master_karyawan',
  },
  {
    code: 'INPUT_KARYAWAN',
    title: 'Input Karyawan',
    permission: 'menu.cho.input_karyawan',
  },
  {
    code: 'VIEW_KARYAWAN',
    title: 'View Karyawan',
    permission: 'menu.cho.view_karyawan',
  },
  {
    code: 'TIM_KARYAWAN',
    title: 'Tim Karyawan',
    permission: 'menu.cho.tim_karyawan',
  },
];

export const CHO_INPUT_PRESENSI_ITEMS: HorizontalMenuItem[] = [
  {
    code: 'MASTER_PRESENSI',
    title: 'Master Presensi',
    permission: 'menu.cho.master_presensi',
  },
  {
    code: 'INPUT_ABSENSI',
    title: 'Input Absensi',
    permission: 'menu.cho.input_absensi',
  },
];

export const CHO_INPUT_PENGGAJIAN_ITEMS: HorizontalMenuItem[] = [
  {
    code: 'INPUT_PAYROLL',
    title: 'Input Payroll',
    permission: 'menu.cho.input_payroll',
  },
];

export const CHO_MANAJEMEN_USER_ITEMS: HorizontalMenuItem[] = [
  {
    code: 'KELOLA_USER',
    title: 'Kelola User',
    permission: 'menu.cho.kelola_user',
  },
  {
    code: 'KELOLA_ROLE',
    title: 'Role & Permission',
    permission: 'menu.cho.kelola_role',
  },
];

export const CHO_MENU_ITEMS: HorizontalMenuItem[] = [
  {
    code: 'INPUT_SDM',
    title: 'Input SDM',
    children: CHO_INPUT_SDM_ITEMS,
  },
  {
    code: 'INPUT_PRESENSI',
    title: 'Input Presensi',
    children: CHO_INPUT_PRESENSI_ITEMS,
  },
  {
    code: 'INPUT_PENGGAJIAN',
    title: 'Input Penggajian',
    children: CHO_INPUT_PENGGAJIAN_ITEMS,
  },
  {
    code: 'MANAJEMEN_USER',
    title: 'Manajemen User',
    children: CHO_MANAJEMEN_USER_ITEMS,
  },
  {
    code: 'MANAJEMEN_WILAYAH',
    title: 'Manajemen Wilayah',
    permission: 'menu.cho.manajemen_wilayah',
  },
];

export const DEFAULT_CHO_MODULE: ErpModuleOverview = {
  code: 'CHO',
  title: 'CHO (SDM)',
  subtitle: 'Sumber Daya Manusia, Kehadiran, Payroll & KPI Analis Lab',
  status: 'active',
  primary_kpi: {
    label: 'Total Karyawan Aktif',
    value: '148 Personel',
    trend: '98.6% Hadir',
  },
  highlights: [
    { label: 'Analis Laboratorium', value: '42 Staf' },
    { label: 'Operator Produksi & QC', value: '76 Staf' },
    { label: 'Pelatihan ISO 17025', value: '100% Lulus' },
  ],
  recent_items: [
    { id: 'HR-CHO-101', name: 'Sertifikasi Analis Mikrobiologi Pangan', status: 'Completed' },
    { id: 'HR-CHO-102', name: 'Rekrutmen Supervisor Quality Assurance', status: 'Interview' },
  ],
};

interface ChoModuleCardProps {
  data?: ErpModuleOverview;
  isSelected?: boolean;
  onSelect?: (module: ErpModuleOverview) => void;
}

export const ChoModuleCard: React.FC<ChoModuleCardProps> = ({
  data = DEFAULT_CHO_MODULE,
  isSelected = false,
  onSelect,
}) => {
  return (
    <ModuleLauncherCard
      code={data.code}
      title={data.title}
      accent="cho"
      isSelected={isSelected}
      onClick={() => onSelect?.(data)}
    />
  );
};

interface ChoHorizontalMenuProps {
  items?: HorizontalMenuItem[];
  selectedCode?: string | null;
  selectedChildCode?: string | null;
  onSelect?: (item: HorizontalMenuItem) => void;
  onSelectChild?: (item: HorizontalMenuItem) => void;
}

export const ChoHorizontalMenu: React.FC<ChoHorizontalMenuProps> = ({
  items = CHO_MENU_ITEMS,
  selectedCode,
  selectedChildCode,
  onSelect,
  onSelectChild,
}) => {
  return (
    <CascadingHorizontalMenu
      items={items}
      accent="cho"
      selectedCode={selectedCode}
      selectedChildCode={selectedChildCode}
      ariaLabel="CHO Submenu"
      testId="cho-horizontal-menu"
      onSelect={onSelect}
      onSelectChild={onSelectChild}
    />
  );
};
