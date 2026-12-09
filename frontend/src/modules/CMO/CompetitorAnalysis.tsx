import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Provinsi } from '@/api/client';
import { Button, DataTable, type DataTableColumn } from '@/components/ui';
import { MapPinned } from 'lucide-react';
import { CompetitorMapDialog } from './CompetitorMapDialog';
import {
  searchCompetitorPlacesByProvince,
  type CompetitorPlace,
  type CompetitorRegionLevel,
  type CompetitorSearchProgress,
} from './competitorAnalysisUtils';

interface CompetitorAnalysisProps {
  provinces: Provinsi[];
}

interface CompetitorRegionRow {
  name: string;
  total: number;
  islandGroupLabel?: string;
}

const REGION_LABELS: Record<CompetitorRegionLevel, string> = {
  provinsi: 'Provinsi',
  kabupaten: 'Kabupaten/Kota',
  kecamatan: 'Kecamatan',
  kelurahan: 'Kelurahan',
};

const REGION_HEADERS: Record<CompetitorRegionLevel, string> = {
  provinsi: 'Nama\nprovinsi',
  kabupaten: 'Kabupaten/\nKota',
  kecamatan: 'Nama\nkecamatan',
  kelurahan: 'Nama\nkelurahan',
};

const REGION_LEVELS: CompetitorRegionLevel[] = [
  'provinsi',
  'kabupaten',
  'kecamatan',
  'kelurahan',
];

function normalizeRegionName(name: string): string {
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('id-ID')
    .replace(
      /^(provinsi|kabupaten administrasi|kabupaten|kota administrasi|kota|kecamatan|kelurahan|desa)\s+/,
      ''
    )
    .replace(/\s+/g, ' ');

  if (
    normalized === 'daerah khusus ibukota jakarta' ||
    normalized === 'dki jakarta'
  ) {
    return 'dki jakarta';
  }
  if (
    normalized === 'daerah istimewa yogyakarta' ||
    normalized === 'd.i. yogyakarta' ||
    normalized === 'diy'
  ) {
    return 'diy';
  }
  return normalized;
}

function getProvinceRows(
  places: CompetitorPlace[],
  provinces: Provinsi[]
): CompetitorRegionRow[] {
  const mappedPlaces = new Set<string>();
  const knownProvinceNames = new Set(
    provinces.map((province) => normalizeRegionName(province.name))
  );
  const rows: CompetitorRegionRow[] = provinces.map((province) => {
    const regionName = normalizeRegionName(province.name);
    const matches = places.filter(
      (place) =>
        normalizeRegionName(place.regions.provinsi) === regionName
    );
    matches.forEach((place) => mappedPlaces.add(place.id));
    return {
      name: province.name,
      total: matches.length,
      islandGroupLabel: province.island_group_label ?? undefined,
    };
  });
  const unmatchedCounts = new Map<string, number>();
  places.forEach((place) => {
    if (mappedPlaces.has(place.id)) {
      return;
    }
    const name = place.regions.provinsi.trim() || 'Belum diketahui';
    const key = normalizeRegionName(name);
    if (!knownProvinceNames.has(key)) {
      unmatchedCounts.set(name, (unmatchedCounts.get(name) ?? 0) + 1);
    }
  });
  unmatchedCounts.forEach((total, name) => {
    rows.push({ name, total });
  });
  return rows;
}

function getRegionRows(
  places: CompetitorPlace[],
  level: CompetitorRegionLevel
): CompetitorRegionRow[] {
  const counts = new Map<string, number>();
  places.forEach((place) => {
    const name = place.regions[level]?.trim() || 'Belum diketahui';
    counts.set(name, (counts.get(name) ?? 0) + 1);
  });

  return [...counts.entries()]
    .map(([name, total]) => ({ name, total }))
    .sort((first, second) => first.name.localeCompare(second.name, 'id-ID'));
}

function matchesRegion(placeName: string, selectedName: string): boolean {
  if (selectedName === 'Belum diketahui') {
    return placeName === selectedName;
  }
  return normalizeRegionName(placeName) === normalizeRegionName(selectedName);
}

function formatNumber(value: number): string {
  return value.toLocaleString('id-ID', { maximumFractionDigits: 0 });
}

function RegionResultsTable({
  level,
  rows,
  selectedName,
  emptyMessage,
  onShowMap,
  onRowClick,
}: {
  level: CompetitorRegionLevel;
  rows: CompetitorRegionRow[];
  selectedName: string | null;
  emptyMessage: string;
  onShowMap: (row: CompetitorRegionRow) => void;
  onRowClick: (row: CompetitorRegionRow) => void;
}) {
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  const columns: DataTableColumn<CompetitorRegionRow>[] = [
    {
      key: 'name',
      header: REGION_HEADERS[level],
      summary: 'Total',
      render: (row) => (
        <span className="block truncate font-semibold" title={row.name}>
          {row.name}
          {row.islandGroupLabel && (
            <span className="block text-[9px] font-normal text-muted-foreground">
              {row.islandGroupLabel}
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'total',
      header: 'Total outlet',
      summary: (
        <span className="block text-right">{formatNumber(total)}</span>
      ),
      render: (row) => formatNumber(row.total),
    },
    {
      key: 'actions',
      header: 'Aksi',
      headerRowSpan: 2,
      sticky: true,
      render: (row) => {
        return (
          <div className="flex items-center justify-center">
            <Button
              type="button"
              variant="secondary"
              className="m-0 h-5 w-5 shrink-0 p-0"
              aria-label={`Tampilkan peta ${row.name}`}
              title="Tampilkan peta hasil"
              disabled={row.total === 0}
              onClick={(event) => {
                event.stopPropagation();
                onShowMap(row);
              }}
            >
              <MapPinned className="h-3 w-3" aria-hidden="true" />
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <section
      role="region"
      aria-label={`Hasil berdasarkan ${REGION_LABELS[level]}`}
      className="min-w-0"
    >
      <DataTable
        columns={columns}
        data={rows}
        rowKey={(row) => row.name}
        groupBy={
          level === 'provinsi'
            ? (row) => row.islandGroupLabel?.trim() || 'Lainnya'
            : undefined
        }
        selectedRowKey={selectedName}
        onRowClick={onRowClick}
        stickyHeader
        showSearch={false}
        scrollTestId={`competitor-${level}-scroll`}
        scrollContainerClassName="max-h-[340px] [&_th]:whitespace-pre-line [&_td]:whitespace-normal [&_th]:text-[10px] [&_td]:text-[10px] [&_th]:px-1 [&_td]:px-1 [&_th]:border [&_td]:border [&_th]:border-border [&_td]:border-border [&_th]:bg-muted [&_th]:font-semibold [&_th]:text-foreground [&_th]:text-left [&_td:nth-child(2)]:text-right [&_td:first-child]:bg-muted/40 max-md:[&_table]:w-full max-md:[&_th]:w-auto max-md:[&_td]:w-auto max-md:[&_th]:max-w-[8rem] max-md:[&_td]:max-w-[8rem] [&_table]:table-auto [&_th]:w-max [&_td]:w-max [&_th]:max-w-[12rem] [&_td]:max-w-[12rem] [&_th:last-child]:w-8 [&_td:last-child]:w-6 [&_th:last-child]:p-0 [&_td:last-child]:p-0 [&_th:last-child]:m-0 [&_td:last-child]:m-0 [&_th:last-child]:pl-1"
        emptyMessage={emptyMessage}
        emptyTestId={`competitor-${level}-empty`}
      />
    </section>
  );
}

export function CompetitorAnalysis({
  provinces,
}: CompetitorAnalysisProps) {
  const [competitorName, setCompetitorName] = useState('');
  const [submittedName, setSubmittedName] = useState('');
  const [places, setPlaces] = useState<CompetitorPlace[]>([]);
  const [progress, setProgress] = useState<CompetitorSearchProgress | null>(
    null
  );
  const [failedRegions, setFailedRegions] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selectedProvince, setSelectedProvince] = useState<string | null>(null);
  const [selectedDistrict, setSelectedDistrict] = useState<string | null>(null);
  const [selectedSubdistrict, setSelectedSubdistrict] = useState<string | null>(
    null
  );
  const [mapSelection, setMapSelection] = useState<{
    locationPath: string[];
    places: CompetitorPlace[];
  } | null>(null);
  const searchController = useRef<AbortController | null>(null);
  const isLoading = progress !== null;

  useEffect(
    () => () => {
      searchController.current?.abort();
    },
    []
  );

  const handleSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setFailedRegions([]);
    setPlaces([]);
    setSubmittedName(competitorName.trim());
    setSelectedProvince(null);
    setSelectedDistrict(null);
    setSelectedSubdistrict(null);
    const controller = new AbortController();
    searchController.current = controller;

    try {
      const apiKey = import.meta.env.VITE_GOOGLE_MAP_API_KEY ?? '';
      const result = await searchCompetitorPlacesByProvince(
        competitorName,
        provinces,
        apiKey,
        setProgress,
        setPlaces,
        controller.signal
      );
      setFailedRegions(result.failedRegions);
    } catch (searchError) {
      if (controller.signal.aborted) {
        return;
      }
      setError(
        searchError instanceof Error
          ? searchError.message
          : 'Pencarian kompetitor gagal.'
      );
    } finally {
      if (!controller.signal.aborted) {
        setProgress(null);
      }
      if (searchController.current === controller) {
        searchController.current = null;
      }
    }
  };

  const provinceRows = submittedName
    ? getProvinceRows(places, provinces)
    : [];
  const provincePlaces = selectedProvince
    ? places.filter((place) =>
        matchesRegion(place.regions.provinsi, selectedProvince)
      )
    : [];
  const districtRows = selectedProvince
    ? getRegionRows(provincePlaces, 'kabupaten')
    : [];
  const districtPlaces = selectedDistrict
    ? provincePlaces.filter((place) =>
        matchesRegion(place.regions.kabupaten, selectedDistrict)
      )
    : [];
  const subdistrictRows = selectedDistrict
    ? getRegionRows(districtPlaces, 'kecamatan')
    : [];
  const subdistrictPlaces = selectedSubdistrict
    ? districtPlaces.filter((place) =>
        matchesRegion(place.regions.kecamatan, selectedSubdistrict)
      )
    : [];
  const villageRows = selectedSubdistrict
    ? getRegionRows(subdistrictPlaces, 'kelurahan')
    : [];
  const handleShowMap = (
    level: CompetitorRegionLevel,
    row: CompetitorRegionRow,
    locationPath: string[]
  ) => {
    const sourcePlaces =
      level === 'provinsi'
        ? places
        : level === 'kabupaten'
          ? provincePlaces
          : level === 'kecamatan'
            ? districtPlaces
            : subdistrictPlaces;
    setMapSelection({
      locationPath: [...locationPath, row.name],
      places: sourcePlaces.filter((place) =>
        matchesRegion(place.regions[level], row.name)
      ),
    });
  };

  return (
    <section role="tabpanel" aria-label="Potensi Kompetitor" className="space-y-4">
      <form className="flex flex-wrap items-end gap-3" onSubmit={handleSearch}>
        <label className="flex min-w-[16rem] flex-1 flex-col gap-1 text-sm font-medium">
          Nama kompetitor
          <input
            type="text"
            value={competitorName}
            onChange={(event) => setCompetitorName(event.target.value)}
            aria-label="Nama kompetitor"
            placeholder="Contoh: Kopi Kenangan"
            className="h-10 rounded-lg border border-input bg-background px-3 text-sm font-normal text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
        <Button
          type="submit"
          className="h-10"
          disabled={isLoading}
        >
          {isLoading ? 'Mencari...' : 'Cari kompetitor'}
        </Button>
      </form>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {isLoading && progress && (
        <div className="space-y-1" role="status" aria-live="polite">
          <p className="text-sm text-muted-foreground">
            Mencari {submittedName} di {progress.region} ({progress.current}/
            {progress.total})
          </p>
          <div
            role="progressbar"
            aria-label="Progres pencarian kompetitor"
            aria-valuemin={0}
            aria-valuemax={progress.total}
            aria-valuenow={progress.current}
            className="h-2 overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full rounded-full bg-primary transition-[width]"
              style={{
                width: `${(progress.current / progress.total) * 100}%`,
              }}
            />
          </div>
        </div>
      )}
      {submittedName && !isLoading && !error && (
        <p className="text-sm text-muted-foreground">
          {places.length.toLocaleString('id-ID')} hasil ditemukan untuk "
          {submittedName}" di {provinces.length} provinsi.
        </p>
      )}
      {submittedName && (
        <p className="text-xs text-muted-foreground">
          Semua halaman Google Places dimuat hingga batas 60 hasil per
          pencarian provinsi; total dihitung dari hasil yang diterima dan
          dideduplikasi.
        </p>
      )}
      {failedRegions.length > 0 && (
        <div role="alert" className="space-y-1 text-sm text-destructive">
          <p>
            Sebagian pencarian wilayah gagal; hasil dari wilayah lain tetap
            ditampilkan.
          </p>
          <ul className="list-inside list-disc">
            {failedRegions.map((failure) => (
              <li key={failure}>{failure}</li>
            ))}
          </ul>
        </div>
      )}

      <div
        data-testid="competitor-sections-grid"
        className="grid min-w-0 grid-cols-1 gap-2 md:grid-cols-4"
      >
        {REGION_LEVELS.map((level) => {
          const levelRows =
            level === 'provinsi'
              ? provinceRows
              : level === 'kabupaten'
                ? districtRows
                : level === 'kecamatan'
                  ? subdistrictRows
                  : villageRows;
          const selectedName =
            level === 'provinsi'
              ? selectedProvince
              : level === 'kabupaten'
                ? selectedDistrict
                : level === 'kecamatan'
                  ? selectedSubdistrict
                  : null;
          const locationPath =
            level === 'provinsi'
              ? []
              : level === 'kabupaten'
                  ? selectedProvince
                    ? [selectedProvince]
                    : []
                  : level === 'kecamatan'
                    ? [selectedProvince, selectedDistrict].filter(
                        (name): name is string => Boolean(name)
                      )
                    : [
                        selectedProvince,
                        selectedDistrict,
                        selectedSubdistrict,
                      ].filter((name): name is string => Boolean(name));
          const emptyMessage =
            !submittedName
              ? 'Cari kompetitor untuk menampilkan hasil.'
              : level === 'kabupaten' && !selectedProvince
                ? 'Pilih provinsi untuk membuka daftar.'
                : level === 'kecamatan' && !selectedDistrict
                  ? 'Pilih kabupaten/kota untuk membuka daftar.'
                  : level === 'kelurahan' && !selectedSubdistrict
                    ? 'Pilih kecamatan untuk membuka daftar.'
                    : `Belum ada hasil untuk ${REGION_LABELS[level].toLocaleLowerCase('id-ID')}.`;

          return (
            <RegionResultsTable
              key={level}
              level={level}
              rows={levelRows}
              selectedName={selectedName}
              emptyMessage={emptyMessage}
              onShowMap={(row) => handleShowMap(level, row, locationPath)}
              onRowClick={(row) => {
                if (level === 'provinsi') {
                  setSelectedProvince(row.name);
                  setSelectedDistrict(null);
                  setSelectedSubdistrict(null);
                } else if (level === 'kabupaten') {
                  setSelectedDistrict(row.name);
                  setSelectedSubdistrict(null);
                } else if (level === 'kecamatan') {
                  setSelectedSubdistrict(row.name);
                }
              }}
            />
          );
        })}
      </div>
      <CompetitorMapDialog
        isOpen={mapSelection !== null}
        competitorName={submittedName}
        locationPath={mapSelection?.locationPath ?? []}
        places={mapSelection?.places ?? []}
        onClose={() => setMapSelection(null)}
      />
    </section>
  );
}
