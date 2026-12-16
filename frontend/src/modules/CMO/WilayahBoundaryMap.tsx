import { useEffect, useRef, useState } from 'react';
import type {
  WilayahBoundaryCollectionPayload,
  WilayahBoundaryFeature,
  WilayahGeoJsonGeometry,
  WilayahBoundaryPayload,
  WilayahLevel,
} from '@/api/client';
import { Button } from '@/components/ui';
import {
  loadGoogleMapsScript,
  type GoogleMapsDataFeature,
  type GoogleMapsMap,
  type GoogleMapsMarker,
  type GoogleMapsNamespace,
  type GoogleMapsPolyline,
  parseLatLngString,
} from '@/modules/CMO/OutletMapPicker';

export interface WilayahBoundaryMapOutlet {
  id: number;
  name: string;
  latitude_longitude?: string | null;
}

interface WilayahBoundaryMapProps {
  activeBoundary: WilayahBoundaryPayload | null;
  childCollection: WilayahBoundaryCollectionPayload | null;
  outlets?: WilayahBoundaryMapOutlet[];
  onSelectOutlet?: (outletId: number) => void;
  ariaLabel?: string;
  mapHeightClassName?: string;
  onSelectFeature?: (feature: {
    level: WilayahLevel;
    code: string;
    parent_code: string | null;
    name: string;
  }) => void;
}

type OutlineStyle = 'solid' | 'dash' | 'dot';

const INDONESIA_CENTER = { lat: -2.5, lng: 118.0 };

function fitMapToBbox(
  map: GoogleMapsMap,
  maps: GoogleMapsNamespace,
  bbox: [number, number, number, number]
): void {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  const bounds = new maps.LatLngBounds();
  bounds.extend({ lat: minLat, lng: minLng });
  bounds.extend({ lat: maxLat, lng: maxLng });
  map.fitBounds(bounds);
}

function getBoundaryPaths(
  geometry: WilayahGeoJsonGeometry
): Array<Array<{ lat: number; lng: number }>> {
  const polygons =
    geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;

  return polygons.flatMap((polygon) => {
    if (!Array.isArray(polygon)) {
      return [];
    }

    return polygon.flatMap((ring) => {
      if (!Array.isArray(ring)) {
        return [];
      }

      const path = ring.flatMap((coordinate) => {
        if (
          !Array.isArray(coordinate) ||
          typeof coordinate[0] !== 'number' ||
          typeof coordinate[1] !== 'number'
        ) {
          return [];
        }

        return [{ lat: coordinate[1], lng: coordinate[0] }];
      });

      return path.length > 1 ? [path] : [];
    });
  });
}

export function WilayahBoundaryMap({
  activeBoundary,
  childCollection,
  outlets = [],
  onSelectOutlet,
  ariaLabel = 'Peta batas wilayah administratif Indonesia',
  mapHeightClassName = 'h-[480px]',
  onSelectFeature,
}: WilayahBoundaryMapProps) {
  const apiKey = (
    import.meta.env.VITE_GOOGLE_MAP_API_KEY ||
    import.meta.env.VITE_DEMO_GOOGLE_MAP_API_KEY ||
    ''
  ).trim();

  const [mapStatus, setMapStatus] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);
  const [outlineStyle, setOutlineStyle] = useState<OutlineStyle>('solid');
  const [outlineWidth, setOutlineWidth] = useState(1);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<GoogleMapsMap | null>(null);
  const mapsApiRef = useRef<GoogleMapsNamespace | null>(null);
  const markersRef = useRef<GoogleMapsMarker[]>([]);
  const activeOutlineRef = useRef<GoogleMapsPolyline[]>([]);
  const onSelectFeatureRef = useRef(onSelectFeature);
  const onSelectOutletRef = useRef(onSelectOutlet);
  onSelectFeatureRef.current = onSelectFeature;
  onSelectOutletRef.current = onSelectOutlet;

  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) {
      return;
    }

    let cancelled = false;
    let clickListener: { remove?: () => void } | undefined;
    let mouseOverListener: { remove?: () => void } | undefined;
    let mouseOutListener: { remove?: () => void } | undefined;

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
      const map = new maps.Map(container, {
        center: INDONESIA_CENTER,
        zoom: 5,
        mapTypeControl: true,
        streetViewControl: false,
        gestureHandling: 'greedy',
      });

      if (map.data) {
        clickListener = map.data.addListener('click', (event) => {
          const feature = event.feature;
          if (!feature) {
            return;
          }
          const level = feature.getProperty('level') as WilayahLevel | undefined;
          const code = feature.getProperty('code');
          const parentCode = feature.getProperty('parent_code');
          const name = feature.getProperty('name');
          if (level && typeof code === 'string' && typeof name === 'string') {
            onSelectFeatureRef.current?.({
              level,
              code,
              parent_code: typeof parentCode === 'string' ? parentCode : null,
              name,
            });
          }
        });

        mouseOverListener = map.data.addListener('mouseover', (event) => {
          const feature = event.feature;
          if (!feature) {
            return;
          }
          const name = feature.getProperty('name');
          const code = feature.getProperty('code');
          if (typeof name === 'string' && typeof code === 'string') {
            setHoveredLabel(`${name} (${code})`);
          }
        });

        mouseOutListener = map.data.addListener('mouseout', () => {
          setHoveredLabel(null);
        });
      }

      mapInstanceRef.current = map;
      setMapStatus(null);
      setMapReady(true);
    });

    return () => {
      cancelled = true;
      clickListener?.remove?.();
      mouseOverListener?.remove?.();
      mouseOutListener?.remove?.();
      markersRef.current.forEach((marker) => marker.setMap(null));
      markersRef.current = [];
      mapInstanceRef.current = null;
      mapsApiRef.current = null;
      setMapReady(false);
    };
  }, [apiKey]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const maps = mapsApiRef.current;
    if (!mapReady || !map || !maps) {
      return;
    }

    markersRef.current.forEach((marker) => marker.setMap(null));
    markersRef.current = outlets.flatMap((outlet) => {
      const position = parseLatLngString(outlet.latitude_longitude ?? '');
      if (!position) {
        return [];
      }

      const marker = new maps.Marker({
        position,
        map,
        title: outlet.name,
      });
      marker.addListener('click', () => {
        onSelectOutletRef.current?.(outlet.id);
      });
      return [marker];
    });

    return () => {
      markersRef.current.forEach((marker) => marker.setMap(null));
      markersRef.current = [];
    };
  }, [mapReady, outlets]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const maps = mapsApiRef.current;
    if (!mapReady || !map?.data || !maps) {
      return;
    }

    const dataLayer = map.data;
    activeOutlineRef.current.forEach((outline) => outline.setMap(null));
    activeOutlineRef.current = [];
    const existing: GoogleMapsDataFeature[] = [];
    dataLayer.forEach((feature) => existing.push(feature));
    existing.forEach((feature) => dataLayer.remove(feature));

    if (childCollection && childCollection.features.length > 0) {
      dataLayer.addGeoJson({
        type: 'FeatureCollection',
        features: childCollection.features.map((feature: WilayahBoundaryFeature) => ({
          ...feature,
          properties: {
            ...feature.properties,
            __role:
              activeBoundary &&
              feature.properties.level === activeBoundary.level &&
              feature.properties.code === activeBoundary.code
                ? 'active'
                : 'child',
          },
        })),
      });
    }

    if (activeBoundary) {
      dataLayer.addGeoJson({
        type: 'FeatureCollection',
        features: [
          {
            ...activeBoundary.feature,
            properties: {
              ...activeBoundary.feature.properties,
              __role: 'active',
            },
          },
        ],
      });
    }

    dataLayer.setStyle((feature) => {
      const isActive = feature.getProperty('__role') === 'active';
      if (isActive) {
        return {
          fillColor: '#2563eb',
          fillOpacity: 0,
          strokeColor: '#1d4ed8',
          strokeOpacity: 0,
          strokeWeight: 0,
          zIndex: 10,
          clickable: false,
        };
      }

      return {
        fillColor: '#0f766e',
        fillOpacity: 0.08,
        strokeColor: '#0f766e',
        strokeWeight: 1,
        zIndex: 2,
        clickable: true,
      };
    });

    if (activeBoundary) {
      const icon =
        outlineStyle === 'dash'
          ? {
              path: 'M 0,-1 0,1',
              scale: 2,
              strokeColor: '#1d4ed8',
              strokeOpacity: 1,
              strokeWeight: outlineWidth,
            }
          : outlineStyle === 'dot'
            ? {
                path: maps.SymbolPath.CIRCLE,
                scale: 0.65 * outlineWidth,
                fillColor: '#1d4ed8',
                fillOpacity: 1,
                strokeColor: '#1d4ed8',
                strokeOpacity: 1,
                strokeWeight: outlineWidth,
              }
            : null;

      activeOutlineRef.current = getBoundaryPaths(
        activeBoundary.feature.geometry
      ).map(
        (path) =>
          new maps.Polyline({
            map,
            path,
            clickable: false,
            strokeColor: '#1d4ed8',
            strokeOpacity: outlineStyle === 'solid' ? 1 : 0,
            strokeWeight: outlineWidth,
            zIndex: 11,
            icons: icon
              ? [
                  {
                    icon,
                    offset: '0',
                    repeat: outlineStyle === 'dash' ? '10px' : '5px',
                  },
                ]
              : undefined,
          })
      );
    }

    if (activeBoundary?.bbox) {
      fitMapToBbox(map, maps, activeBoundary.bbox);
    } else if (childCollection?.bbox) {
      fitMapToBbox(map, maps, childCollection.bbox);
    }

    return () => {
      activeOutlineRef.current.forEach((outline) => outline.setMap(null));
      activeOutlineRef.current = [];
    };
  }, [activeBoundary, childCollection, mapReady, outlineStyle, outlineWidth]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="relative min-h-0 flex-1">
        <div
          ref={mapContainerRef}
          data-testid="wilayah-boundary-map"
          role="application"
          aria-label={ariaLabel}
          className={`${mapHeightClassName} w-full rounded-xl border border-border bg-muted/40`}
        />
        {hoveredLabel && (
          <div
            data-testid="wilayah-boundary-hover-label"
            className="pointer-events-none absolute left-3 top-3 rounded-md border border-border bg-background/95 px-2.5 py-1 text-xs font-medium text-foreground shadow-sm"
          >
            {hoveredLabel}
          </div>
        )}
        <div
          role="group"
          aria-label="Pola garis batas wilayah"
          className="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-md border border-border bg-background/95 p-1 shadow-sm"
        >
          <Button
            type="button"
            variant={outlineStyle === 'solid' ? 'primary' : 'ghost'}
            className="h-7 px-2 text-xs"
            aria-label="Garis penuh"
            aria-pressed={outlineStyle === 'solid'}
            data-testid="wilayah-outline-style-solid"
            onClick={() => setOutlineStyle('solid')}
          >
            Solid
          </Button>
          <Button
            type="button"
            variant={outlineStyle === 'dash' ? 'primary' : 'ghost'}
            className="h-7 px-2 text-xs"
            aria-label="Garis putus-putus"
            aria-pressed={outlineStyle === 'dash'}
            data-testid="wilayah-outline-style-dash"
            onClick={() => setOutlineStyle('dash')}
          >
            Dash
          </Button>
          <Button
            type="button"
            variant={outlineStyle === 'dot' ? 'primary' : 'ghost'}
            className="h-7 px-2 text-xs"
            aria-label="Garis titik-titik"
            aria-pressed={outlineStyle === 'dot'}
            data-testid="wilayah-outline-style-dot"
            onClick={() => setOutlineStyle('dot')}
          >
            Dot
          </Button>
          <label className="flex items-center gap-1 border-l border-border pl-2 text-[10px] font-medium text-muted-foreground">
            <input
              type="range"
              min={1}
              max={5}
              step={1}
              value={outlineWidth}
              aria-label="Ketebalan garis batas (px)"
              data-testid="wilayah-outline-width"
              className="h-4 w-14 accent-primary"
              onChange={(event) =>
                setOutlineWidth(Number(event.currentTarget.value))
              }
            />
            <output data-testid="wilayah-outline-width-value">
              {outlineWidth}px
            </output>
          </label>
        </div>
      </div>

      {mapStatus && (
        <p role="status" className="text-xs text-muted-foreground">
          {mapStatus}
        </p>
      )}
    </div>
  );
}
