import { useEffect, useMemo, useRef, useState } from 'react';
import {
  loadGoogleMapsScript,
  parseLatLngString,
  type GoogleMapsMap,
  type GoogleMapsMarker,
  type GoogleMapsNamespace,
  type GoogleMapsRectangle,
} from '@/modules/CMO/OutletMapPicker';

export interface MarketPotentialMapOutlet {
  id: number;
  name: string;
  address: string;
  rating: number | null;
  latitude_longitude?: string | null;
}

interface MarketPotentialMapProps {
  regionAddress: string;
  outlets: MarketPotentialMapOutlet[];
  onSelectOutlet?: (outletId: number) => void;
}

const DEFAULT_CENTER = { lat: -2.5, lng: 118 };

export function MarketPotentialMap({
  regionAddress,
  outlets,
  onSelectOutlet,
}: MarketPotentialMapProps) {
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
  const boundaryRef = useRef<GoogleMapsRectangle | null>(null);
  const onSelectOutletRef = useRef(onSelectOutlet);
  onSelectOutletRef.current = onSelectOutlet;

  const locatedOutlets = useMemo(
    () =>
      outlets.flatMap((outlet) => {
        const coordinates = parseLatLngString(
          outlet.latitude_longitude ?? ''
        );
        return coordinates ? [{ outlet, coordinates }] : [];
      }),
    [outlets]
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
      const map = new maps.Map(mapContainer, {
        center: DEFAULT_CENTER,
        zoom: 5,
        mapTypeControl: false,
        streetViewControl: false,
      });
      mapInstanceRef.current = map;
      setMapStatus(null);
      setMapReady(true);

      new maps.Geocoder().geocode(
        {
          address: `${regionAddress}, Indonesia`,
          componentRestrictions: { country: 'ID' },
        },
        (results, status) => {
          if (cancelled) {
            return;
          }
          const result = results?.[0];
          const bounds =
            result?.geometry?.bounds ?? result?.geometry?.viewport;
          if (status !== 'OK' || !result) {
            setMapStatus(
              `Google Maps tidak dapat menemukan wilayah ini (${status}).`
            );
            return;
          }
          if (bounds) {
            map.fitBounds(bounds);
            boundaryRef.current = new maps.Rectangle({
              bounds,
              map,
              strokeColor: '#0f766e',
              strokeOpacity: 0.9,
              strokeWeight: 2,
              fillColor: '#14b8a6',
              fillOpacity: 0.08,
            });
            return;
          }
          const location = result.geometry?.location;
          if (location) {
            map.setCenter({ lat: location.lat(), lng: location.lng() });
            map.setZoom(11);
            setMapStatus(
              'Google Maps tidak menyediakan batas wilayah untuk lokasi ini.'
            );
            return;
          }
          setMapStatus('Google Maps tidak menyediakan batas wilayah ini.');
        }
      );
    });

    return () => {
      cancelled = true;
      markersRef.current.forEach((marker) => marker.setMap(null));
      markersRef.current = [];
      boundaryRef.current?.setMap(null);
      boundaryRef.current = null;
      mapInstanceRef.current = null;
      mapsApiRef.current = null;
      setMapReady(false);
    };
  }, [apiKey, regionAddress]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const maps = mapsApiRef.current;
    if (!mapReady || !map || !maps) {
      return;
    }

    markersRef.current.forEach((marker) => marker.setMap(null));
    markersRef.current = locatedOutlets.map(({ outlet, coordinates }) => {
      const marker = new maps.Marker({
        position: coordinates,
        map,
        title: outlet.name,
      });
      marker.addListener('click', () =>
        onSelectOutletRef.current?.(outlet.id)
      );
      return marker;
    });
  }, [locatedOutlets, mapReady]);

  return (
    <div className="space-y-2">
      <div
        ref={mapContainerRef}
        className="h-[360px] min-h-[300px] w-full rounded-lg border border-border bg-muted"
        data-testid="market-potential-map"
        role="application"
        aria-label={`Peta wilayah ${regionAddress}`}
      />
      {mapStatus && (
        <p role="status" className="text-sm text-muted-foreground">
          {mapStatus}
        </p>
      )}
      {!mapStatus && outlets.length === 0 && (
        <p role="status" className="text-sm text-muted-foreground">
          Belum ada pin outlet yang tersedia.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Batas yang ditampilkan mengikuti viewport Google Maps dan bukan batas
        administratif resmi.
      </p>
    </div>
  );
}
