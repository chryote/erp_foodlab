import type {
  CompetitorPlaceRecord,
  Provinsi,
  SyncCompetitorPlaceInput,
} from '@/api/client';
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
  recordId?: number;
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

export function normalizeBrandMatchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('id-ID')
    .replace(/\s+/g, ' ');
}

export function matchesCompetitorBrandName(
  placeName: string,
  competitorName: string
): boolean {
  const normalizedPlace = normalizeBrandMatchText(placeName);
  const normalizedCompetitor = normalizeBrandMatchText(competitorName);
  if (!normalizedPlace || !normalizedCompetitor) {
    return false;
  }
  return normalizedPlace.includes(normalizedCompetitor);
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
        if (
          competitorPlace &&
          matchesCompetitorBrandName(competitorPlace.name, query) &&
          !placesById.has(competitorPlace.id)
        ) {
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

const PROVINCE_ALIAS_TO_CANONICAL_KEY: Record<string, string> = {
  aceh: 'aceh',
  'nanggroe aceh darussalam': 'aceh',
  nad: 'aceh',
  'daerah istimewa aceh': 'aceh',
  'special region of aceh': 'aceh',

  'sumatera utara': 'sumatera utara',
  'sumatra utara': 'sumatera utara',
  'north sumatra': 'sumatera utara',
  'north sumatera': 'sumatera utara',
  sumut: 'sumatera utara',

  'sumatera barat': 'sumatera barat',
  'sumatra barat': 'sumatera barat',
  'west sumatra': 'sumatera barat',
  'west sumatera': 'sumatera barat',
  sumbar: 'sumatera barat',

  riau: 'riau',
  jambi: 'jambi',

  'sumatera selatan': 'sumatera selatan',
  'sumatra selatan': 'sumatera selatan',
  'south sumatra': 'sumatera selatan',
  'south sumatera': 'sumatera selatan',
  sumsel: 'sumatera selatan',

  bengkulu: 'bengkulu',
  lampung: 'lampung',

  'kepulauan bangka belitung': 'kepulauan bangka belitung',
  'kep bangka belitung': 'kepulauan bangka belitung',
  'kep. bangka belitung': 'kepulauan bangka belitung',
  'bangka belitung': 'kepulauan bangka belitung',
  'bangka belitung islands': 'kepulauan bangka belitung',
  'bangka-belitung islands': 'kepulauan bangka belitung',
  babel: 'kepulauan bangka belitung',

  'kepulauan riau': 'kepulauan riau',
  'kep riau': 'kepulauan riau',
  'kep. riau': 'kepulauan riau',
  'riau islands': 'kepulauan riau',
  kepri: 'kepulauan riau',

  'daerah khusus ibukota jakarta': 'daerah khusus ibukota jakarta',
  'dki jakarta': 'daerah khusus ibukota jakarta',
  jakarta: 'daerah khusus ibukota jakarta',
  'daerah khusus jakarta': 'daerah khusus ibukota jakarta',
  'special capital region of jakarta': 'daerah khusus ibukota jakarta',
  'jakarta special capital region': 'daerah khusus ibukota jakarta',
  dkj: 'daerah khusus ibukota jakarta',

  'jawa barat': 'jawa barat',
  'west java': 'jawa barat',
  jabar: 'jawa barat',

  'jawa tengah': 'jawa tengah',
  'central java': 'jawa tengah',
  jateng: 'jawa tengah',

  'daerah istimewa yogyakarta': 'daerah istimewa yogyakarta',
  'd.i. yogyakarta': 'daerah istimewa yogyakarta',
  'di yogyakarta': 'daerah istimewa yogyakarta',
  diy: 'daerah istimewa yogyakarta',
  yogyakarta: 'daerah istimewa yogyakarta',
  'special region of yogyakarta': 'daerah istimewa yogyakarta',
  'yogyakarta special region': 'daerah istimewa yogyakarta',
  jogjakarta: 'daerah istimewa yogyakarta',
  jogja: 'daerah istimewa yogyakarta',

  'jawa timur': 'jawa timur',
  'east java': 'jawa timur',
  jatim: 'jawa timur',

  banten: 'banten',
  bali: 'bali',

  'nusa tenggara barat': 'nusa tenggara barat',
  'west nusa tenggara': 'nusa tenggara barat',
  ntb: 'nusa tenggara barat',

  'nusa tenggara timur': 'nusa tenggara timur',
  'east nusa tenggara': 'nusa tenggara timur',
  ntt: 'nusa tenggara timur',

  'kalimantan barat': 'kalimantan barat',
  'west kalimantan': 'kalimantan barat',
  'west borneo': 'kalimantan barat',
  kalbar: 'kalimantan barat',

  'kalimantan tengah': 'kalimantan tengah',
  'central kalimantan': 'kalimantan tengah',
  'central borneo': 'kalimantan tengah',
  kalteng: 'kalimantan tengah',

  'kalimantan selatan': 'kalimantan selatan',
  'south kalimantan': 'kalimantan selatan',
  'south borneo': 'kalimantan selatan',
  kalsel: 'kalimantan selatan',

  'kalimantan timur': 'kalimantan timur',
  'east kalimantan': 'kalimantan timur',
  'east borneo': 'kalimantan timur',
  kaltim: 'kalimantan timur',

  'kalimantan utara': 'kalimantan utara',
  'north kalimantan': 'kalimantan utara',
  'north borneo': 'kalimantan utara',
  kalut: 'kalimantan utara',
  kaltara: 'kalimantan utara',

  'sulawesi utara': 'sulawesi utara',
  'north sulawesi': 'sulawesi utara',
  sulut: 'sulawesi utara',

  'sulawesi tengah': 'sulawesi tengah',
  'central sulawesi': 'sulawesi tengah',
  sulteng: 'sulawesi tengah',

  'sulawesi selatan': 'sulawesi selatan',
  'south sulawesi': 'sulawesi selatan',
  sulsel: 'sulawesi selatan',

  'sulawesi tenggara': 'sulawesi tenggara',
  'southeast sulawesi': 'sulawesi tenggara',
  'south east sulawesi': 'sulawesi tenggara',
  'south-east sulawesi': 'sulawesi tenggara',
  sultra: 'sulawesi tenggara',

  gorontalo: 'gorontalo',

  'sulawesi barat': 'sulawesi barat',
  'west sulawesi': 'sulawesi barat',
  sulbar: 'sulawesi barat',

  maluku: 'maluku',
  moluccas: 'maluku',

  'maluku utara': 'maluku utara',
  'north maluku': 'maluku utara',
  'north moluccas': 'maluku utara',
  malut: 'maluku utara',

  papua: 'papua',

  'papua barat': 'papua barat',
  'west papua': 'papua barat',
  pabar: 'papua barat',

  'papua selatan': 'papua selatan',
  'south papua': 'papua selatan',
  pasel: 'papua selatan',

  'papua tengah': 'papua tengah',
  'central papua': 'papua tengah',
  pateng: 'papua tengah',

  'papua pegunungan': 'papua pegunungan',
  'highland papua': 'papua pegunungan',
  papeg: 'papua pegunungan',

  'papua barat daya': 'papua barat daya',
  'southwest papua': 'papua barat daya',
  'south west papua': 'papua barat daya',
  'south-west papua': 'papua barat daya',
  pbd: 'papua barat daya',
};

const CANONICAL_PROVINCE_FALLBACK_NAMES: Record<string, string> = {
  aceh: 'Aceh',
  'sumatera utara': 'Sumatera Utara',
  'sumatera barat': 'Sumatera Barat',
  riau: 'Riau',
  jambi: 'Jambi',
  'sumatera selatan': 'Sumatera Selatan',
  bengkulu: 'Bengkulu',
  lampung: 'Lampung',
  'kepulauan bangka belitung': 'Kepulauan Bangka Belitung',
  'kepulauan riau': 'Kepulauan Riau',
  'daerah khusus ibukota jakarta': 'Daerah Khusus Ibukota Jakarta',
  'jawa barat': 'Jawa Barat',
  'jawa tengah': 'Jawa Tengah',
  'daerah istimewa yogyakarta': 'Daerah Istimewa Yogyakarta',
  'jawa timur': 'Jawa Timur',
  banten: 'Banten',
  bali: 'Bali',
  'nusa tenggara barat': 'Nusa Tenggara Barat',
  'nusa tenggara timur': 'Nusa Tenggara Timur',
  'kalimantan barat': 'Kalimantan Barat',
  'kalimantan tengah': 'Kalimantan Tengah',
  'kalimantan selatan': 'Kalimantan Selatan',
  'kalimantan timur': 'Kalimantan Timur',
  'kalimantan utara': 'Kalimantan Utara',
  'sulawesi utara': 'Sulawesi Utara',
  'sulawesi tengah': 'Sulawesi Tengah',
  'sulawesi selatan': 'Sulawesi Selatan',
  'sulawesi tenggara': 'Sulawesi Tenggara',
  gorontalo: 'Gorontalo',
  'sulawesi barat': 'Sulawesi Barat',
  maluku: 'Maluku',
  'maluku utara': 'Maluku Utara',
  papua: 'Papua',
  'papua barat': 'Papua Barat',
  'papua selatan': 'Papua Selatan',
  'papua tengah': 'Papua Tengah',
  'papua pegunungan': 'Papua Pegunungan',
  'papua barat daya': 'Papua Barat Daya',
};

export function normalizeProvinceKey(name: string): string {
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('id-ID')
    .replace(/^(provinsi|province of|prov\.?)\s+/i, '')
    .replace(/\s+province$/i, '')
    .replace(/\s+/g, ' ');

  return PROVINCE_ALIAS_TO_CANONICAL_KEY[normalized] ?? normalized;
}

export function consolidateProvinceName(
  rawProvinceName: string,
  canonicalProvinces: Pick<Provinsi, 'name'>[] = []
): string {
  const trimmed = rawProvinceName.trim();
  if (!trimmed || trimmed.toLocaleLowerCase('id-ID') === 'belum diketahui') {
    return 'Belum diketahui';
  }

  const key = normalizeProvinceKey(trimmed);
  const matchedDbProvince = canonicalProvinces.find(
    (province) => normalizeProvinceKey(province.name) === key
  );
  if (matchedDbProvince) {
    return matchedDbProvince.name;
  }

  return CANONICAL_PROVINCE_FALLBACK_NAMES[key] ?? trimmed;
}

export function toCompetitorPlaceFromRecord(
  record: CompetitorPlaceRecord,
  canonicalProvinces: Pick<Provinsi, 'name'>[] = []
): CompetitorPlace {
  return {
    id: record.google_place_id,
    recordId: record.id,
    name: record.name,
    address: record.address ?? '',
    coordinates:
      record.latitude !== null &&
      record.latitude !== undefined &&
      record.longitude !== null &&
      record.longitude !== undefined
        ? { lat: record.latitude, lng: record.longitude }
        : null,
    rating: record.rating ?? null,
    userRatingsTotal: record.user_ratings_total ?? null,
    businessStatus: record.business_status ?? null,
    priceLevel: record.price_level ?? null,
    openNow: record.open_now ?? null,
    weekdayHours: record.weekday_hours ?? [],
    plusCode: record.plus_code ?? null,
    types: record.types ?? [],
    mapsUrl: record.maps_url ?? '',
    regions: {
      provinsi: consolidateProvinceName(
        record.provinsi_name || 'Belum diketahui',
        canonicalProvinces
      ),
      kabupaten: record.kabupaten_name || 'Belum diketahui',
      kecamatan: record.kecamatan_name || 'Belum diketahui',
      kelurahan: record.kelurahan_name || 'Belum diketahui',
    },
  };
}

export function toSyncCompetitorPlaceInput(
  place: CompetitorPlace,
  canonicalProvinces: Pick<Provinsi, 'name'>[] = []
): SyncCompetitorPlaceInput {
  return {
    google_place_id: place.id,
    name: place.name,
    address: place.address || null,
    latitude: place.coordinates?.lat ?? null,
    longitude: place.coordinates?.lng ?? null,
    rating: place.rating,
    user_ratings_total: place.userRatingsTotal,
    business_status: place.businessStatus,
    price_level: place.priceLevel,
    open_now: place.openNow,
    weekday_hours: place.weekdayHours,
    plus_code: place.plusCode,
    types: place.types,
    maps_url: place.mapsUrl || null,
    provinsi_name: consolidateProvinceName(
      place.regions.provinsi || 'Belum diketahui',
      canonicalProvinces
    ),
    kabupaten_name: place.regions.kabupaten || 'Belum diketahui',
    kecamatan_name: place.regions.kecamatan || 'Belum diketahui',
    kelurahan_name: place.regions.kelurahan || 'Belum diketahui',
  };
}
