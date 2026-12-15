import React from 'react';
import type { PaymentPacket, PaymentPacketInvoice } from '@/api/client';
import { Badge, Button, Modal } from '@/components/ui';
import { formatCapitalIdr } from '@/modules/CFO/CapitalCompanyCrudModal';
import { ContractSigningLinkCard } from './PaymentPacketInvoiceModal';

export interface PaymentPacketDetailModalProps {
  packet: PaymentPacket | null;
  loading?: boolean;
  onClose: () => void;
  onOpenInvoice?: (packet: PaymentPacket) => void;
  onRequestCreateContract?: (packet: PaymentPacket) => void;
}

export function resolvePackageOwnerName(packet: PaymentPacket): string {
  const dp = packet.default_package;
  if (!dp) {
    return '-';
  }
  if (dp.company_id != null) {
    return dp.company?.name ?? `Perusahaan #${dp.company_id}`;
  }
  if (dp.packet_vendor_id != null) {
    return dp.packet_vendor?.name ?? `Vendor #${dp.packet_vendor_id}`;
  }
  return '-';
}

export function resolveLatestPacketInvoice(
  packet: Pick<PaymentPacket, 'invoices'> | null | undefined
): PaymentPacketInvoice | null {
  const list = packet?.invoices ?? [];
  if (list.length === 0) {
    return null;
  }
  return list.reduce((latest, current) => {
    if (current.payment_status === 'paid' && latest.payment_status !== 'paid') {
      return current;
    }
    if (latest.payment_status === 'paid' && current.payment_status !== 'paid') {
      return latest;
    }
    return current.id > latest.id ? current : latest;
  });
}

export const PaymentPacketDetailModal: React.FC<
  PaymentPacketDetailModalProps
> = ({
  packet,
  loading = false,
  onClose,
  onOpenInvoice,
  onRequestCreateContract,
}) => {
  if (!packet) {
    return null;
  }

  const defaultItems = (packet.items ?? []).filter((line) => !line.is_addition);
  const additionalItems = (packet.items ?? []).filter(
    (line) => line.is_addition
  );
  const reorderItems = packet.is_reorder ? (packet.items ?? []) : [];
  const reorderTotalWeight = Math.round(
    reorderItems.reduce(
      (sum, line) =>
        sum + Number(line.quantity ?? 0) * Number(line.item?.weight ?? 0),
      0
    ) * 100
  ) / 100;
  const latestInvoice = resolveLatestPacketInvoice(packet);

  return (
    <Modal
      isOpen={packet !== null}
      title={`Detail Paket Usaha — ${packet.name}`}
      subtitle={`${packet.default_package?.brand_name ?? '-'} • ${packet.payment_type}`}
      testId="payment-packet-detail-modal"
      maxWidthClass="max-w-3xl"
      onClose={onClose}
      footer={
        <>
          {onOpenInvoice && (
            <Button
              type="button"
              variant="secondary"
              data-testid="detail-modal-open-invoice-btn"
              onClick={() => {
                onClose();
                onOpenInvoice(packet);
              }}
            >
              Lihat Invoice
            </Button>
          )}
          <Button type="button" onClick={onClose}>
            Tutup
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
        <div className="space-y-1.5 rounded-xl border border-border bg-muted/20 p-3">
          <div className="font-semibold text-foreground">
            Informasi Pelanggan
          </div>
          <div>
            <span className="text-muted-foreground">NIK:</span>{' '}
            <strong>{packet.nik}</strong>
          </div>
          <div>
            <span className="text-muted-foreground">Nama:</span>{' '}
            <strong>{packet.name}</strong>
          </div>
          <div>
            <span className="text-muted-foreground">Jenis Kelamin:</span>{' '}
            <span>{packet.jenis_kelamin}</span>
          </div>
          <div>
            <span className="text-muted-foreground">Email:</span>{' '}
            <span>{packet.email || '-'}</span>
          </div>
          <div>
            <span className="text-muted-foreground">No. Seluler:</span>{' '}
            <span>{packet.phone_number}</span>
          </div>
          <div>
            <span className="text-muted-foreground">No. WA:</span>{' '}
            <span>{packet.wa_number || '-'}</span>
          </div>
        </div>

        <div className="space-y-1.5 rounded-xl border border-border bg-muted/20 p-3">
          <div className="font-semibold text-foreground">
            Paket &amp; Ekspedisi
          </div>
          <div>
            <span className="text-muted-foreground">Brand:</span>{' '}
            <strong>{packet.default_package?.brand_name ?? '-'}</strong>
          </div>
          <div>
            <span className="text-muted-foreground">Nama Paket:</span>{' '}
            <strong>
              {packet.default_package?.packet?.name ??
                `Paket #${packet.default_package_id}`}
            </strong>
          </div>
          <div>
            <span className="text-muted-foreground">Vendor / Perusahaan:</span>{' '}
            <span>{resolvePackageOwnerName(packet)}</span>
          </div>
          <div>
            <span className="text-muted-foreground">Harga Paket:</span>{' '}
            <strong>
              {packet.is_reorder
                ? `${formatCapitalIdr(0)} (Reorder)`
                : formatCapitalIdr(Number(packet.default_package?.price ?? 0))}
            </strong>
          </div>
          <div>
            <span className="text-muted-foreground">
              {packet.is_reorder ? 'Berat Item Reorder:' : 'Berat Paket:'}
            </span>{' '}
            <span>
              {(packet.is_reorder
                ? reorderTotalWeight
                : Number(packet.default_package?.weight ?? 0)
              ).toLocaleString('id-ID', { maximumFractionDigits: 2 })}{' '}
              kg
            </span>
          </div>
          <div>
            <span className="text-muted-foreground">Jenis Pembayaran:</span>{' '}
            <Badge variant="ok">{packet.payment_type}</Badge>
          </div>
          <div>
            <span className="text-muted-foreground">Ekspedisi:</span>{' '}
            <span>
              {packet.expedition
                ? `${packet.expedition.name} (${formatCapitalIdr(
                    Number(
                      latestInvoice?.expedition_delivery_fee ??
                        packet.resolved_delivery_fee ??
                        packet.expedition.delivery_fee ??
                        0
                    )
                  )})`
                : 'Belum dipilih'}
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-1.5 rounded-xl border border-border bg-muted/20 p-3 text-xs">
        <div className="font-semibold text-foreground">
          Alamat Pengiriman &amp; Lokasi Gerai
        </div>
        <div>
          <span className="text-muted-foreground">Alamat Gerai:</span>{' '}
          <span>{packet.outlet_address || '-'}</span>
        </div>
        <div>
          <span className="text-muted-foreground">Alamat Kirim:</span>{' '}
          <span>{packet.send_address}</span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div>
            <span className="text-muted-foreground">Provinsi:</span>{' '}
            <div>{packet.provinsi?.name ?? '-'}</div>
          </div>
          <div>
            <span className="text-muted-foreground">Kab/Kota:</span>{' '}
            <div>{packet.kabupaten_kota?.name ?? '-'}</div>
          </div>
          <div>
            <span className="text-muted-foreground">Kecamatan:</span>{' '}
            <div>{packet.kecamatan?.name ?? '-'}</div>
          </div>
          <div>
            <span className="text-muted-foreground">Kelurahan:</span>{' '}
            <div>{packet.kelurahan?.name ?? '-'}</div>
          </div>
        </div>
        <div>
          <span className="text-muted-foreground">Koordinat Gerai:</span>{' '}
          <code>{packet.latitude_longitude || '-'}</code>
        </div>
      </div>

      {packet.is_reorder ? (
        <div className="space-y-2 rounded-xl border border-border p-3 text-xs">
          <div className="font-semibold text-foreground">
            Item Reorder ({reorderItems.length})
          </div>
          {reorderItems.length === 0 ? (
            <p className="text-muted-foreground">Belum ada item reorder.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="border-b border-border text-muted-foreground">
                  <tr>
                    <th className="py-1.5 pr-3">Item</th>
                    <th className="py-1.5 pr-3">Qty</th>
                    <th className="py-1.5 pr-3">Harga</th>
                    <th className="py-1.5">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {reorderItems.map((line) => (
                    <tr key={line.id}>
                      <td className="py-1.5 pr-3 font-medium">
                        {line.item?.name ?? `Item #${line.item_id}`}
                      </td>
                      <td className="py-1.5 pr-3">{line.quantity}</td>
                      <td className="py-1.5 pr-3">
                        {formatCapitalIdr(Number(line.price))}
                      </td>
                      <td className="py-1.5 font-medium">
                        {formatCapitalIdr(Number(line.total))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="space-y-2 rounded-xl border border-border p-3 text-xs">
            <div className="font-semibold text-foreground">
              Bahan Baku Paket Default ({defaultItems.length})
            </div>
            {defaultItems.length === 0 ? (
              <p className="text-muted-foreground">Belum ada item paket default.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="border-b border-border text-muted-foreground">
                    <tr>
                      <th className="py-1.5 pr-3">Item</th>
                      <th className="py-1.5 pr-3">Qty</th>
                      <th className="py-1.5 pr-3">Harga</th>
                      <th className="py-1.5">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {defaultItems.map((line) => (
                      <tr key={line.id}>
                        <td className="py-1.5 pr-3 font-medium">
                          {line.item?.name ?? `Item #${line.item_id}`}
                        </td>
                        <td className="py-1.5 pr-3">{line.quantity}</td>
                        <td className="py-1.5 pr-3">
                          {formatCapitalIdr(Number(line.price))}
                        </td>
                        <td className="py-1.5 font-medium">
                          {formatCapitalIdr(Number(line.total))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-xl border border-border p-3 text-xs">
            <div className="font-semibold text-foreground">
              Bahan Baku Tambahan ({additionalItems.length})
            </div>
            {additionalItems.length === 0 ? (
              <p className="text-muted-foreground">
                Tidak ada bahan baku tambahan.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="border-b border-border text-muted-foreground">
                    <tr>
                      <th className="py-1.5 pr-3">Item</th>
                      <th className="py-1.5 pr-3">Qty</th>
                      <th className="py-1.5 pr-3">Harga</th>
                      <th className="py-1.5">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {additionalItems.map((line) => (
                      <tr key={line.id}>
                        <td className="py-1.5 pr-3 font-medium">
                          {line.item?.name ?? `Item #${line.item_id}`}
                        </td>
                        <td className="py-1.5 pr-3">{line.quantity}</td>
                        <td className="py-1.5 pr-3">
                          {formatCapitalIdr(Number(line.price))}
                        </td>
                        <td className="py-1.5 font-medium">
                          {formatCapitalIdr(Number(line.total))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {latestInvoice && (
        <div className="flex items-center justify-between rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-2.5 text-xs">
          <div>
            <span className="text-muted-foreground">Invoice Terbaru:</span>{' '}
            <strong>{latestInvoice.order_id}</strong>
          </div>
          <div className="flex items-center gap-2">
            <Badge
              variant={
                latestInvoice.payment_status === 'paid' ? 'ok' : 'neutral'
              }
            >
              {latestInvoice.payment_status}
            </Badge>
            <strong className="text-primary">
              {formatCapitalIdr(Number(latestInvoice.gross_amount))}
            </strong>
          </div>
        </div>
      )}

      {packet.contract ? (
        <div className="mt-3">
          <ContractSigningLinkCard
            contract={packet.contract}
            testId="detail-modal-contract-link"
          />
        </div>
      ) : (
        !packet.is_reorder &&
        latestInvoice?.payment_status === 'paid' &&
        onRequestCreateContract && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 px-3.5 py-2.5 text-xs">
            <span className="text-muted-foreground">
              Invoice sudah lunas, Surat Kontrak belum dibuat.
            </span>
            <Button
              type="button"
              variant="secondary"
              disabled={loading}
              className="h-7 shrink-0 px-2.5 text-xs"
              data-testid="detail-modal-create-contract-btn"
              onClick={() => onRequestCreateContract(packet)}
            >
              Buat Surat Kontrak
            </Button>
          </div>
        )
      )}
    </Modal>
  );
};
