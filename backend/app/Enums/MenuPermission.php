<?php

namespace App\Enums;

use App\Enums\Concerns\HasEnumHelpers;

/**
 * Canonical menu and route access permissions for Spatie Laravel Permission.
 */
enum MenuPermission: string
{
    use HasEnumHelpers;

    // CFO
    case CFO_PERUSAHAAN = 'menu.cfo.perusahaan';
    case CFO_OUTLET = 'menu.cfo.outlet';
    case CFO_DAFTAR_KAPITAL_PERUSAHAAN = 'menu.cfo.daftar_kapital_perusahaan';
    case CFO_MASTER_REKENING_PERUSAHAAN = 'menu.cfo.master_rekening_perusahaan';
    case CFO_MASTER_OPERASIONAL = 'menu.cfo.master_operasional';
    case CFO_ITEM_OPERASIONAL = 'menu.cfo.item_operasional';
    case CFO_VIEW_OPERASIONAL = 'menu.cfo.view_operasional';
    case CFO_MASTER_ASET = 'menu.cfo.master_aset';
    case CFO_VIEW_ASET = 'menu.cfo.view_aset';
    case CFO_ARUS_KAS = 'menu.cfo.arus_kas';
    case CFO_LABA_RUGI = 'menu.cfo.laba_rugi';
    case CFO_NERACA = 'menu.cfo.neraca';

    // CHO
    case CHO_MASTER_KARYAWAN = 'menu.cho.master_karyawan';
    case CHO_INPUT_KARYAWAN = 'menu.cho.input_karyawan';
    case CHO_VIEW_KARYAWAN = 'menu.cho.view_karyawan';
    case CHO_TIM_KARYAWAN = 'menu.cho.tim_karyawan';
    case CHO_MASTER_PRESENSI = 'menu.cho.master_presensi';
    case CHO_INPUT_ABSENSI = 'menu.cho.input_absensi';
    case CHO_SCANNER_ABSENSI = 'menu.cho.scanner_absensi';
    case CHO_VIEW_PRESENSI = 'menu.cho.view_presensi';
    case CHO_INPUT_PAYROLL = 'menu.cho.input_payroll';
    case CHO_KELOLA_USER = 'menu.cho.kelola_user';
    case CHO_KELOLA_ROLE = 'menu.cho.kelola_role';
    case CHO_MANAJEMEN_WILAYAH = 'menu.cho.manajemen_wilayah';

    // CPO
    case CPO_MASTER_ITEM = 'menu.cpo.master_item';
    case CPO_MASTER_PAKET = 'menu.cpo.master_paket';
    case CPO_VIEW_PAKET_AWAL = 'menu.cpo.view_paket_awal';
    case CPO_KELOLA_VENDOR = 'menu.cpo.kelola_vendor';

    // CDO
    case CDO_OVERVIEW = 'menu.cdo.overview';

    // CMO
    case CMO_MASTER_BRAND = 'menu.cmo.master_brand';
    case CMO_INPUT_EKSPEDISI = 'menu.cmo.input_ekspedisi';
    case CMO_PAKET_USAHA = 'menu.cmo.paket_usaha';
    case CMO_OVERVIEW = 'menu.cmo.overview';

    public function nama(): string
    {
        return match ($this) {
            self::CFO_PERUSAHAAN => 'Master Modal',
            self::CFO_OUTLET => 'Master Outlet',
            self::CFO_DAFTAR_KAPITAL_PERUSAHAAN => 'View Modal',
            self::CFO_MASTER_REKENING_PERUSAHAAN => 'Master Rekening Perusahaan',
            self::CFO_MASTER_OPERASIONAL => 'Master Operasional',
            self::CFO_ITEM_OPERASIONAL => 'Item Operasional',
            self::CFO_VIEW_OPERASIONAL => 'View Operasional',
            self::CFO_MASTER_ASET => 'Master Aset',
            self::CFO_VIEW_ASET => 'View Aset',
            self::CFO_ARUS_KAS => 'Arus Kas',
            self::CFO_LABA_RUGI => 'Laba Rugi',
            self::CFO_NERACA => 'Neraca',
            self::CHO_MASTER_KARYAWAN => 'Master Karyawan',
            self::CHO_INPUT_KARYAWAN => 'Input Karyawan',
            self::CHO_VIEW_KARYAWAN => 'View Karyawan',
            self::CHO_TIM_KARYAWAN => 'Tim Karyawan',
            self::CHO_MASTER_PRESENSI => 'Master Presensi',
            self::CHO_INPUT_ABSENSI => 'Input Absensi',
            self::CHO_SCANNER_ABSENSI => 'Scanner Absensi',
            self::CHO_VIEW_PRESENSI => 'Lihat Presensi',
            self::CHO_INPUT_PAYROLL => 'Input Payroll',
            self::CHO_KELOLA_USER => 'Kelola User',
            self::CHO_KELOLA_ROLE => 'Role & Permission',
            self::CHO_MANAJEMEN_WILAYAH => 'Manajemen Wilayah',
            self::CPO_MASTER_ITEM => 'Master Item',
            self::CPO_MASTER_PAKET => 'Master Paket',
            self::CPO_VIEW_PAKET_AWAL => 'View Paket Awal',
            self::CPO_KELOLA_VENDOR => 'Kelola Vendor',
            self::CDO_OVERVIEW => 'CDO Overview',
            self::CMO_MASTER_BRAND => 'Master Brand',
            self::CMO_INPUT_EKSPEDISI => 'Input Ekspedisi',
            self::CMO_PAKET_USAHA => 'Paket Usaha',
            self::CMO_OVERVIEW => 'CMO Overview',
        };
    }

    public function moduleCode(): string
    {
        return match ($this) {
            self::CFO_PERUSAHAAN,
            self::CFO_OUTLET,
            self::CFO_DAFTAR_KAPITAL_PERUSAHAAN,
            self::CFO_MASTER_REKENING_PERUSAHAAN,
            self::CFO_MASTER_OPERASIONAL,
            self::CFO_ITEM_OPERASIONAL,
            self::CFO_VIEW_OPERASIONAL,
            self::CFO_MASTER_ASET,
            self::CFO_VIEW_ASET,
            self::CFO_ARUS_KAS,
            self::CFO_LABA_RUGI,
            self::CFO_NERACA => 'CFO',
            self::CHO_MASTER_KARYAWAN,
            self::CHO_INPUT_KARYAWAN,
            self::CHO_VIEW_KARYAWAN,
            self::CHO_TIM_KARYAWAN,
            self::CHO_MASTER_PRESENSI,
            self::CHO_INPUT_ABSENSI,
            self::CHO_SCANNER_ABSENSI,
            self::CHO_VIEW_PRESENSI,
            self::CHO_INPUT_PAYROLL,
            self::CHO_KELOLA_USER,
            self::CHO_KELOLA_ROLE,
            self::CHO_MANAJEMEN_WILAYAH => 'CHO',
            self::CPO_MASTER_ITEM,
            self::CPO_MASTER_PAKET,
            self::CPO_VIEW_PAKET_AWAL,
            self::CPO_KELOLA_VENDOR => 'CPO',
            self::CDO_OVERVIEW => 'CDO',
            self::CMO_MASTER_BRAND,
            self::CMO_INPUT_EKSPEDISI,
            self::CMO_PAKET_USAHA,
            self::CMO_OVERVIEW => 'CMO',
        };
    }

    public function menuCode(): string
    {
        return match ($this) {
            self::CFO_PERUSAHAAN => 'PERUSAHAAN',
            self::CFO_OUTLET => 'OUTLET',
            self::CFO_DAFTAR_KAPITAL_PERUSAHAAN => 'DAFTAR_KAPITAL_PERUSAHAAN',
            self::CFO_MASTER_REKENING_PERUSAHAAN => 'MASTER_REKENING_PERUSAHAAN',
            self::CFO_MASTER_OPERASIONAL => 'MASTER_OPERASIONAL',
            self::CFO_ITEM_OPERASIONAL => 'ITEM_OPERASIONAL',
            self::CFO_VIEW_OPERASIONAL => 'VIEW_OPERASIONAL',
            self::CFO_MASTER_ASET => 'MASTER_ASET',
            self::CFO_VIEW_ASET => 'VIEW_ASET',
            self::CFO_ARUS_KAS => 'ARUS_KAS',
            self::CFO_LABA_RUGI => 'LABA_RUGI',
            self::CFO_NERACA => 'NERACA',
            self::CHO_MASTER_KARYAWAN => 'MASTER_KARYAWAN',
            self::CHO_INPUT_KARYAWAN => 'INPUT_KARYAWAN',
            self::CHO_VIEW_KARYAWAN => 'VIEW_KARYAWAN',
            self::CHO_TIM_KARYAWAN => 'TIM_KARYAWAN',
            self::CHO_MASTER_PRESENSI => 'MASTER_PRESENSI',
            self::CHO_INPUT_ABSENSI => 'INPUT_ABSENSI',
            self::CHO_SCANNER_ABSENSI => 'SCANNER_ABSENSI',
            self::CHO_VIEW_PRESENSI => 'VIEW_PRESENSI',
            self::CHO_INPUT_PAYROLL => 'INPUT_PAYROLL',
            self::CHO_KELOLA_USER => 'KELOLA_USER',
            self::CHO_KELOLA_ROLE => 'KELOLA_ROLE',
            self::CHO_MANAJEMEN_WILAYAH => 'MANAJEMEN_WILAYAH',
            self::CPO_MASTER_ITEM => 'MASTER_ITEM',
            self::CPO_MASTER_PAKET => 'MASTER_PAKET',
            self::CPO_VIEW_PAKET_AWAL => 'VIEW_PAKET_AWAL',
            self::CPO_KELOLA_VENDOR => 'KELOLA_VENDOR',
            self::CDO_OVERVIEW => 'OVERVIEW',
            self::CMO_MASTER_BRAND => 'MASTER_BRAND',
            self::CMO_INPUT_EKSPEDISI => 'INPUT_EKSPEDISI',
            self::CMO_PAKET_USAHA => 'PAKET_USAHA',
            self::CMO_OVERVIEW => 'OVERVIEW',
        };
    }

    public function routePattern(): string
    {
        return match ($this) {
            self::CFO_PERUSAHAAN => '/api/v1/modules/cfo/companies',
            self::CFO_OUTLET => '/api/v1/modules/cfo/outlets',
            self::CFO_DAFTAR_KAPITAL_PERUSAHAAN => '/api/v1/modules/cfo/capital-companies',
            self::CFO_MASTER_REKENING_PERUSAHAAN => '/api/v1/modules/cfo/company-bank-accounts',
            self::CFO_MASTER_OPERASIONAL => '/api/v1/modules/cfo/expense-categories, /expense-types',
            self::CFO_ITEM_OPERASIONAL => '/api/v1/modules/cfo/expense-items',
            self::CFO_VIEW_OPERASIONAL => '/api/v1/modules/cfo/expense-items (view)',
            self::CFO_MASTER_ASET => '/api/v1/modules/cfo/company-assets',
            self::CFO_VIEW_ASET => '/api/v1/modules/cfo/company-assets (view)',
            self::CFO_ARUS_KAS => '/dashboard/company/*/menu/CFO/ARUS_KAS',
            self::CFO_LABA_RUGI => '/dashboard/company/*/menu/CFO/LABA_RUGI',
            self::CFO_NERACA => '/dashboard/company/*/menu/CFO/NERACA',
            self::CHO_MASTER_KARYAWAN => '/api/v1/modules/cho/employee-positions, /employment-statuses, /payroll-grades, /tax-statuses',
            self::CHO_INPUT_KARYAWAN => '/api/v1/modules/cho/employees',
            self::CHO_VIEW_KARYAWAN => '/api/v1/modules/cho/employees (view)',
            self::CHO_TIM_KARYAWAN => '/api/v1/modules/cho/employee-teams, /employee-team-assignments',
            self::CHO_MASTER_PRESENSI => '/api/v1/modules/hr/employee-shifts, /holidays',
            self::CHO_INPUT_ABSENSI => '/api/v1/modules/hr/employee-attendances, /employee-shift-assignments',
            self::CHO_SCANNER_ABSENSI => '/api/v1/modules/hr/employee-attendances/scan',
            self::CHO_VIEW_PRESENSI => '/api/v1/modules/hr/employee-attendances (view)',
            self::CHO_INPUT_PAYROLL => '/api/v1/modules/cho/payroll-runs, /payroll-items, /payroll/*',
            self::CHO_KELOLA_USER => '/api/v1/modules/cho/users',
            self::CHO_KELOLA_ROLE => '/api/v1/modules/cho/roles, /permissions',
            self::CHO_MANAJEMEN_WILAYAH => '/api/v1/modules/cho/wilayah/*',
            self::CPO_MASTER_ITEM => '/api/v1/modules/cpo/items',
            self::CPO_MASTER_PAKET => '/api/v1/modules/cpo/packets, /default-packages, /ingredients',
            self::CPO_VIEW_PAKET_AWAL => '/api/v1/modules/cpo/default-packages (view)',
            self::CPO_KELOLA_VENDOR => '/api/v1/modules/cpo/packet-vendors',
            self::CDO_OVERVIEW => '/api/v1/modules/cdo',
            self::CMO_MASTER_BRAND => '/api/v1/modules/cmo/brands',
            self::CMO_INPUT_EKSPEDISI => '/api/v1/modules/cmo/expeditions',
            self::CMO_PAKET_USAHA => '/api/v1/modules/cmo/payment-packets*',
            self::CMO_OVERVIEW => '/api/v1/modules/cmo',
        };
    }

    /**
     * @return list<string>
     */
    public static function valuesForModule(string $moduleCode): array
    {
        $target = strtoupper(trim($moduleCode));
        $values = [];

        foreach (self::cases() as $case) {
            if ($case->moduleCode() === $target) {
                $values[] = $case->value;
            }
        }

        return $values;
    }

    /**
     * @return list<array{name: string, label: string, module_code: string, menu_code: string, route: string}>
     */
    public static function catalog(): array
    {
        return array_map(
            static fn (self $case): array => [
                'name' => $case->value,
                'label' => $case->nama(),
                'module_code' => $case->moduleCode(),
                'menu_code' => $case->menuCode(),
                'route' => $case->routePattern(),
            ],
            self::cases(),
        );
    }
}
