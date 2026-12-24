import React from 'react';
import type { Company } from '@/api/client';
import { Badge, Button, Modal, SummaryBanner } from '@/components/ui';
import { getActiveCompanyId } from '@/lib/activeCompanyStorage';
import { getApiErrorMessage } from '@/lib/apiErrors';
import { useStakeholdersTotalCapitalQuery } from '@/lib/cfoResources';
import { formatCapitalIdr } from './CapitalCompanyCrudModal';

export interface ModalPerusahaanModalProps {
  isOpen: boolean;
  company: Company | null;
  onClose: () => void;
}

interface ProfitCardConfig {
  key: string;
  title: string;
  description: string;
  testId: string;
}

const PROFIT_RECTANGLES: ProfitCardConfig[] = [
  {
    key: 'laba-tertahan',
    title: 'Laba Tertahan',
    description: 'Placeholder nilai laba tertahan perusahaan.',
    testId: 'modal-perusahaan-laba-tertahan',
  },
  {
    key: 'laba-operasional',
    title: 'Laba (Operasional)',
    description: 'Placeholder nilai laba operasional perusahaan.',
    testId: 'modal-perusahaan-laba-operasional',
  },
];

export const ModalPerusahaanModal: React.FC<ModalPerusahaanModalProps> = ({
  isOpen,
  company,
  onClose,
}) => {
  const activeCompanyId = company?.id ?? getActiveCompanyId();
  const totalCapitalQuery = useStakeholdersTotalCapitalQuery(
    isOpen ? activeCompanyId : null
  );
  const totalCapital = Number(totalCapitalQuery.data ?? 0);
  const formattedTotalCapital = totalCapitalQuery.isLoading
    ? 'Memuat...'
    : formatCapitalIdr(totalCapital);
  const errorMessage = getApiErrorMessage(
    totalCapitalQuery.error,
    'Gagal memuat total modal perusahaan.'
  );

  return (
    <Modal
      isOpen={isOpen}
      title="Modal Perusahaan"
      subtitle={
        company
          ? `Ringkasan modal dan laba untuk ${company.name}`
          : 'Ringkasan modal dan laba perusahaan aktif'
      }
      testId="modal-perusahaan-modal"
      maxWidthClass="max-w-3xl"
      onClose={onClose}
      footer={
        <div
          className="flex w-full flex-wrap items-center justify-between gap-3"
          data-testid="modal-perusahaan-footer"
        >
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Total Kapital
            </span>
            <strong
              className="text-base font-bold text-primary tabular-nums"
              data-testid="modal-perusahaan-footer-total-capital"
            >
              {formattedTotalCapital}
            </strong>
          </div>
          <Button type="button" variant="secondary" onClick={onClose}>
            Tutup
          </Button>
        </div>
      }
    >
      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {errorMessage}
        </div>
      )}

      <SummaryBanner
        label={`Total Kapital ${company?.name ?? 'Perusahaan Aktif'}`}
        value={formattedTotalCapital}
        testId="modal-perusahaan-total-capital-banner"
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {PROFIT_RECTANGLES.map((item) => (
          <div
            key={item.key}
            data-testid={item.testId}
            className="flex min-h-[140px] flex-col justify-between rounded-xl border border-border bg-muted/20 p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-semibold text-foreground">
                {item.title}
              </h3>
              <Badge variant="neutral">Mockup</Badge>
            </div>
            <div className="mt-4">
              <div className="text-xl font-bold tracking-tight text-foreground tabular-nums">
                {formatCapitalIdr(0)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {item.description}
              </p>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
};
