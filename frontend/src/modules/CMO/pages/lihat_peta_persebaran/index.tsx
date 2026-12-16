import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { PaymentPacket } from '@/api/client';
import {
  Button,
  CardHeader,
  DataTable,
  Modal,
  type DataTableColumn,
} from '@/components/ui';
import { getActiveCompanyId } from '@/lib/activeCompanyStorage';
import {
  usePaymentPacketDetailQuery,
  usePaymentPacketDistributionQuery,
} from '@/lib/cmoResources';
import { parseLatLngString } from '@/modules/CMO/OutletMapPicker';
import { PaymentPacketDistributionMap } from '@/modules/CMO/PaymentPacketDistributionMap';

interface CmoLihatPetaPersebaranPageProps {
  companyOwnerId?: number | null;
}

function getCompanyOwnerId(
  routeCompanyId: string | undefined,
  companyOwnerId: number | null | undefined
): number | null {
  const parsedRouteCompanyId = Number(routeCompanyId);
  if (
    Number.isSafeInteger(parsedRouteCompanyId) &&
    parsedRouteCompanyId > 0
  ) {
    return parsedRouteCompanyId;
  }
  return companyOwnerId === undefined
    ? getActiveCompanyId()
    : companyOwnerId;
}

export function CmoLihatPetaPersebaranPage({
  companyOwnerId,
}: CmoLihatPetaPersebaranPageProps = {}) {
  const { companyId: routeCompanyId } = useParams();
  const activeCompanyOwnerId = getCompanyOwnerId(
    routeCompanyId,
    companyOwnerId
  );
  const packetsQuery = usePaymentPacketDistributionQuery(
    activeCompanyOwnerId
  );
  const [selectedPacketId, setSelectedPacketId] = useState<number | null>(
    null
  );
  const [detailPacketId, setDetailPacketId] = useState<number | null>(null);
  const [showOtherPlaces, setShowOtherPlaces] = useState(true);
  const packetDetailQuery = usePaymentPacketDetailQuery(detailPacketId);

  const packets = useMemo(
    () => packetsQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [packetsQuery.data]
  );
  const locatedPacketCount = useMemo(
    () =>
      packets.filter((packet) =>
        parseLatLngString(packet.latitude_longitude ?? '')
      ).length,
    [packets]
  );
  const columns = useMemo<DataTableColumn<PaymentPacket>[]>(
    () => [
      {
        key: 'outlet',
        header: 'Outlet',
        render: (packet) => (
          <div className="text-left">
            <span className="block font-semibold text-foreground">
              {packet.name}
            </span>
            <span className="block text-xs text-muted-foreground">
              {packet.default_package?.brand_name ?? 'Tanpa nama brand'}
            </span>
          </div>
        ),
      },
      {
        key: 'address',
        header: 'Alamat',
        render: (packet) => (
          <span className="line-clamp-2 text-xs text-muted-foreground">
            {packet.send_address}
          </span>
        ),
      },
      {
        key: 'payment',
        header: 'Pembayaran',
        render: (packet) => (
          <span className="whitespace-nowrap text-xs">
            {packet.payment_type}
          </span>
        ),
      },
      {
        key: 'actions',
        header: 'Aksi',
        render: (packet) => (
          <Button
            type="button"
            variant="secondary"
            className="h-8 whitespace-nowrap px-2 text-xs"
            aria-label={`Lihat ${packet.name} di peta`}
            disabled={!parseLatLngString(packet.latitude_longitude ?? '')}
            onClick={() => setSelectedPacketId(packet.id)}
          >
            Lihat di peta
          </Button>
        ),
      },
    ],
    []
  );

  useEffect(() => {
    setSelectedPacketId(null);
    setDetailPacketId(null);
  }, [activeCompanyOwnerId]);

  useEffect(() => {
    if (
      packetsQuery.hasNextPage &&
      !packetsQuery.isFetchingNextPage &&
      !packetsQuery.isError
    ) {
      void packetsQuery.fetchNextPage();
    }
  }, [
    packetsQuery.fetchNextPage,
    packetsQuery.hasNextPage,
    packetsQuery.isError,
    packetsQuery.isFetchingNextPage,
  ]);

  const errorMessage =
    packetsQuery.error instanceof Error
      ? packetsQuery.error.message
      : 'Gagal memuat data pembayaran.';
  const detailErrorMessage =
    packetDetailQuery.error instanceof Error
      ? packetDetailQuery.error.message
      : 'Gagal memuat detail pembayaran.';

  return (
    <div className="space-y-5">
      <CardHeader
        eyebrow="CMO / Peta persebaran"
        title="Lihat peta persebaran"
        subtitle="Lokasi outlet berdasarkan data pembayaran."
      />

      {activeCompanyOwnerId === null && (
        <p role="alert" className="text-sm text-destructive">
          Pilih perusahaan untuk melihat data pembayaran.
        </p>
      )}
      {packetsQuery.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      )}

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        <section className="min-w-0 space-y-3">
          <div>
            {`${packets.length} data • ${locatedPacketCount} memiliki koordinat`}
          </div>
          <div>
            <DataTable
              columns={columns}
              data={packets}
              rowKey={(packet) => packet.id}
              stickyHeader
              showSearch={false}
              scrollContainerClassName="max-h-[520px] overflow-auto"
              emptyMessage="Belum ada data pembayaran."
              isLoading={
                packetsQuery.isLoading &&
                activeCompanyOwnerId !== null &&
                packets.length === 0
              }
              loadingMessage="Memuat data pembayaran..."
              emptyTestId="payment-packet-map-empty"
            />
            {packetsQuery.isFetchingNextPage && (
              <p role="status" className="pt-3 text-center text-xs text-muted-foreground">
                Memuat halaman berikutnya...
              </p>
            )}
          </div>
        </section>

        <section className="min-w-0 space-y-3">
          <CardHeader
            title="Peta outlet"
            actions={
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={showOtherPlaces}
                  onChange={(event) =>
                    setShowOtherPlaces(event.target.checked)
                  }
                  aria-label="Tampilkan bangunan dan tempat lain"
                  data-testid="map-show-other-places"
                  className="h-4 w-4 accent-primary"
                />
                <span>Tampilkan bangunan & tempat lain</span>
              </label>
            }
          />
          <div>
            <PaymentPacketDistributionMap
              packets={packets}
              selectedPacketId={selectedPacketId}
              showOtherPlaces={showOtherPlaces}
              onSelectPacket={setSelectedPacketId}
              onOpenPacket={setDetailPacketId}
            />
          </div>
        </section>
      </div>

      <Modal
        isOpen={detailPacketId !== null}
        title={
          packetDetailQuery.data
            ? `Detail outlet — ${packetDetailQuery.data.name}`
            : 'Detail outlet'
        }
        subtitle={
          detailPacketId === null ? undefined : `ID paket pembayaran: ${detailPacketId}`
        }
        testId="distribution-packet-detail-modal"
        onClose={() => setDetailPacketId(null)}
      >
        {packetDetailQuery.isLoading && (
          <p role="status">Memuat detail outlet...</p>
        )}
        {packetDetailQuery.isError && (
          <p role="alert">{detailErrorMessage}</p>
        )}
        {packetDetailQuery.data && (
          <pre
            className="max-h-[60vh] overflow-auto rounded-md bg-muted p-4 text-xs"
            data-testid="distribution-packet-raw-data"
          >
            {JSON.stringify({ data: packetDetailQuery.data }, null, 2)}
          </pre>
        )}
      </Modal>
    </div>
  );
}

export default CmoLihatPetaPersebaranPage;
