import React, { useEffect, useRef, useState } from 'react';
import type { ErpModuleOverview } from '../../api/client';
import { ModuleLauncherCard } from '../../components/ui/ModuleLauncherCard';
import {
  CascadingHorizontalMenu,
  type HorizontalMenuItem,
} from '../../components/ui/HorizontalMenuCard';
import {
  PaketUsahaCascadeMenu,
  type PaketUsahaSelection,
} from './PaketUsahaMenu';

export const CMO_MASTER_EKSPEDISI_ITEMS: HorizontalMenuItem[] = [
  {
    code: 'INPUT_EKSPEDISI',
    title: 'Input Ekspedisi',
    permission: 'menu.cmo.input_ekspedisi',
  },
];

export const CMO_MENU_ITEMS: HorizontalMenuItem[] = [
  {
    code: 'MASTER_EKSPEDISI',
    title: 'Master Ekspedisi',
    children: CMO_MASTER_EKSPEDISI_ITEMS,
  },
  {
    code: 'PAKET_USAHA',
    title: 'Paket Usaha',
    permission: 'menu.cmo.paket_usaha',
  },
];

export const DEFAULT_CMO_MODULE: ErpModuleOverview = {
  code: 'CMO',
  title: 'CMO (Penjualan)',
  subtitle: 'Pesanan Penjualan (Sales Order), Distribusi Ritel, Kontrak & Target Omzet',
  status: 'active',
  primary_kpi: {
    label: 'Total Penjualan Bulan Ini',
    value: 'Rp 2.180.000.000',
    trend: '104.2% dari Target',
  },
  highlights: [
    { label: 'Sales Order Selesai', value: '486 Pesanan' },
    { label: 'Mitra Distributor Aktif', value: '94 Mitra' },
    { label: 'Tingkat Pengiriman Tepat Waktu', value: '97.8%' },
  ],
  recent_items: [
    { id: 'SO-CMO-401', name: 'PO Distributor Ritel Jabodetabek', status: 'Delivered' },
    { id: 'SO-CMO-402', name: 'Kontrak Suplai Hotel & Restoran Bintang 5', status: 'Processing' },
  ],
};

interface CmoModuleCardProps {
  data?: ErpModuleOverview;
  isSelected?: boolean;
  onSelect?: (module: ErpModuleOverview) => void;
}

export const CmoModuleCard: React.FC<CmoModuleCardProps> = ({
  data = DEFAULT_CMO_MODULE,
  isSelected = false,
  onSelect,
}) => {
  return (
    <ModuleLauncherCard
      code={data.code}
      title={data.title}
      accent="cmo"
      isSelected={isSelected}
      onClick={() => onSelect?.(data)}
    />
  );
};

interface CmoHorizontalMenuProps {
  companyOwnerId?: number | null;
  selectedCode?: string | null;
  selectedChildCode?: string | null;
  onSelect?: (item: HorizontalMenuItem) => void;
  onSelectChild?: (item: HorizontalMenuItem) => void;
  onSelectPaketUsaha?: (selection: PaketUsahaSelection) => void;
}

export const CmoHorizontalMenu: React.FC<CmoHorizontalMenuProps> = ({
  companyOwnerId = null,
  selectedCode,
  selectedChildCode,
  onSelect,
  onSelectChild,
  onSelectPaketUsaha,
}) => {
  const [internalSelectedCode, setInternalSelectedCode] = useState<
    string | null
  >(null);
  const [paketUsahaOpen, setPaketUsahaOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const activeCode =
    selectedCode !== undefined ? selectedCode : internalSelectedCode;

  useEffect(() => {
    if (activeCode !== 'PAKET_USAHA') {
      setPaketUsahaOpen(false);
    }
  }, [activeCode]);

  useEffect(() => {
    if (!paketUsahaOpen) {
      return;
    }

    const handleMouseDown = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setPaketUsahaOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPaketUsahaOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [paketUsahaOpen]);

  const handleSelect = (item: HorizontalMenuItem) => {
    if (selectedCode === undefined) {
      setInternalSelectedCode(item.code);
    }
    if (item.code === 'PAKET_USAHA') {
      setPaketUsahaOpen((prev) =>
        activeCode === 'PAKET_USAHA' ? !prev : true
      );
    } else {
      setPaketUsahaOpen(false);
    }
    onSelect?.(item);
  };

  return (
    <div ref={menuContainerRef} className="relative">
      <CascadingHorizontalMenu
        items={CMO_MENU_ITEMS}
        accent="cmo"
        selectedCode={activeCode}
        selectedChildCode={selectedChildCode}
        ariaLabel="CMO Submenu"
        testId="cmo-horizontal-menu"
        onSelect={handleSelect}
        onSelectChild={onSelectChild}
        renderItemOverlay={(item) =>
          item.code === 'PAKET_USAHA' &&
          activeCode === 'PAKET_USAHA' &&
          paketUsahaOpen ? (
            <PaketUsahaCascadeMenu
              companyOwnerId={companyOwnerId}
              onSelectOption={(selection) => {
                setPaketUsahaOpen(false);
                onSelectPaketUsaha?.(selection);
              }}
              onSelectChild={onSelectChild}
            />
          ) : null
        }
      />
    </div>
  );
};
