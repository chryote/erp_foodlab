import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MapPin, Search } from 'lucide-react';
import type { Provinsi } from '@/api/client';
import { Button, TextInput } from '@/components/ui';

interface GoogleMapsLatLng {
  lat: () => number;
  lng: () => number;
}

export interface GoogleMapsDataFeature {
  getProperty: (name: string) => unknown;
}

export interface GoogleMapsDataLayer {
  addGeoJson: (geoJson: Record<string, unknown>) => GoogleMapsDataFeature[];
  forEach: (callback: (feature: GoogleMapsDataFeature) => void) => void;
  remove: (feature: GoogleMapsDataFeature) => void;
  setStyle: (
    style:
      | Record<string, unknown>
      | ((feature: GoogleMapsDataFeature) => Record<string, unknown>)
  ) => void;
  addListener: (
    event: string,
    handler: (event: { feature?: GoogleMapsDataFeature }) => void
  ) => { remove?: () => void };
}

export interface GoogleMapsMap {
  setCenter: (pos: { lat: number; lng: number }) => void;
  setZoom: (zoom: number) => void;
  getCenter: () => GoogleMapsLatLng | null;
  fitBounds: (bounds: GoogleMapsLatLngBounds) => void;
  setOptions: (options: {
    styles?: GoogleMapsMapStyle[];
  }) => void;
  addListener: (
    event: string,
    handler: (e: { latLng?: GoogleMapsLatLng }) => void
  ) => { remove?: () => void };
  data?: GoogleMapsDataLayer;
}

interface GoogleMapsLatLngBounds {
  extend: (position: { lat: number; lng: number }) => void;
}

interface GoogleMapsMapStyle {
  featureType?: string;
  elementType?: string;
  stylers?: Array<{ visibility: string }>;
}

export interface GoogleMapsMarker {
  setPosition: (pos: { lat: number; lng: number }) => void;
  setMap: (map: GoogleMapsMap | null) => void;
  setDraggable: (draggable: boolean) => void;
  addListener: (event: string, handler: () => void) => void;
  getPosition: () => GoogleMapsLatLng | null;
}

export interface GoogleMapsPolyline {
  setMap: (map: GoogleMapsMap | null) => void;
}

interface GoogleGeocoderResult {
  geometry?: {
    location?: GoogleMapsLatLng;
    bounds?: GoogleMapsLatLngBounds;
    viewport?: GoogleMapsLatLngBounds;
  };
  formatted_address?: string;
}

export interface GoogleMapsRectangle {
  setMap: (map: GoogleMapsMap | null) => void;
}

export interface GoogleMapsNamespace {
  Map: new (
    el: HTMLElement,
    opts: {
      center: { lat: number; lng: number };
      zoom: number;
      mapTypeControl?: boolean;
      streetViewControl?: boolean;
      gestureHandling?: 'greedy';
    }
  ) => GoogleMapsMap;
  Marker: new (opts: {
    position: { lat: number; lng: number };
    map?: GoogleMapsMap | null;
    draggable?: boolean;
    title?: string;
  }) => GoogleMapsMarker;
  Rectangle: new (opts: {
    bounds: GoogleMapsLatLngBounds;
    map?: GoogleMapsMap | null;
    strokeColor?: string;
    strokeOpacity?: number;
    strokeWeight?: number;
    fillColor?: string;
    fillOpacity?: number;
  }) => GoogleMapsRectangle;
  Polyline: new (opts: {
    map?: GoogleMapsMap | null;
    path: Array<{ lat: number; lng: number }>;
    clickable?: boolean;
    strokeColor?: string;
    strokeOpacity?: number;
    strokeWeight?: number;
    zIndex?: number;
    icons?: Array<{
      icon: {
        path: string;
        scale: number;
        fillColor?: string;
        fillOpacity?: number;
        strokeColor?: string;
        strokeOpacity?: number;
        strokeWeight?: number;
      };
      offset?: string;
      repeat?: string;
    }>;
  }) => GoogleMapsPolyline;
  SymbolPath: {
    CIRCLE: string;
  };
  LatLngBounds: new () => GoogleMapsLatLngBounds;
  Geocoder: new () => {
    geocode: (
      req: {
        address: string;
        componentRestrictions?: { country: string };
      },
      cb: (results: GoogleGeocoderResult[] | null, status: string) => void
    ) => void;
  };
}

declare global {
  interface Window {
    google?: {
      maps?: GoogleMapsNamespace;
    };
  }
}

export interface SearchPlaceSuggestion {
  id: string;
  label: string;
  lat: number;
  lng: number;
}

export interface GooglePlaceAddressComponent {
  longText?: string;
  types?: string[];
}

export interface GooglePlacesNewResult extends SearchPlaceSuggestion {
  name: string;
  address: string;
  addressComponents: GooglePlaceAddressComponent[];
  rating: number | null;
  userRatingsTotal: number | null;
  businessStatus: string | null;
  priceLevel: string | null;
  openNow: boolean | null;
  weekdayHours: string[];
  plusCode: string | null;
  types: string[];
  mapsUrl: string;
}

/**
 * Center coordinates for all 38 Indonesian provinces keyed by Kemendagri 2-digit code.
 */
export const PROVINSI_CENTER_BY_CODE: Record<
  string,
  { lat: number; lng: number }
> = {
  '11': { lat: 4.695135, lng: 96.749399 }, // Aceh
  '12': { lat: 2.115355, lng: 99.545097 }, // Sumatera Utara
  '13': { lat: -0.73994, lng: 100.800005 }, // Sumatera Barat
  '14': { lat: 0.293347, lng: 101.706829 }, // Riau
  '15': { lat: -1.485183, lng: 102.438058 }, // Jambi
  '16': { lat: -3.319437, lng: 103.914399 }, // Sumatera Selatan
  '17': { lat: -3.577847, lng: 102.346388 }, // Bengkulu
  '18': { lat: -4.558585, lng: 105.406808 }, // Lampung
  '19': { lat: -2.741051, lng: 106.440587 }, // Kepulauan Bangka Belitung
  '21': { lat: 3.945651, lng: 108.142867 }, // Kepulauan Riau
  '31': { lat: -6.208763, lng: 106.845599 }, // DKI Jakarta
  '32': { lat: -6.917464, lng: 107.619123 }, // Jawa Barat
  '33': { lat: -7.150975, lng: 110.140259 }, // Jawa Tengah
  '34': { lat: -7.79558, lng: 110.36949 }, // Daerah Istimewa Yogyakarta
  '35': { lat: -7.536064, lng: 112.238402 }, // Jawa Timur
  '36': { lat: -6.405817, lng: 106.064018 }, // Banten
  '51': { lat: -8.409518, lng: 115.188919 }, // Bali
  '52': { lat: -8.652933, lng: 117.361648 }, // Nusa Tenggara Barat
  '53': { lat: -8.657382, lng: 121.07937 }, // Nusa Tenggara Timur
  '61': { lat: -0.278781, lng: 111.475285 }, // Kalimantan Barat
  '62': { lat: -1.681488, lng: 113.382355 }, // Kalimantan Tengah
  '63': { lat: -3.092642, lng: 115.283759 }, // Kalimantan Selatan
  '64': { lat: 0.538659, lng: 116.419389 }, // Kalimantan Timur
  '65': { lat: 3.073093, lng: 116.041389 }, // Kalimantan Utara
  '71': { lat: 0.624693, lng: 123.975002 }, // Sulawesi Utara
  '72': { lat: -1.430025, lng: 121.445618 }, // Sulawesi Tengah
  '73': { lat: -3.668799, lng: 119.974053 }, // Sulawesi Selatan
  '74': { lat: -4.14491, lng: 122.174605 }, // Sulawesi Tenggara
  '75': { lat: 0.699937, lng: 122.446724 }, // Gorontalo
  '76': { lat: -2.844137, lng: 119.232078 }, // Sulawesi Barat
  '81': { lat: -3.238462, lng: 130.145273 }, // Maluku
  '82': { lat: 1.570999, lng: 127.808769 }, // Maluku Utara
  '91': { lat: -2.53371, lng: 140.71813 }, // Papua
  '92': { lat: -1.336115, lng: 133.174716 }, // Papua Barat
  '93': { lat: -7.752348, lng: 139.677612 }, // Papua Selatan
  '94': { lat: -3.671036, lng: 136.110367 }, // Papua Tengah
  '95': { lat: -4.083333, lng: 138.949997 }, // Papua Pegunungan
  '96': { lat: -0.87616, lng: 131.25583 }, // Papua Barat Daya
};

export function getProvinsiCenter(
  provinsi?: Pick<Provinsi, 'code' | 'name'> | null
): { lat: number; lng: number } | null {
  if (!provinsi) {
    return null;
  }
  const codeKey = String(provinsi.code ?? '').trim();
  if (codeKey && PROVINSI_CENTER_BY_CODE[codeKey]) {
    return PROVINSI_CENTER_BY_CODE[codeKey];
  }
  return null;
}

let googleMapsPromise: Promise<GoogleMapsNamespace | null> | null = null;

export function loadGoogleMapsScript(
  apiKey: string
): Promise<GoogleMapsNamespace | null> {
  if (typeof window === 'undefined' || !apiKey) {
    return Promise.resolve(null);
  }
  if (window.google?.maps) {
    return Promise.resolve(window.google.maps);
  }
  if (googleMapsPromise) {
    return googleMapsPromise;
  }

  googleMapsPromise = new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-google-maps-loader="true"]'
    );
    if (existing) {
      existing.addEventListener('load', () =>
        resolve(window.google?.maps ?? null)
      );
      existing.addEventListener('error', () => resolve(null));
      return;
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}`;
    script.async = true;
    script.defer = true;
    script.dataset.googleMapsLoader = 'true';
    script.onload = () => resolve(window.google?.maps ?? null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });

  return googleMapsPromise;
}

export function parseLatLngString(
  raw: string
): { lat: number; lng: number } | null {
  const match = raw
    .trim()
    .match(/^(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)$/);
  if (!match) {
    return null;
  }
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return { lat, lng };
}

export function formatLatLngString(lat: number, lng: number): string {
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

const GOOGLE_PLACES_NEW_FIELD_MASK = [
  'nextPageToken',
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.location',
  'places.addressComponents',
  'places.rating',
  'places.userRatingCount',
  'places.businessStatus',
  'places.priceLevel',
  'places.currentOpeningHours',
  'places.regularOpeningHours',
  'places.plusCode',
  'places.types',
  'places.googleMapsUri',
].join(',');

export interface GooglePlacesSearchOptions {
  pageSize?: number;
  fetchAllPages?: boolean;
}

interface GooglePlacesNewResponse {
  places?: Array<{
    id?: string;
    displayName?: { text?: string };
    formattedAddress?: string;
    location?: { latitude?: number; longitude?: number };
    addressComponents?: GooglePlaceAddressComponent[];
    rating?: number;
    userRatingCount?: number;
    businessStatus?: string;
    priceLevel?: string;
    currentOpeningHours?: {
      openNow?: boolean;
      weekdayDescriptions?: string[];
    };
    regularOpeningHours?: {
      weekdayDescriptions?: string[];
    };
    plusCode?: { compoundCode?: string; globalCode?: string };
    types?: string[];
    googleMapsUri?: string;
  }>;
  nextPageToken?: string;
}

export async function searchGooglePlacesNew(
  query: string,
  apiKey: string,
  signal?: AbortSignal,
  options: GooglePlacesSearchOptions = {}
): Promise<GooglePlacesNewResult[]> {
  if (!apiKey || typeof fetch !== 'function') {
    return [];
  }
  const requestedPageSize = Math.trunc(options.pageSize ?? 5);
  const pageSize =
    Number.isFinite(requestedPageSize) && requestedPageSize > 0
      ? Math.min(requestedPageSize, 20)
      : 5;
  const places: NonNullable<GooglePlacesNewResponse['places']> = [];
  const seenPageTokens = new Set<string>();
  let pageToken: string | undefined;

  while (true) {
    const requestBody: {
      textQuery: string;
      languageCode: string;
      regionCode: string;
      pageSize: number;
      pageToken?: string;
    } = {
      textQuery: query,
      languageCode: 'id',
      regionCode: 'ID',
      pageSize,
    };
    if (pageToken) {
      requestBody.pageToken = pageToken;
    }

    const response = await fetch(
      'https://places.googleapis.com/v1/places:searchText',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': GOOGLE_PLACES_NEW_FIELD_MASK,
        },
        body: JSON.stringify(requestBody),
        signal,
      }
    );
    if (!response.ok) {
      throw new Error(
        `Places API (New) search failed with status ${response.status}.`
      );
    }
    const body = (await response.json()) as GooglePlacesNewResponse;
    if (!Array.isArray(body.places)) {
      throw new Error('Places API (New) response did not include places.');
    }
    places.push(...body.places);

    const nextPageToken = options.fetchAllPages
      ? body.nextPageToken
      : undefined;
    if (!nextPageToken) {
      break;
    }
    if (seenPageTokens.has(nextPageToken)) {
      throw new Error('Places API (New) returned a repeated page token.');
    }
    seenPageTokens.add(nextPageToken);
    pageToken = nextPageToken;
  }

  return places
    .map((place, idx) => {
      const lat = place.location?.latitude;
      const lng = place.location?.longitude;
      if (
        typeof lat !== 'number' ||
        typeof lng !== 'number' ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng)
      ) {
        return null;
      }
      const name = place.displayName?.text?.trim();
      const addr = place.formattedAddress?.trim();
      const label =
        name && addr ? `${name} — ${addr}` : name || addr || `${lat}, ${lng}`;
      return {
        id: String(place.id ?? idx),
        label,
        lat,
        lng,
        name: name ?? '',
        address: addr ?? '',
        addressComponents: place.addressComponents ?? [],
        rating: typeof place.rating === 'number' ? place.rating : null,
        userRatingsTotal:
          typeof place.userRatingCount === 'number'
            ? place.userRatingCount
            : null,
        businessStatus: place.businessStatus ?? null,
        priceLevel: place.priceLevel ?? null,
        openNow:
          typeof place.currentOpeningHours?.openNow === 'boolean'
            ? place.currentOpeningHours.openNow
            : null,
        weekdayHours:
          place.regularOpeningHours?.weekdayDescriptions ??
          place.currentOpeningHours?.weekdayDescriptions ??
          [],
        plusCode:
          place.plusCode?.compoundCode ?? place.plusCode?.globalCode ?? null,
        types: place.types ?? [],
        mapsUrl:
          place.googleMapsUri ??
          `https://www.google.com/maps/search/?api=1&query_place_id=${encodeURIComponent(String(place.id ?? idx))}`,
      };
    })
    .filter((item): item is GooglePlacesNewResult => item !== null);
}

async function searchNominatimPlaces(
  query: string
): Promise<SearchPlaceSuggestion[]> {
  if (typeof fetch !== 'function') {
    return [];
  }
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=id&q=${encodeURIComponent(query)}`;
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
    },
  });
  if (!response.ok) {
    return [];
  }
  const rows = (await response.json()) as Array<{
    place_id?: number | string;
    display_name?: string;
    lat?: string;
    lon?: string;
  }>;
  if (!Array.isArray(rows)) {
    return [];
  }
  return rows
    .map((item, idx) => {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return null;
      }
      return {
        id: String(item.place_id ?? idx),
        label: item.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        lat,
        lng,
      };
    })
    .filter((item): item is SearchPlaceSuggestion => item !== null);
}

const DEFAULT_CENTER = { lat: -6.917464, lng: 107.619123 };

export interface OutletMapPickerProps {
  value: string;
  onChange: (nextLatLng: string) => void;
  defaultSearchQuery?: string;
  focusCenter?: { lat: number; lng: number; zoom?: number; seq: number } | null;
  centerPinMode?: boolean;
  centerPinContent?: React.ReactNode;
  centerPinSize?: number | string;
  centerPinColor?: string;
  centerPinClassName?: string;
  centerPinScale?: number;
  centerPinCompactScale?: number;
}

export const OutletMapPicker: React.FC<OutletMapPickerProps> = ({
  value,
  onChange,
  defaultSearchQuery = '',
  focusCenter = null,
  centerPinMode = false,
  centerPinContent,
  centerPinSize = 36,
  centerPinColor = '#EA4335',
  centerPinClassName = '',
  centerPinScale = 1,
  centerPinCompactScale = 0.65,
}) => {
  const apiKey = (
    import.meta.env.VITE_GOOGLE_MAP_API_KEY ||
    import.meta.env.VITE_DEMO_GOOGLE_MAP_API_KEY ||
    ''
  ).trim();

  const [placeQuery, setPlaceQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [suggestions, setSuggestions] = useState<SearchPlaceSuggestion[]>([]);
  const [mapStatus, setMapStatus] = useState<string | null>(null);
  const [centerPinElement, setCenterPinElement] =
    useState<HTMLElement | null>(null);
  const [isMapDragging, setIsMapDragging] = useState(false);
  const [isCompactMap, setIsCompactMap] = useState(true);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<GoogleMapsMap | null>(null);
  const markerInstanceRef = useRef<GoogleMapsMarker | null>(null);
  const centerPinElementRef = useRef<HTMLElement | null>(null);
  const mapsApiRef = useRef<GoogleMapsNamespace | null>(null);
  const centerPinModeRef = useRef(centerPinMode);
  const onChangeRef = useRef(onChange);
  const lastReportedCenterRef = useRef<string | null>(null);

  centerPinModeRef.current = centerPinMode;
  onChangeRef.current = onChange;

  const attachCenterPin = useCallback((pinElement: HTMLElement) => {
    const mapContainer = mapContainerRef.current;
    if (!mapContainer) {
      return;
    }

    const fullscreenElement = document.fullscreenElement;
    const isMapFullscreen =
      fullscreenElement instanceof HTMLElement &&
      (fullscreenElement === mapContainer ||
        mapContainer.contains(fullscreenElement));
    const target =
      isMapFullscreen && fullscreenElement instanceof HTMLElement
        ? fullscreenElement
        : mapContainer;
    const isNestedFullscreen = target !== mapContainer;

    if (pinElement.parentElement !== target) {
      target.appendChild(pinElement);
    }
    pinElement.style.position = isNestedFullscreen ? 'fixed' : 'absolute';
    pinElement.style.left = isNestedFullscreen ? '50vw' : '50%';
    pinElement.style.top = isNestedFullscreen ? '50vh' : '50%';
    setCenterPinElement((current) =>
      current === pinElement ? current : pinElement
    );
  }, []);

  const moveMapAndMarker = useCallback(
    (lat: number, lng: number, zoom?: number) => {
      const pos = { lat, lng };
      lastReportedCenterRef.current = formatLatLngString(lat, lng);
      if (mapInstanceRef.current) {
        markerInstanceRef.current?.setPosition(pos);
        mapInstanceRef.current.setCenter(pos);
        if (zoom !== undefined) {
          mapInstanceRef.current.setZoom(zoom);
        }
      }
    },
    []
  );

  const updateCoordinates = useCallback(
    (lat: number, lng: number, zoom?: number) => {
      const formatted = formatLatLngString(lat, lng);
      onChangeRef.current(formatted);
      moveMapAndMarker(lat, lng, zoom);
    },
    [moveMapAndMarker]
  );

  useEffect(() => {
    if (!apiKey || !mapContainerRef.current) {
      return;
    }

    let cancelled = false;
    let fullscreenChangeHandler: (() => void) | null = null;
    void loadGoogleMapsScript(apiKey).then((maps) => {
      if (cancelled || !maps || !mapContainerRef.current) {
        if (!cancelled && !maps) {
          setMapStatus(
            'Peta interaktif tidak dapat dimuat. Gunakan input koordinat manual atau pencarian alamat.'
          );
        }
        return;
      }

      mapsApiRef.current = maps;
      const initialPos = parseLatLngString(value) ?? DEFAULT_CENTER;

      const map = new maps.Map(mapContainerRef.current, {
        center: initialPos,
        zoom: 12,
        mapTypeControl: false,
        streetViewControl: false,
        gestureHandling: 'greedy',
      });

      const marker = new maps.Marker({
        position: initialPos,
        map: centerPinModeRef.current ? null : map,
        draggable: !centerPinModeRef.current,
      });

      const pinElement = document.createElement('div');
      pinElement.style.position = 'absolute';
      pinElement.style.left = '0';
      pinElement.style.top = '0';
      pinElement.style.width = '0';
      pinElement.style.height = '0';
      pinElement.style.pointerEvents = 'none';
      pinElement.style.overflow = 'visible';
      centerPinElementRef.current = pinElement;
      if (centerPinModeRef.current) {
        attachCenterPin(pinElement);
      }
      fullscreenChangeHandler = () => {
        if (centerPinModeRef.current) {
          attachCenterPin(pinElement);
        } else {
          pinElement.remove();
        }
      };
      document.addEventListener('fullscreenchange', fullscreenChangeHandler);

      map.addListener('click', (event) => {
        if (!centerPinModeRef.current && event.latLng) {
          updateCoordinates(event.latLng.lat(), event.latLng.lng());
        }
      });
      map.addListener('dragstart', () => {
        if (centerPinModeRef.current) {
          setIsMapDragging(true);
        }
      });
      map.addListener('dragend', () => {
        setIsMapDragging(false);
      });

      marker.addListener('dragend', () => {
        const pos = marker.getPosition();
        if (pos) {
          updateCoordinates(pos.lat(), pos.lng());
        }
      });

      lastReportedCenterRef.current = formatLatLngString(
        initialPos.lat,
        initialPos.lng
      );
      map.addListener('idle', () => {
        if (!centerPinModeRef.current) {
          return;
        }
        const center = map.getCenter();
        if (!center) {
          return;
        }
        const lat = center.lat();
        const lng = center.lng();
        const formatted = formatLatLngString(lat, lng);
        if (formatted !== lastReportedCenterRef.current) {
          lastReportedCenterRef.current = formatted;
          onChangeRef.current(formatted);
        }
      });

      mapInstanceRef.current = map;
      markerInstanceRef.current = marker;
    });

    return () => {
      cancelled = true;
      if (fullscreenChangeHandler) {
        document.removeEventListener(
          'fullscreenchange',
          fullscreenChangeHandler
        );
      }
      centerPinElementRef.current?.remove();
      centerPinElementRef.current = null;
    };
    // Initialize map once when API key is available
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const marker = markerInstanceRef.current;
    if (!map || !marker) {
      return;
    }
    if (!centerPinMode) {
      setIsMapDragging(false);
    }
    marker.setMap(centerPinMode ? null : map);
    marker.setDraggable(!centerPinMode);
    const pinElement = centerPinElementRef.current;
    if (pinElement && centerPinMode) {
      attachCenterPin(pinElement);
    } else if (pinElement) {
      pinElement.remove();
      setCenterPinElement(null);
    }
  }, [attachCenterPin, centerPinMode]);

  useEffect(() => {
    const mapContainer = mapContainerRef.current;
    if (!centerPinMode || !mapContainer) {
      return;
    }

    const updateCompactSize = () => {
      const fullscreenElement = document.fullscreenElement;
      const mapIsFullscreen =
        fullscreenElement === mapContainer ||
        (fullscreenElement !== null &&
          mapContainer.contains(fullscreenElement));
      setIsCompactMap(
        !mapIsFullscreen &&
          mapContainer.getBoundingClientRect().height < 400
      );
    };

    const resizeObserver =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(updateCompactSize);
    resizeObserver?.observe(mapContainer);
    window.addEventListener('resize', updateCompactSize);
    document.addEventListener('fullscreenchange', updateCompactSize);
    updateCompactSize();

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updateCompactSize);
      document.removeEventListener('fullscreenchange', updateCompactSize);
    };
  }, [centerPinMode]);

  useEffect(() => {
    const parsed = parseLatLngString(value);
    if (
      parsed &&
      !(
        centerPinMode &&
        formatLatLngString(parsed.lat, parsed.lng) ===
          lastReportedCenterRef.current
      )
    ) {
      moveMapAndMarker(parsed.lat, parsed.lng);
    }
  }, [centerPinMode, moveMapAndMarker, value]);

  useEffect(() => {
    if (!focusCenter) {
      return;
    }
    moveMapAndMarker(
      focusCenter.lat,
      focusCenter.lng,
      focusCenter.zoom ?? 10
    );
  }, [focusCenter, moveMapAndMarker]);

  const tryGoogleGeocode = (
    query: string
  ): Promise<{ lat: number; lng: number } | null> =>
    new Promise((resolve) => {
      const maps = mapsApiRef.current;
      if (!maps?.Geocoder) {
        resolve(null);
        return;
      }

      let settled = false;
      const finish = (val: { lat: number; lng: number } | null) => {
        if (!settled) {
          settled = true;
          resolve(val);
        }
      };

      const timer = window.setTimeout(() => finish(null), 2500);

      try {
        const geocoder = new maps.Geocoder();
        geocoder.geocode(
          { address: query, componentRestrictions: { country: 'id' } },
          (results, status) => {
            window.clearTimeout(timer);
            if (
              status === 'OK' &&
              results &&
              results[0]?.geometry?.location
            ) {
              const loc = results[0].geometry.location;
              finish({ lat: loc.lat(), lng: loc.lng() });
            } else {
              finish(null);
            }
          }
        );
      } catch {
        window.clearTimeout(timer);
        finish(null);
      }
    });

  const handleGeocodeSearch = async (queryToSearch?: string) => {
    const q = (queryToSearch ?? placeQuery).trim();
    if (!q) {
      return;
    }

    setSearching(true);
    setMapStatus(null);
    setSuggestions([]);

    try {
      // 1. Try Google Places API (New)
      if (apiKey) {
        try {
          const placesNewMatches = await searchGooglePlacesNew(q, apiKey);
          if (placesNewMatches.length > 0) {
            const first = placesNewMatches[0];
            updateCoordinates(first.lat, first.lng, 16);
            setSuggestions(placesNewMatches);
            setMapStatus(null);
            return;
          }
        } catch {
          // Fall through to Geocoder / Nominatim
        }
      }

      // 2. Try Google Maps JS Geocoder
      const googleMatch = await tryGoogleGeocode(q);
      if (googleMatch) {
        updateCoordinates(googleMatch.lat, googleMatch.lng, 16);
        return;
      }

      // 3. Fallback to OpenStreetMap Nominatim
      const nominatimMatches = await searchNominatimPlaces(q);
      if (nominatimMatches.length > 0) {
        const first = nominatimMatches[0];
        updateCoordinates(first.lat, first.lng, 16);
        setSuggestions(nominatimMatches);
        setMapStatus(null);
        return;
      }

      setMapStatus('Lokasi tidak ditemukan. Coba kata kunci lebih spesifik.');
    } catch {
      setMapStatus('Gagal mencari lokasi. Silakan coba lagi atau isi koordinat manual.');
    } finally {
      setSearching(false);
    }
  };

  const resolvedCenterPinScale =
    centerPinScale * (isCompactMap ? centerPinCompactScale : 1);

  return (
    <div
      data-testid="outlet-map-picker"
      className="flex flex-col gap-2.5 rounded-xl border border-border bg-card/60 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <MapPin className="size-3.5 text-primary" aria-hidden="true" />
          Alamat Gerai (Peta &amp; Koordinat)
        </span>
        {defaultSearchQuery.trim() && (
          <Button
            type="button"
            variant="ghost"
            className="h-6 px-2 text-[11px]"
            onClick={() => {
              setPlaceQuery(defaultSearchQuery);
              void handleGeocodeSearch(defaultSearchQuery);
            }}
          >
            Cari dari Alamat Kirim
          </Button>
        )}
      </div>

      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            data-testid="outlet-map-place-search"
            placeholder="Cari lokasi gerai (contoh: Sleman City Hall)..."
            value={placeQuery}
            onChange={(e) => setPlaceQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleGeocodeSearch();
              }
            }}
            className="h-8 w-full rounded-lg border border-input bg-background px-2.5 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <Search
            className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={searching}
          className="h-8 px-2.5 text-xs"
          data-testid="outlet-map-search-btn"
          onClick={() => void handleGeocodeSearch()}
        >
          {searching ? 'Mencari...' : 'Cari'}
        </Button>
      </div>

      {suggestions.length > 0 && (
        <div
          role="listbox"
          data-testid="outlet-map-search-results"
          className="max-h-32 overflow-y-auto rounded-lg border border-border bg-background text-xs"
        >
          {suggestions.map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`outlet-map-suggestion-${item.id}`}
              onClick={() => {
                updateCoordinates(item.lat, item.lng, 16);
                setPlaceQuery(item.label);
                setSuggestions([]);
              }}
              className="flex w-full cursor-pointer items-center justify-between gap-2 border-b border-border/50 px-2.5 py-1.5 text-left transition-colors last:border-b-0 hover:bg-muted/70"
            >
              <span className="line-clamp-1 text-foreground">{item.label}</span>
              <span className="shrink-0 text-[10px] text-muted-foreground">
                {item.lat.toFixed(4)}, {item.lng.toFixed(4)}
              </span>
            </button>
          ))}
        </div>
      )}

      {apiKey && (
        <div
          ref={mapContainerRef}
          data-testid="outlet-map-canvas"
          className="relative h-44 w-full overflow-hidden rounded-lg border border-border bg-muted/40"
        />
      )}
      {centerPinMode &&
        centerPinElement &&
        createPortal(
          <>
            <span
              aria-hidden="true"
              data-testid="outlet-map-center-pin-shadow"
              className="pointer-events-none absolute left-0 top-0 h-2 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/20 blur-[2px]"
            />
            <div
              aria-hidden="true"
              data-testid="outlet-map-center-pin"
              className="pointer-events-none absolute left-0 top-0 z-10 transition-transform duration-150 ease-out motion-reduce:transition-none"
              style={{
                transform: `translateY(${isMapDragging ? -8 : 0}px) scale(${resolvedCenterPinScale})`,
                transformOrigin: 'top left',
              }}
            >
              {centerPinContent ?? (
                <svg
                  aria-hidden="true"
                  data-testid="outlet-map-google-default-pin"
                  viewBox="0 0 26 37"
                  className={`-translate-x-1/2 -translate-y-full drop-shadow-2xl ${centerPinClassName}`}
                  style={{ width: centerPinSize, height: 'auto' }}
                >
                  <path
                    fill={centerPinColor}
                    d="M13 0C5.82 0 0 5.82 0 13c0 9.75 13 24 13 24s13-14.25 13-24C26 5.82 20.18 0 13 0Z"
                  />
                  <circle cx="13" cy="13" r="5" fill="#fff" />
                </svg>
              )}
            </div>
          </>,
          centerPinElement
        )}

      {mapStatus && (
        <p className="text-[11px] text-muted-foreground">{mapStatus}</p>
      )}

      <TextInput
        id="payment-packet-latitude-longitude-input"
        data-testid="payment-packet-latitude-longitude-input"
        label="Koordinat (Lat, Lng)"
        labelPlacement="left"
        placeholder="Contoh: -6.917464, 107.619123"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
};
