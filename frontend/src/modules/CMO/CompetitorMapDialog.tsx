import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, Star } from 'lucide-react';
import { Modal } from '@/components/ui';
import {
  loadGoogleMapsScript,
  type GoogleMapsMap,
  type GoogleMapsMarker,
  type GoogleMapsNamespace,
} from '@/modules/CMO/OutletMapPicker';
import type { CompetitorPlace } from './competitorAnalysisUtils';

interface CompetitorMapDialogProps {
  isOpen: boolean;
  competitorName: string;
  locationPath: string[];
  places: CompetitorPlace[];
  onClose: () => void;
}

const INDONESIA_CENTER = { lat: -2.5, lng: 118 };

function formatNumber(value: number): string {
  return value.toLocaleString('id-ID', { maximumFractionDigits: 0 });
}

function formatRating(rating: number | null): string {
  return rating === null ? 'Belum ada rating' : rating.toLocaleString('id-ID');
}

function sortedByRating(places: CompetitorPlace[]): CompetitorPlace[] {
  return [...places].sort((first, second) => {
    const ratingDifference = (second.rating ?? -1) - (first.rating ?? -1);
    if (ratingDifference !== 0) {
      return ratingDifference;
    }

    const reviewDifference =
      (second.userRatingsTotal ?? -1) - (first.userRatingsTotal ?? -1);
    if (reviewDifference !== 0) {
      return reviewDifference;
    }
    return first.name.localeCompare(second.name, 'id-ID');
  });
}

export function CompetitorMapDialog({
  isOpen,
  competitorName,
  locationPath,
  places,
  onClose,
}: CompetitorMapDialogProps) {
  const apiKey = (
    import.meta.env.VITE_GOOGLE_MAP_API_KEY ||
    import.meta.env.VITE_DEMO_GOOGLE_MAP_API_KEY ||
    ''
  ).trim();
  const sortedPlaces = useMemo(() => sortedByRating(places), [places]);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [mapStatus, setMapStatus] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<GoogleMapsMap | null>(null);
  const mapsApiRef = useRef<GoogleMapsNamespace | null>(null);
  const markersRef = useRef<Map<string, GoogleMapsMarker>>(new Map());

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const container = mapContainerRef.current;
    if (!container) {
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
      mapInstanceRef.current = new maps.Map(container, {
        center: INDONESIA_CENTER,
        zoom: 5,
        mapTypeControl: true,
        streetViewControl: false,
      });
      setMapStatus(null);
      setMapReady(true);
    });

    return () => {
      cancelled = true;
      markersRef.current.forEach((marker) => marker.setMap(null));
      markersRef.current.clear();
      mapInstanceRef.current = null;
      mapsApiRef.current = null;
      setMapReady(false);
    };
  }, [apiKey, isOpen]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const maps = mapsApiRef.current;
    if (!mapReady || !map || !maps) {
      return;
    }

    markersRef.current.forEach((marker) => marker.setMap(null));
    markersRef.current.clear();
    const bounds = new maps.LatLngBounds();
    let markerCount = 0;

    sortedPlaces.forEach((place) => {
      if (!place.coordinates) {
        return;
      }
      const position = place.coordinates;
      bounds.extend(position);
      const marker = new maps.Marker({
        position,
        map,
        title: place.name,
      });
      marker.addListener('click', () => setSelectedPlaceId(place.id));
      markersRef.current.set(place.id, marker);
      markerCount += 1;
    });

    if (markerCount === 1) {
      const firstPlace = sortedPlaces.find((place) => place.coordinates);
      if (firstPlace?.coordinates) {
        map.setCenter(firstPlace.coordinates);
        map.setZoom(15);
      }
    } else if (markerCount > 1) {
      map.fitBounds(bounds);
    }

    return () => {
      markersRef.current.forEach((marker) => marker.setMap(null));
      markersRef.current.clear();
    };
  }, [mapReady, sortedPlaces]);

  useEffect(() => {
    if (!selectedPlaceId) {
      return;
    }
    const place = sortedPlaces.find((item) => item.id === selectedPlaceId);
    if (place?.coordinates) {
      mapInstanceRef.current?.setCenter(place.coordinates);
      mapInstanceRef.current?.setZoom(16);
    }
  }, [selectedPlaceId, sortedPlaces]);

  useEffect(() => {
    if (!isOpen) {
      setSelectedPlaceId(null);
    }
  }, [isOpen]);

  const locationLabel = locationPath.join(', ');
  const placesWithCoordinates = sortedPlaces.filter(
    (place) => place.coordinates !== null
  ).length;

  const resultList = (
    <>
      <div className="flex shrink-0 items-center justify-between border-b border-border px-3 py-2">
        <div>
          <h3 className="text-sm font-semibold">Hasil kompetitor</h3>
          <p className="text-xs text-muted-foreground">
            {formatNumber(sortedPlaces.length)} lokasi · urut rating tertinggi
          </p>
        </div>
        <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {sortedPlaces.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-muted-foreground">
            Tidak ada hasil di wilayah ini.
          </p>
        ) : (
          <ol className="divide-y divide-border">
            {sortedPlaces.map((place, index) => (
              <li key={place.id}>
                <button
                  type="button"
                  aria-label={`Pilih ${place.name}`}
                  aria-pressed={selectedPlaceId === place.id}
                  className={`w-full px-3 py-2 text-left transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                    selectedPlaceId === place.id ? 'bg-muted' : ''
                  }`}
                  onClick={() => setSelectedPlaceId(place.id)}
                >
                  <span className="flex items-start gap-2">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold">
                        {place.name}
                      </span>
                      <span className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                        <Star
                          className="h-3 w-3 fill-amber-400 text-amber-500"
                          aria-hidden="true"
                        />
                        <span>{formatRating(place.rating)}</span>
                        {place.userRatingsTotal !== null && (
                          <span>
                            ({formatNumber(place.userRatingsTotal)} ulasan)
                          </span>
                        )}
                      </span>
                      <span
                        className="mt-1 block line-clamp-2 text-[10px] text-muted-foreground"
                        title={place.address}
                      >
                        {place.address}
                      </span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>
    </>
  );

  return (
    <Modal
      isOpen={isOpen}
      backdropClassName="p-0"
      title={`Peta kompetitor — ${locationLabel}`}
      subtitle={`${competitorName} · ${formatNumber(sortedPlaces.length)} hasil`}
      testId="competitor-map-modal"
      maxWidthClass="max-w-none"
      dialogClassName="h-dvh max-h-dvh w-screen rounded-none"
      bodyClassName="min-h-0 flex-1 overflow-hidden p-0"
      onClose={onClose}
    >
      <div
        data-testid="competitor-map-layout"
        className="relative grid h-full min-h-0 grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,4fr)]"
      >
        <aside
          aria-label="Daftar hasil kompetitor"
          className="hidden min-h-0 flex-col border-r border-border bg-background md:flex"
        >
          {resultList}
        </aside>

        <div className="relative min-h-0 min-w-0 md:col-start-2">
          <div
            ref={mapContainerRef}
            data-testid="competitor-map"
            role="application"
            aria-label={`Peta hasil ${competitorName} di ${locationLabel}`}
            className="h-full min-h-[50dvh] w-full bg-muted/40"
          />
          {!mapStatus && placesWithCoordinates === 0 && (
            <p
              role="status"
              className="absolute bottom-3 left-3 rounded-md border border-border bg-background/95 px-3 py-2 text-xs text-muted-foreground shadow-sm"
            >
              Tidak ada lokasi dengan koordinat untuk ditampilkan.
            </p>
          )}
          {mapStatus && (
            <p
              role="status"
              className="absolute bottom-3 left-3 right-3 rounded-md border border-border bg-background/95 px-3 py-2 text-xs text-muted-foreground shadow-sm md:left-3 md:right-auto"
            >
              {mapStatus}
            </p>
          )}
          <aside
            aria-label="Daftar hasil kompetitor"
            data-testid="competitor-map-mobile-results"
            className="absolute left-3 top-3 z-10 flex max-h-[55%] w-[min(84vw,22rem)] flex-col overflow-hidden rounded-xl border border-border bg-background/95 shadow-xl backdrop-blur md:hidden"
          >
            {resultList}
          </aside>
        </div>
      </div>
    </Modal>
  );
}
