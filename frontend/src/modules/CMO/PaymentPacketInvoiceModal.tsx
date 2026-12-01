import React, { useEffect, useState } from 'react';
import type {
  PaymentPacket,
  PaymentPacketInvoice,
  UpdatePaymentPacketInvoicePayload,
} from '@/api/client';
import {
  Badge,
  Button,
  ConfirmDialog,
  Modal,
  SelectInput,
  SummaryBanner,
  TextInput,
} from '@/components/ui';
import { formatCapitalIdr } from '@/modules/CFO/CapitalCompanyCrudModal';
import { resolvePackageOwnerName } from './PaymentPacketDetailModal';

export interface PaymentPacketInvoiceModalProps {
  packet: PaymentPacket | null;
  loading?: boolean;
  onClose: () => void;
  onGenerateInvoice: (
    paymentPacketId: number
  ) => Promise<PaymentPacketInvoice | null>;
  onUpdateInvoice: (
    invoiceId: number,
    payload: UpdatePaymentPacketInvoicePayload
  ) => Promise<PaymentPacketInvoice | null>;
}

const INVOICE_STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'paid', label: 'Paid (Lunas)' },
  { value: 'expired', label: 'Expired' },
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
              <Button
                type="button"
                disabled={loading}
                data-testid="invoice-modal-save-btn"
                onClick={() => setConfirmSaveOpen(true)}
              >
                {loading ? 'Menyimpan...' : 'Perbarui Invoice'}
              </Button>
            ) : (
              <Button
                type="button"
                disabled={loading}
                data-testid="invoice-modal-generate-btn"
                onClick={async () => {
                  const created = await onGenerateInvoice(packet.id);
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
            menghasilkan tagihan otomatis dari harga paket, bahan baku
            tambahan, dan ongkos kirim.
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                Status Pembayaran
              </span>
              <Badge
                variant={
                  activeInvoice.payment_status === 'paid' ? 'ok' : 'neutral'
                }
                data-testid="invoice-modal-status-badge"
              >
                {activeInvoice.payment_status}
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

            <div className="grid grid-cols-1 gap-3 rounded-xl border border-border p-3">
              <div className="text-xs font-semibold text-foreground">
                Virtual Account &amp; Status (Integrasi Midtrans)
              </div>
              <TextInput
                id="invoice-modal-bank-input"
                label="Bank"
                labelPlacement="left"
                placeholder="Contoh: BCA, BNI, Mandiri"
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
