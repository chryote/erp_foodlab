import { useEffect, useMemo, useRef, useState } from 'react';
import type { PaymentPacket } from '@/api/client';
import {
  loadGoogleMapsScript,
  parseLatLngString,
  type GoogleMapsMap,
  type GoogleMapsMarker,
  type GoogleMapsNamespace,
} from '@/modules/CMO/OutletMapPicker';

interface PaymentPacketDistributionMapProps {
  packets: PaymentPacket[];
  selectedPacketId: number | null;
  showOtherPlaces: boolean;
  onSelectPacket: (packetId: number) => void;
  onOpenPacket: (packetId: number) => void;
}

const DEFAULT_CENTER = { lat: -2.5, lng: 118 };
const HIDE_OTHER_PLACES_STYLES = [
  {
    featureType: 'poi',
    elementType: 'all',
    stylers: [{ visibility: 'off' }],
  },
  {
    featureType: 'landscape.man_made',
    elementType: 'all',
    stylers: [{ visibility: 'off' }],
  },
];

export function PaymentPacketDistributionMap({
  packets,
  selectedPacketId,
  showOtherPlaces,
  onSelectPacket,
  onOpenPacket,
}: PaymentPacketDistributionMapProps) {
  const apiKey = (
    import.meta.env.VITE_GOOGLE_MAP_API_KEY ||
    import.meta.env.VITE_DEMO_GOOGLE_MAP_API_KEY ||
    ''
  ).trim();
  const [mapStatus, setMapStatus] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<GoogleMapsMap | null>(null);
  const mapsApiRef = useRef<GoogleMapsNamespace | null>(null);
  const markersRef = useRef<GoogleMapsMarker[]>([]);
  const onSelectPacketRef = useRef(onSelectPacket);
  const onOpenPacketRef = useRef(onOpenPacket);
  onSelectPacketRef.current = onSelectPacket;
  onOpenPacketRef.current = onOpenPacket;

  const openPacketFromMarker = async (packetId: number) => {
    const mapContainer = mapContainerRef.current;
    const fullscreenElement = document.fullscreenElement;
    const mapIsFullscreen =
      mapContainer !== null &&
      fullscreenElement != null &&
      (fullscreenElement === mapContainer ||
        mapContainer.contains(fullscreenElement) ||
        fullscreenElement.contains(mapContainer));

    onSelectPacketRef.current(packetId);
    if (mapIsFullscreen) {
      try {
        await document.exitFullscreen();
      } catch (error) {
        setMapStatus(
          error instanceof Error
            ? `Tidak dapat keluar dari mode layar penuh: ${error.message}`
            : 'Tidak dapat keluar dari mode layar penuh.'
        );
        return;
      }
    }

    onOpenPacketRef.current(packetId);
  };

  const locatedPackets = useMemo(
    () =>
      packets.flatMap((packet) => {
        const coordinates = parseLatLngString(packet.latitude_longitude ?? '');
        return coordinates ? [{ packet, coordinates }] : [];
      }),
    [packets]
  );

  useEffect(() => {
    const mapContainer = mapContainerRef.current;
    if (!mapContainer) {
      return;
    }

    let cancelled = false;
    void loadGoogleMapsScript(apiKey).then((maps) => {
      if (cancelled) {
        return;
      }
      if (!maps) {
        setMapStatus(
          apiKey
            ? 'Peta Google Maps tidak dapat dimuat. Periksa konfigurasi API key.'
            : 'Google Maps API key belum dikonfigurasi.'
        );
        return;
      }

      mapsApiRef.current = maps;
      mapInstanceRef.current = new maps.Map(mapContainer, {
        center: locatedPackets[0]?.coordinates ?? DEFAULT_CENTER,
        zoom: 5,
        mapTypeControl: false,
        streetViewControl: false,
        gestureHandling: 'greedy',
      });
      setMapStatus(null);
      setMapReady(true);
    });

    return () => {
      cancelled = true;
      markersRef.current.forEach((marker) => marker.setMap(null));
      markersRef.current = [];
      mapInstanceRef.current = null;
      mapsApiRef.current = null;
      setMapReady(false);
    };
  }, [apiKey]);

  useEffect(() => {
    if (!mapReady) {
      return;
    }
    mapInstanceRef.current?.setOptions({
      styles: showOtherPlaces ? [] : HIDE_OTHER_PLACES_STYLES,
    });
  }, [mapReady, showOtherPlaces]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const maps = mapsApiRef.current;
    if (!mapReady || !map || !maps) {
      return;
    }

    markersRef.current.forEach((marker) => marker.setMap(null));
    const bounds = new maps.LatLngBounds();
    markersRef.current = locatedPackets.map(({ packet, coordinates }) => {
      bounds.extend(coordinates);
      const marker = new maps.Marker({
        position: coordinates,
        map,
        title: packet.name,
      });
      marker.addListener('click', () => {
        void openPacketFromMarker(packet.id);
      });
      return marker;
    });

    if (locatedPackets.length === 1) {
      map.setCenter(locatedPackets[0].coordinates);
      map.setZoom(14);
    } else if (locatedPackets.length > 1) {
      map.fitBounds(bounds);
    }
  }, [locatedPackets, mapReady]);

  useEffect(() => {
    if (!mapReady || selectedPacketId === null) {
      return;
    }
    const selectedPacket = locatedPackets.find(
      ({ packet }) => packet.id === selectedPacketId
    );
    if (selectedPacket) {
      mapInstanceRef.current?.setCenter(selectedPacket.coordinates);
      mapInstanceRef.current?.setZoom(14);
    }
  }, [locatedPackets, mapReady, selectedPacketId]);

  return (
    <div className="space-y-2">
      <div
        ref={mapContainerRef}
        className="h-[420px] min-h-[320px] w-full rounded-lg bg-muted"
        data-testid="payment-packet-map"
        role="application"
        aria-label="Peta persebaran outlet"
      />
      {mapStatus && (
        <p role="status" className="text-sm text-muted-foreground">
          {mapStatus}
        </p>
      )}
      {!mapStatus && locatedPackets.length === 0 && (
        <p role="status" className="text-sm text-muted-foreground">
          Belum ada pembayaran dengan koordinat outlet.
        </p>
      )}
    </div>
  );
}
