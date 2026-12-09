import type { Provinsi } from '@/api/client';
import {
  searchGooglePlacesNew,
  type GooglePlaceAddressComponent,
  type GooglePlacesNewResult,
} from '@/modules/CMO/OutletMapPicker';

export type CompetitorRegionLevel =
  | 'provinsi'
  | 'kabupaten'
  | 'kecamatan'
  | 'kelurahan';

export interface CompetitorPlace {
  id: string;
  name: string;
  address: string;
  coordinates: { lat: number; lng: number } | null;
  rating: number | null;
  userRatingsTotal: number | null;
  businessStatus: string | null;
  priceLevel: string | null;
  openNow: boolean | null;
  weekdayHours: string[];
  plusCode: string | null;
  types: string[];
  mapsUrl: string;
  regions: Record<CompetitorRegionLevel, string>;
}

export interface CompetitorRegionSummary {
  name: string;
  count: number;
}

export interface CompetitorSearchProgress {
  current: number;
  total: number;
  region: string;
}

export interface CompetitorSearchBatchResult {
  places: CompetitorPlace[];
  failedRegions: string[];
}

export type CompetitorRegionSummaries = Record<
  CompetitorRegionLevel,
  CompetitorRegionSummary[]
>;

const REGION_LEVELS: CompetitorRegionLevel[] = [
  'provinsi',
  'kabupaten',
  'kecamatan',
  'kelurahan',
];

const REGION_TYPES: Record<CompetitorRegionLevel, string[][]> = {
  provinsi: [['administrative_area_level_1']],
  kabupaten: [
    ['administrative_area_level_2'],
    ['locality'],
  ],
  kecamatan: [
    ['administrative_area_level_3'],
    ['sublocality_level_1'],
  ],
  kelurahan: [
    ['administrative_area_level_4'],
    ['sublocality_level_2'],
    ['neighborhood'],
  ],
};

function getRegionName(
  components: GooglePlaceAddressComponent[],
  level: CompetitorRegionLevel
): string {
  for (const types of REGION_TYPES[level]) {
    const component = components.find((entry) =>
      types.some((type) => entry.types?.includes(type))
    );
    if (component?.longText?.trim()) {
      return component.longText.trim();
    }
  }
  return 'Belum diketahui';
}

function toCompetitorPlace(
  place: GooglePlacesNewResult,
  searchedProvince: string
): CompetitorPlace | null {
  if (!place.id || !place.name.trim()) {
    return null;
  }

  return {
    id: place.id,
    name: place.name.trim(),
    address: place.address,
    coordinates: { lat: place.lat, lng: place.lng },
    rating: place.rating,
    userRatingsTotal: place.userRatingsTotal,
    businessStatus: place.businessStatus,
    priceLevel: place.priceLevel,
    openNow: place.openNow,
    weekdayHours: place.weekdayHours,
    plusCode: place.plusCode,
    types: place.types,
    mapsUrl: place.mapsUrl,
    regions: {
      provinsi:
        getRegionName(place.addressComponents, 'provinsi') ===
        'Belum diketahui'
          ? searchedProvince
          : getRegionName(place.addressComponents, 'provinsi'),
      kabupaten: getRegionName(place.addressComponents, 'kabupaten'),
      kecamatan: getRegionName(place.addressComponents, 'kecamatan'),
      kelurahan: getRegionName(place.addressComponents, 'kelurahan'),
    },
  };
}

export async function searchCompetitorPlacesByProvince(
  name: string,
  provinces: Pick<Provinsi, 'id' | 'name'>[],
  apiKey: string,
  onProgress: (progress: CompetitorSearchProgress) => void,
  onResults: (places: CompetitorPlace[]) => void,
  signal?: AbortSignal
): Promise<CompetitorSearchBatchResult> {
  const query = name.trim();
  if (!query) {
    throw new Error('Masukkan nama kompetitor terlebih dahulu.');
  }
  if (!apiKey.trim()) {
    throw new Error('Google Maps API key belum dikonfigurasi.');
  }
  if (provinces.length === 0) {
    throw new Error('Data provinsi belum tersedia untuk pencarian.');
  }
  if (signal?.aborted) {
    throw new DOMException('Search cancelled.', 'AbortError');
  }

  const placesById = new Map<string, CompetitorPlace>();
  const failedRegions: string[] = [];

  for (const [index, province] of provinces.entries()) {
    if (signal?.aborted) {
      throw new DOMException('Search cancelled.', 'AbortError');
    }
    onProgress({
      current: index + 1,
      total: provinces.length,
      region: province.name,
    });

    try {
      const matches = await searchGooglePlacesNew(
        `${query} in ${province.name}, Indonesia`,
        apiKey,
        signal,
        { pageSize: 20, fetchAllPages: true }
      );
      if (signal?.aborted) {
        throw new DOMException('Search cancelled.', 'AbortError');
      }
      matches.forEach((place) => {
        const competitorPlace = toCompetitorPlace(place, province.name);
        if (competitorPlace && !placesById.has(competitorPlace.id)) {
          placesById.set(competitorPlace.id, competitorPlace);
        }
      });
      onResults([...placesById.values()]);
    } catch (error) {
      if (signal?.aborted) {
        throw new DOMException('Search cancelled.', 'AbortError');
      }
      failedRegions.push(
        `${province.name}: ${
          error instanceof Error ? error.message : 'Pencarian gagal.'
        }`
      );
    }
  }

  return { places: [...placesById.values()], failedRegions };
}

export function summarizeCompetitorPlaces(
  places: CompetitorPlace[]
): CompetitorRegionSummaries {
  return Object.fromEntries(
    REGION_LEVELS.map((level) => {
      const counts = new Map<string, number>();
      places.forEach((place) => {
        const region = place.regions[level] || 'Belum diketahui';
        counts.set(region, (counts.get(region) ?? 0) + 1);
      });

      const summaries = [...counts.entries()]
        .map(([name, count]) => ({ name, count }))
        .sort(
          (first, second) =>
            first.name.localeCompare(second.name, 'id-ID') ||
            second.count - first.count
        );
      return [level, summaries];
    })
  ) as CompetitorRegionSummaries;
}
