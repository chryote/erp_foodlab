import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ChevronDown,
  ChevronUp,
  GripVertical,
  MapPin,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  Button,
  ConfirmDialog,
  Modal,
  Popover,
  PopoverAnchor,
  PopoverContent,
} from '@/components/ui';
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
  isDeleting: boolean;
  onDeletePlace: (place: CompetitorPlace) => Promise<void>;
  onClose: () => void;
}

const INDONESIA_CENTER = { lat: -2.5, lng: 118 };

function clampMobileListPosition(
  panel: HTMLElement,
  left: number,
  top: number
): { left: number; top: number } {
  const container = panel.parentElement;
  if (!container) {
    return { left, top };
  }

  return {
    left: Math.max(8, Math.min(left, container.clientWidth - panel.offsetWidth - 8)),
    top: Math.max(8, Math.min(top, container.clientHeight - panel.offsetHeight - 8)),
  };
}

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
  isDeleting,
  onDeletePlace,
  onClose,
}: CompetitorMapDialogProps) {
  const apiKey = (
    import.meta.env.VITE_GOOGLE_MAP_API_KEY ||
    import.meta.env.VITE_DEMO_GOOGLE_MAP_API_KEY ||
    ''
  ).trim();
  const sortedPlaces = useMemo(() => sortedByRating(places), [places]);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [mobileListOpen, setMobileListOpen] = useState(true);
  const [mobileListPosition, setMobileListPosition] = useState({
    left: 12,
    top: 12,
  });
  const [pendingDelete, setPendingDelete] = useState<CompetitorPlace | null>(
    null
  );
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [mapStatus, setMapStatus] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mobileListRef = useRef<HTMLElement | null>(null);
  const mobileListDragRef = useRef<{
    pointerId: number;
    clientX: number;
    clientY: number;
    left: number;
    top: number;
  } | null>(null);
  const mapInstanceRef = useRef<GoogleMapsMap | null>(null);
  const mapsApiRef = useRef<GoogleMapsNamespace | null>(null);
  const markersRef = useRef<Map<string, GoogleMapsMarker>>(new Map());
  const listItemElementsRef = useRef(new Map<string, Set<HTMLLIElement>>());
  const listItemRefCallbacksRef = useRef(
    new Map<string, (node: HTMLLIElement | null) => void>()
  );

  const startMobileListDrag = (
    event: ReactPointerEvent<HTMLDivElement>
  ) => {
    if (
      event.target instanceof HTMLElement &&
      event.target.closest('button')
    ) {
      return;
    }

    const panel = mobileListRef.current;
    if (!panel?.parentElement) {
      return;
    }

    mobileListDragRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      ...mobileListPosition,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };

  const moveMobileList = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = mobileListDragRef.current;
    const panel = mobileListRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !panel) {
      return;
    }

    setMobileListPosition(
      clampMobileListPosition(
        panel,
        drag.left + event.clientX - drag.clientX,
        drag.top + event.clientY - drag.clientY
      )
    );
  };

  const endMobileListDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (mobileListDragRef.current?.pointerId === event.pointerId) {
      mobileListDragRef.current = null;
    }
  };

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
        gestureHandling: 'greedy',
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
      marker.addListener('click', () => {
        setSelectedPlaceId(place.id);
      });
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
    if (!place) {
      setSelectedPlaceId(null);
      return;
    }
    if (place.coordinates) {
      mapInstanceRef.current?.setCenter(place.coordinates);
      mapInstanceRef.current?.setZoom(16);
    }
    listItemElementsRef.current
      .get(selectedPlaceId)
      ?.forEach((item) =>
        item.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
      );
  }, [selectedPlaceId, sortedPlaces]);

  useEffect(() => {
    if (!isOpen) {
      setSelectedPlaceId(null);
      setMobileListOpen(true);
      setMobileListPosition({ left: 12, top: 12 });
      mobileListDragRef.current = null;
      setPendingDelete(null);
      setDeleteError(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const panel = mobileListRef.current;
    if (panel?.offsetWidth && panel.offsetHeight) {
      setMobileListPosition((position) =>
        clampMobileListPosition(panel, position.left, position.top)
      );
    }
  }, [isOpen, mobileListOpen]);

  const listItemRefForPlace = (
    placeId: string,
    listId: 'desktop' | 'mobile'
  ) => {
    const callbackKey = `${listId}:${placeId}`;
    const existing = listItemRefCallbacksRef.current.get(callbackKey);
    if (existing) {
      return existing;
    }

    let attachedNode: HTMLLIElement | null = null;
    const callback = (node: HTMLLIElement | null) => {
      const entries =
        listItemElementsRef.current.get(placeId) ?? new Set<HTMLLIElement>();
      if (attachedNode) {
        entries.delete(attachedNode);
      }
      if (node) {
        entries.add(node);
      }
      if (entries.size > 0) {
        listItemElementsRef.current.set(placeId, entries);
      } else {
        listItemElementsRef.current.delete(placeId);
      }
      attachedNode = node;
    };
    listItemRefCallbacksRef.current.set(callbackKey, callback);
    return callback;
  };

  const requestDelete = (place: CompetitorPlace) => {
    setDeleteError(null);
    setPendingDelete(place);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) {
      return;
    }
    setDeleteError(null);
    try {
      await onDeletePlace(pendingDelete);
      setPendingDelete(null);
      setSelectedPlaceId((selectedId) =>
        selectedId === pendingDelete.id ? null : selectedId
      );
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : 'Gagal menghapus lokasi.'
      );
    }
  };

  const locationLabel = locationPath.join(', ');
  const selectedPlace =
    sortedPlaces.find((place) => place.id === selectedPlaceId) ?? null;
  const placesWithCoordinates = sortedPlaces.filter(
    (place) => place.coordinates !== null
  ).length;

  const listItems = (listId: 'desktop' | 'mobile') => (
    <ol className="divide-y divide-border">
      {sortedPlaces.map((place, index) => (
        <li key={place.id} ref={listItemRefForPlace(place.id, listId)}>
          <div className="flex items-start">
            <button
              type="button"
              aria-label={`Pilih ${place.name}`}
              aria-pressed={selectedPlaceId === place.id}
              className={`min-w-0 flex-1 px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                selectedPlaceId === place.id
                  ? 'bg-[var(--competitor-place-selected-background)] hover:bg-[var(--competitor-place-selected-background)]'
                  : 'hover:bg-muted/70'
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
            <Button
              type="button"
              variant="secondary"
              className="mr-1 mt-1 h-7 w-7 shrink-0 p-0 text-destructive"
              aria-label={`Hapus ${place.name}`}
              title="Hapus lokasi"
              disabled={isDeleting || typeof place.recordId !== 'number'}
              onClick={() => requestDelete(place)}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </li>
      ))}
    </ol>
  );

  const listHeader = (mobile = false) => (
    <div
      className={`flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2 ${
        mobile ? 'touch-none cursor-grab active:cursor-grabbing' : ''
      }`}
      onPointerDown={mobile ? startMobileListDrag : undefined}
      onPointerMove={mobile ? moveMobileList : undefined}
      onPointerUp={mobile ? endMobileListDrag : undefined}
      onPointerCancel={mobile ? endMobileListDrag : undefined}
      onLostPointerCapture={mobile ? endMobileListDrag : undefined}
      style={mobile ? { touchAction: 'none' } : undefined}
    >
      {mobile && (
        <GripVertical
          className="h-4 w-4 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
      )}
      <div className="min-w-0">
        <h3 className="text-sm font-semibold">Hasil kompetitor</h3>
        <p className="truncate text-xs text-muted-foreground">
          {formatNumber(sortedPlaces.length)} lokasi · urut rating tertinggi
        </p>
      </div>
      {mobile ? (
        <Button
          type="button"
          variant="ghost"
          className="h-8 shrink-0 gap-1 px-2 text-xs"
          aria-expanded={mobileListOpen}
          aria-label={
            mobileListOpen ? 'Minimalkan daftar hasil' : 'Tampilkan daftar hasil'
          }
          onClick={() => setMobileListOpen((open) => !open)}
        >
          {mobileListOpen ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
          {mobileListOpen ? 'Minimalkan' : 'Tampilkan'}
        </Button>
      ) : (
        <MapPin className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
      )}
    </div>
  );

  const scrollableList = (listId: 'desktop' | 'mobile') => (
    <div className="min-h-0 flex-1 overflow-y-auto">
      {sortedPlaces.length === 0 ? (
        <p className="px-3 py-6 text-center text-xs text-muted-foreground">
          Tidak ada hasil di wilayah ini.
        </p>
      ) : (
        listItems(listId)
      )}
    </div>
  );

  return (
    <>
      <Popover
        open={selectedPlace !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedPlaceId(null);
          }
        }}
      >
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
              {listHeader()}
              {scrollableList('desktop')}
            </aside>

            <div className="relative min-h-0 min-w-0 md:col-start-2">
              <div
                ref={mapContainerRef}
                data-testid="competitor-map"
                role="application"
                aria-label={`Peta hasil ${competitorName} di ${locationLabel}`}
                className="h-full min-h-[50dvh] w-full bg-muted/40"
              />
              <PopoverAnchor asChild>
                <span
                  aria-hidden="true"
                  className="absolute bottom-4 right-4 h-px w-px"
                />
              </PopoverAnchor>
              {selectedPlace && (
                <PopoverContent
                  data-testid="competitor-place-popover"
                  side="top"
                  align="end"
                  sideOffset={12}
                  className="z-[70] w-[min(20rem,calc(100vw-2rem))] space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="break-words text-sm font-semibold">
                        {selectedPlace.name}
                      </h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {selectedPlace.address}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="secondary"
                        className="h-8 w-8 p-0 text-destructive"
                        aria-label={`Hapus ${selectedPlace.name}`}
                        title="Hapus lokasi"
                        disabled={
                          isDeleting ||
                          typeof selectedPlace.recordId !== 'number'
                        }
                        onClick={() => requestDelete(selectedPlace)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        className="h-8 w-8 p-0"
                        aria-label={`Tutup detail ${selectedPlace.name}`}
                        title="Tutup detail"
                        onClick={() => setSelectedPlaceId(null)}
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Star
                      className="h-3.5 w-3.5 fill-amber-400 text-amber-500"
                      aria-hidden="true"
                    />
                    <span>{formatRating(selectedPlace.rating)}</span>
                    {selectedPlace.userRatingsTotal !== null && (
                      <span>
                        ({formatNumber(selectedPlace.userRatingsTotal)} ulasan)
                      </span>
                    )}
                  </div>
                  {selectedPlace.coordinates && (
                    <p className="text-[11px] text-muted-foreground">
                      {selectedPlace.coordinates.lat.toFixed(5)},{' '}
                      {selectedPlace.coordinates.lng.toFixed(5)}
                    </p>
                  )}
                </PopoverContent>
              )}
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
                ref={mobileListRef}
                style={{
                  left: `${mobileListPosition.left}px`,
                  top: `${mobileListPosition.top}px`,
                }}
                className={`absolute z-10 flex ${
                  mobileListOpen
                    ? 'max-h-[55%] w-[min(84vw,22rem)]'
                    : 'w-fit'
                } flex-col overflow-hidden rounded-xl border border-border bg-background/95 shadow-xl backdrop-blur md:hidden`}
              >
                {listHeader(true)}
                {mobileListOpen && scrollableList('mobile')}
              </aside>
            </div>
          </div>
        </Modal>
      </Popover>
      <ConfirmDialog
        isOpen={pendingDelete !== null}
        title="Hapus lokasi kompetitor?"
        message={
          <>
            <span className="block">
              Lokasi “{pendingDelete?.name}” akan dihapus dari data kompetitor.
            </span>
            {deleteError && (
              <span
                role="alert"
                className="mt-2 block text-sm text-destructive"
              >
                {deleteError}
              </span>
            )}
          </>
        }
        confirmLabel="Hapus lokasi"
        cancelLabel="Batal"
        confirmVariant="secondary"
        loading={isDeleting}
        nested
        onConfirm={confirmDelete}
        onCancel={() => {
          if (!isDeleting) {
            setPendingDelete(null);
            setDeleteError(null);
          }
        }}
      />
    </>
  );
}
