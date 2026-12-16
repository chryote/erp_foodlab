import React, { useEffect, useState } from 'react';
import type {
  GeneratePaymentPacketInvoicePayload,
  PaymentPacket,
  PaymentPacketContract,
  PaymentPacketInvoice,
  UpdatePaymentPacketInvoicePayload,
} from '@/api/client';
import {
  Badge,
  type BadgeVariant,
  Button,
  ConfirmDialog,
  Modal,
  SummaryBanner,
} from '@/components/ui';
import { formatCapitalIdr } from '@/modules/CFO/CapitalCompanyCrudModal';
import { formatDateValue } from '@/lib/dateFormat';
import {
  resolveLatestPacketInvoice,
  resolvePackageOwnerName,
} from './PaymentPacketDetailModal';
import { copyTextToClipboard } from './copyTextToClipboard';

export function getInvoiceStatusBadgeProps(status: string): {
  variant: BadgeVariant;
  label: string;
} {
  const normalized = status.trim().toLowerCase();
  switch (normalized) {
    case 'paid':
      return { variant: 'ok', label: 'Paid (Lunas)' };
    case 'expired':
      return { variant: 'err', label: 'Expired' };
    case 'failed':
      return { variant: 'err', label: 'Failed' };
    case 'void':
    case 'cancelled':
      return { variant: 'err', label: 'Cancelled' };
    default:
      return { variant: 'warn', label: 'Pending' };
  }
}

export function formatInvoiceTimestamp(
  iso: string | null | undefined
): string | null {
  if (!iso) {
    return null;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return formatDateValue(iso);
}

export function parseMandiriVaDisplay(
  vaNumber: string | null | undefined
): { billerCode: string | null; billKey: string | null } {
  const raw = (vaNumber ?? '').trim();
  if (!raw) {
    return { billerCode: null, billKey: null };
  }
  const parts = raw.split(/\s*-\s*/);
  if (parts.length === 2 && parts[0] && parts[1]) {
    return { billerCode: parts[0].trim(), billKey: parts[1].trim() };
  }
  return { billerCode: null, billKey: raw };
}

export function formatVaNumberDisplay(
  vaNumber: string | null | undefined
): string {
  const raw = (vaNumber ?? '').trim();
  if (!raw) {
    return '';
  }
  return raw.replace(/\s*-\s*/g, '');
}

export const ContractSigningLinkCard: React.FC<{
  contract: PaymentPacketContract;
  testId?: string;
}> = ({ contract, testId = 'contract-signing-link-card' }) => {
  const [copied, setCopied] = useState(false);

  const signingPath = contract.signing_path;
  const fullUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}${signingPath}`
      : signingPath;
  const signedAtLabel = formatInvoiceTimestamp(contract.signed_at);

  const handleCopy = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullUrl);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  return (
    <div
      data-testid={testId}
      className="flex flex-col gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-foreground">
          Kontrak Kemitraan ({contract.contract_code || `#${contract.id}`})
        </span>
        <Badge
          variant={contract.is_signed ? 'ok' : 'warn'}
          data-testid={`${testId}-status`}
        >
          {contract.is_signed ? 'Sudah Ditandatangani' : 'Menunggu Tanda Tangan'}
        </Badge>
      </div>

      <div className="flex items-center gap-2">
        <input
          type="text"
          readOnly
          value={fullUrl}
          aria-label="Link Tanda Tangan Kontrak"
          data-testid={`${testId}-url`}
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono text-[11px] text-foreground"
        />
        <Button
          type="button"
          variant="secondary"
          className="h-7 shrink-0 px-2.5 text-[11px]"
          data-testid={`${testId}-copy-btn`}
          onClick={handleCopy}
        >
          {copied ? 'Tersalin' : 'Salin Link'}
        </Button>
        <a
          href={signingPath}
          target="_blank"
          rel="noopener noreferrer"
          data-testid={`${testId}-open-link`}
          className="inline-flex h-7 shrink-0 items-center rounded-lg bg-primary px-2.5 text-[11px] font-medium text-primary-foreground hover:opacity-90"
        >
          Buka Kontrak
        </a>
      </div>

      {contract.is_signed && signedAtLabel && (
        <div className="text-[11px] text-emerald-700">
          Ditandatangani pada: <strong>{signedAtLabel}</strong>
        </div>
      )}
    </div>
  );
};

export interface PaymentPacketInvoiceModalProps {
  packet: PaymentPacket | null;
  loading?: boolean;
  onClose: () => void;
  onGenerateInvoice: (
    paymentPacketId: number,
    payload?: GeneratePaymentPacketInvoicePayload
  ) => Promise<PaymentPacketInvoice | null>;
  onUpdateInvoice?: (
    invoiceId: number,
    payload: UpdatePaymentPacketInvoicePayload
  ) => Promise<PaymentPacketInvoice | null>;
  onSyncInvoice?: (
    invoiceId: number
  ) => Promise<PaymentPacketInvoice | null>;
  onRequestCreateContract?: (packet: PaymentPacket) => void;
}

export const PaymentPacketInvoiceModal: React.FC<
  PaymentPacketInvoiceModalProps
> = ({
  packet,
  loading = false,
  onClose,
  onGenerateInvoice,
  onSyncInvoice,
  onRequestCreateContract,
}) => {
  const [activeInvoice, setActiveInvoice] =
    useState<PaymentPacketInvoice | null>(null);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [copiedInvoiceField, setCopiedInvoiceField] = useState<
    'bank' | 'va' | null
  >(null);
  const [copyError, setCopyError] = useState<string | null>(null);

  useEffect(() => {
    const latest = resolveLatestPacketInvoice(packet);
    setActiveInvoice((prev) => {
      if (
        prev &&
        packet &&
        prev.payment_packet_id === packet.id &&
        (!latest || prev.id > latest.id)
      ) {
        return prev;
      }
      return latest;
    });
    setConfirmSaveOpen(false);
  }, [packet]);

  if (!packet) {
    return null;
  }

  const vendorOrCompanyName = resolvePackageOwnerName(packet);
  const packageName =
    packet.default_package?.packet?.name ??
    activeInvoice?.default_package_name ??
    packet.default_package?.brand_name ??
    '-';

  const handleConfirmUpdate = async () => {
    if (!activeInvoice) {
      return;
    }
    setConfirmSaveOpen(false);
    const regenerated = await onGenerateInvoice(packet.id, {
      bank: 'mandiri',
      use_midtrans: true,
      force_regenerate: true,
    });
    if (regenerated) {
      setActiveInvoice(regenerated);
    }
  };

  const handleSyncInvoiceStatus = async () => {
    if (!activeInvoice || !onSyncInvoice) {
      return;
    }
    const synced = await onSyncInvoice(activeInvoice.id);
    if (synced) {
      setActiveInvoice(synced);
    }
  };

  const handleCopyInvoiceField = async (
    field: 'bank' | 'va',
    text: string
  ) => {
    const copied = await copyTextToClipboard(text);
    if (copied) {
      setCopiedInvoiceField(field);
      setCopyError(null);
      window.setTimeout(() => setCopiedInvoiceField(null), 2000);
    } else {
      setCopyError(`Gagal menyalin ${field === 'bank' ? 'bank' : 'VA'}.`);
    }
  };

  const statusBadge = activeInvoice
    ? getInvoiceStatusBadgeProps(activeInvoice.payment_status)
    : null;
  const formattedExpiry = formatInvoiceTimestamp(activeInvoice?.expires_at);
  const formattedPaidAt = formatInvoiceTimestamp(activeInvoice?.paid_at);
  const formattedVaNumber = formatVaNumberDisplay(activeInvoice?.va_number);
  const mandiriVaParts = parseMandiriVaDisplay(activeInvoice?.va_number);

  return (
    <>
      <Modal
        isOpen={packet !== null}
        title={`Invoice Paket Usaha — ${packet.name}`}
        subtitle={
          activeInvoice
            ? `Order ID: ${activeInvoice.order_id}`
            : 'Invoice belum dibuat untuk paket pembayaran ini'
        }
        testId="payment-packet-invoice-modal"
        maxWidthClass="max-w-xl"
        onClose={onClose}
        footer={
          <>
            {activeInvoice ? (
              <>
                {onSyncInvoice && (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={loading}
                    data-testid="invoice-modal-check-status-btn"
                    onClick={handleSyncInvoiceStatus}
                  >
                    {loading ? 'Memeriksa...' : 'Cek Status Pembayaran'}
                  </Button>
                )}
                <Button
                  type="button"
                  disabled={loading || activeInvoice.payment_status === 'paid'}
                  title={
                    activeInvoice.payment_status === 'paid'
                      ? 'Invoice sudah lunas'
                      : undefined
                  }
                  data-testid="invoice-modal-save-btn"
                  onClick={() => setConfirmSaveOpen(true)}
                >
                  {loading ? 'Memperbarui...' : 'Perbarui Invoice'}
                </Button>
              </>
            ) : (
              <Button
                type="button"
                disabled={loading}
                data-testid="invoice-modal-generate-btn"
                onClick={async () => {
                  const created = await onGenerateInvoice(packet.id, {
                    bank: 'mandiri',
                    use_midtrans: true,
                  });
                  if (created) {
                    setActiveInvoice(created);
                  }
                }}
              >
                {loading ? 'Membuat...' : 'Buat Invoice'}
              </Button>
            )}
            <Button type="button" variant="secondary" onClick={onClose}>
              Tutup
            </Button>
          </>
        }
      >
        {!activeInvoice ? (
          <div className="rounded-xl border border-border bg-muted/20 p-4 text-sm text-muted-foreground">
            Belum ada invoice yang tercatat untuk transaksi ini. Klik{' '}
            <strong className="text-foreground">Buat Invoice</strong> untuk
            menghasilkan tagihan &amp; Virtual Account Mandiri (berlaku 10
            menit).
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                Status Pembayaran
              </span>
              <Badge
                variant={statusBadge?.variant ?? 'neutral'}
                data-testid="invoice-modal-status-badge"
              >
                {statusBadge?.label ?? activeInvoice.payment_status}
              </Badge>
            </div>

            <div className="divide-y divide-border rounded-xl border border-border bg-muted/20 text-xs">
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-muted-foreground">
                  Vendor / Perusahaan
                </span>
                <strong className="text-foreground">
                  {vendorOrCompanyName}
                </strong>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-muted-foreground">Nama Paket</span>
                <strong className="text-foreground">{packageName}</strong>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-muted-foreground">Harga Paket</span>
                <span>
                  {formatCapitalIdr(
                    Number(activeInvoice.default_package_price ?? 0)
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-muted-foreground">
                  Harga Bahan Baku Tambahan
                </span>
                <span>
                  {formatCapitalIdr(
                    Number(activeInvoice.additional_items_total ?? 0)
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-muted-foreground">Ongkos Kirim</span>
                <span>
                  {formatCapitalIdr(
                    Number(activeInvoice.expedition_delivery_fee ?? 0)
                  )}
                </span>
              </div>
            </div>

            <SummaryBanner
              label="Total Tagihan"
              value={formatCapitalIdr(Number(activeInvoice.gross_amount ?? 0))}
              testId="invoice-modal-gross-amount"
            />

            {(activeInvoice.contract ?? packet.contract) ? (
              <ContractSigningLinkCard
                contract={(activeInvoice.contract ?? packet.contract)!}
                testId="invoice-modal-contract-link"
              />
            ) : (
              !packet.is_reorder &&
              activeInvoice.payment_status === 'paid' &&
              onRequestCreateContract && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 px-3.5 py-2.5 text-xs">
                  <span className="text-muted-foreground">
                    Invoice sudah lunas, Surat Kontrak belum dibuat.
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={loading}
                    className="h-7 shrink-0 px-2.5 text-xs"
                    data-testid="invoice-modal-create-contract-btn"
                    onClick={() => onRequestCreateContract(packet)}
                  >
                    Buat Surat Kontrak
                  </Button>
                </div>
              )
            )}

            <div className="grid grid-cols-1 gap-3 rounded-xl border border-border p-3">
              <div className="text-xs font-semibold text-foreground">
                Virtual Account &amp; Status (Mandiri Midtrans)
              </div>
              {(formattedExpiry || formattedPaidAt) && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  {formattedExpiry && (
                    <span>Batas Waktu: {formattedExpiry}</span>
                  )}
                  {formattedPaidAt && (
                    <span className="font-medium text-emerald-600">
                      Lunas: {formattedPaidAt}
                    </span>
                  )}
                </div>
              )}
              <div className="divide-y divide-border/70 rounded-lg border border-border/80 bg-muted/20 px-3 text-sm">
                <div className="flex items-center justify-between gap-4 py-2">
                  <span className="text-muted-foreground">Bank</span>
                  <div className="flex items-center gap-2">
                    <span
                      className="font-medium text-foreground"
                      data-testid="invoice-modal-bank"
                    >
                      {activeInvoice.bank?.trim() || '-'}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-7 px-2.5 text-[11px]"
                      data-testid="invoice-modal-bank-copy-btn"
                      onClick={() =>
                        void handleCopyInvoiceField(
                          'bank',
                          activeInvoice.bank?.trim() || 'Mandiri'
                        )
                      }
                    >
                      {copiedInvoiceField === 'bank'
                        ? 'Bank Tersalin'
                        : 'Salin Bank'}
                    </Button>
                  </div>
                </div>
                <div className="flex items-start justify-between gap-4 py-2">
                  <span className="text-muted-foreground">Nomor VA</span>
                  <div className="flex flex-col items-end gap-1 text-right">
                    <div
                      className="font-mono font-semibold text-foreground"
                      data-testid="invoice-modal-va-number"
                    >
                      {formattedVaNumber || '-'}
                    </div>
                    {mandiriVaParts.billerCode && mandiriVaParts.billKey && (
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        Kode Perusahaan: {mandiriVaParts.billerCode} &bull; Kode
                        Bayar: {mandiriVaParts.billKey}
                      </div>
                    )}
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-7 px-2.5 text-[11px]"
                      data-testid="invoice-modal-va-copy-btn"
                      disabled={!formattedVaNumber}
                      onClick={() => {
                        if (formattedVaNumber) {
                          void handleCopyInvoiceField('va', formattedVaNumber);
                        }
                      }}
                    >
                      {copiedInvoiceField === 'va'
                        ? 'VA Tersalin'
                        : 'Salin VA'}
                    </Button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4 py-2">
                  <span className="text-muted-foreground">Status</span>
                  <Badge
                    variant={statusBadge?.variant ?? 'neutral'}
                    data-testid="invoice-modal-status"
                  >
                    {statusBadge?.label ?? activeInvoice.payment_status}
                  </Badge>
                </div>
              </div>
            </div>
            {copyError && (
              <p role="alert" className="text-xs text-destructive">
                {copyError}
              </p>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={confirmSaveOpen}
        nested
        title="Konfirmasi Perbarui Invoice"
        message={`Perbarui invoice "${activeInvoice?.order_id ?? ''}" dan buat ulang Virtual Account Mandiri baru melalui Midtrans?`}
        confirmLabel="Ya, Perbarui"
        cancelLabel="Batal"
        loading={loading}
        onConfirm={handleConfirmUpdate}
        onCancel={() => setConfirmSaveOpen(false)}
      />
    </>
  );
};
