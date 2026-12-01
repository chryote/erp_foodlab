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
  SelectInput,
  SummaryBanner,
  TextInput,
} from '@/components/ui';
import { formatCapitalIdr } from '@/modules/CFO/CapitalCompanyCrudModal';
import { resolvePackageOwnerName } from './PaymentPacketDetailModal';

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
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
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
          Kontrak Kemitraan (#{contract.id})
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
  onUpdateInvoice: (
    invoiceId: number,
    payload: UpdatePaymentPacketInvoicePayload
  ) => Promise<PaymentPacketInvoice | null>;
  onSyncInvoice?: (
    invoiceId: number
  ) => Promise<PaymentPacketInvoice | null>;
  onRequestCreateContract?: (packet: PaymentPacket) => void;
}

const INVOICE_STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'paid', label: 'Paid (Lunas)' },
  { value: 'expired', label: 'Expired' },
  { value: 'failed', label: 'Failed' },
  { value: 'void', label: 'Void' },
  { value: 'cancelled', label: 'Cancelled' },
];

export const PaymentPacketInvoiceModal: React.FC<
  PaymentPacketInvoiceModalProps
> = ({
  packet,
  loading = false,
  onClose,
  onGenerateInvoice,
  onUpdateInvoice,
  onSyncInvoice,
  onRequestCreateContract,
}) => {
  const [activeInvoice, setActiveInvoice] =
    useState<PaymentPacketInvoice | null>(null);
  const [bank, setBank] = useState('');
  const [vaNumber, setVaNumber] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('pending');
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);

  useEffect(() => {
    const latest = packet?.invoices?.[0] ?? null;
    setActiveInvoice(latest);
    setBank(latest?.bank ?? '');
    setVaNumber(latest?.va_number ?? '');
    setPaymentStatus(latest?.payment_status ?? 'pending');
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
    const updated = await onUpdateInvoice(activeInvoice.id, {
      bank: bank.trim() || null,
      va_number: vaNumber.trim() || null,
      payment_status: paymentStatus,
    });
    if (updated) {
      setActiveInvoice(updated);
    }
  };

  const handleSyncInvoiceStatus = async () => {
    if (!activeInvoice || !onSyncInvoice) {
      return;
    }
    const synced = await onSyncInvoice(activeInvoice.id);
    if (synced) {
      setActiveInvoice(synced);
      setBank(synced.bank ?? '');
      setVaNumber(synced.va_number ?? '');
      setPaymentStatus(synced.payment_status);
    }
  };

  const statusBadge = activeInvoice
    ? getInvoiceStatusBadgeProps(activeInvoice.payment_status)
    : null;
  const formattedExpiry = formatInvoiceTimestamp(activeInvoice?.expires_at);
  const formattedPaidAt = formatInvoiceTimestamp(activeInvoice?.paid_at);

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
                  disabled={loading}
                  data-testid="invoice-modal-save-btn"
                  onClick={() => setConfirmSaveOpen(true)}
                >
                  {loading ? 'Menyimpan...' : 'Perbarui Invoice'}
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
                    setBank(created.bank ?? '');
                    setVaNumber(created.va_number ?? '');
                    setPaymentStatus(created.payment_status);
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
              <TextInput
                id="invoice-modal-bank-input"
                label="Bank"
                labelPlacement="left"
                placeholder="Contoh: MANDIRI"
                value={bank}
                onChange={(e) => setBank(e.target.value)}
              />
              <TextInput
                id="invoice-modal-va-input"
                label="Nomor VA"
                labelPlacement="left"
                placeholder="Nomor VA (Midtrans)"
                value={vaNumber}
                onChange={(e) => setVaNumber(e.target.value)}
              />
              <SelectInput
                id="invoice-modal-status-select"
                label="Status"
                labelPlacement="left"
                options={INVOICE_STATUS_OPTIONS}
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value)}
              />
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={confirmSaveOpen}
        nested
        title="Konfirmasi Perbarui Invoice"
        message={`Perbarui invoice "${activeInvoice?.order_id ?? ''}" dengan status "${paymentStatus}"?`}
        confirmLabel="Ya, Perbarui"
        cancelLabel="Batal"
        loading={loading}
        onConfirm={handleConfirmUpdate}
        onCancel={() => setConfirmSaveOpen(false)}
      />
    </>
  );
};
