import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Competitor, Provinsi } from '@/api/client';
import { Button, DataTable, type DataTableColumn } from '@/components/ui';
import {
  useCompetitorPlacesFetcher,
  useCompetitorsQuery,
} from '@/lib/cmoResources';
import { MapPinned, RefreshCw } from 'lucide-react';
import { CompetitorMapDialog } from './CompetitorMapDialog';
import {
  matchesCompetitorBrandName,
  normalizeProvinceKey,
  searchCompetitorPlacesByProvince,
  toCompetitorPlaceFromRecord,
  toSyncCompetitorPlaceInput,
  type CompetitorPlace,
  type CompetitorRegionLevel,
  type CompetitorSearchProgress,
} from './competitorAnalysisUtils';
import { compareIslandGroupLabels } from './islandGroupUtils';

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
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('id-ID')
    .replace(
      /^(provinsi|province of|prov\.?|kabupaten administrasi|kabupaten|kota administrasi|kota|kecamatan|kelurahan|desa)\s+/,
      ''
    )
    .replace(/\s+province$/, '')
    .replace(/\s+/g, ' ');
}

function getProvinceRows(
  places: CompetitorPlace[],
  provinces: Provinsi[]
): CompetitorRegionRow[] {
  const mappedPlaces = new Set<string>();
  const knownProvinceNames = new Set(
    provinces.map((province) => normalizeProvinceKey(province.name))
  );
  const rows: CompetitorRegionRow[] = provinces.map((province) => {
    const regionName = normalizeProvinceKey(province.name);
    const matches = places.filter(
      (place) =>
        normalizeProvinceKey(place.regions.provinsi) === regionName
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
    const key = normalizeProvinceKey(name);
    if (!knownProvinceNames.has(key)) {
      unmatchedCounts.set(name, (unmatchedCounts.get(name) ?? 0) + 1);
    }
  });
  unmatchedCounts.forEach((total, name) => {
    rows.push({ name, total });
  });
  return rows.sort((first, second) => {
    const firstGroup = first.islandGroupLabel?.trim() ?? '';
    const secondGroup = second.islandGroupLabel?.trim() ?? '';
    return (
      compareIslandGroupLabels(firstGroup, secondGroup) ||
      first.name.localeCompare(second.name, 'id-ID')
    );
  });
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

function matchesRegion(
  placeName: string,
  selectedName: string,
  level: CompetitorRegionLevel
): boolean {
  if (selectedName === 'Belum diketahui') {
    return placeName === selectedName;
  }
  if (level === 'provinsi') {
    return normalizeProvinceKey(placeName) === normalizeProvinceKey(selectedName);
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
  onShowCountryMap,
  onRowClick,
}: {
  level: CompetitorRegionLevel;
  rows: CompetitorRegionRow[];
  selectedName: string | null;
  emptyMessage: string;
  onShowMap: (row: CompetitorRegionRow) => void;
  onShowCountryMap?: () => void;
  onRowClick: (row: CompetitorRegionRow) => void;
}) {
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  const columns: DataTableColumn<CompetitorRegionRow>[] = [
    {
      key: 'name',
      header: REGION_HEADERS[level],
      summary: 'Total',
      render: (row) => (
        <span
          className={`block truncate text-left ${
            level === 'provinsi' ? 'pl-2 font-normal' : 'font-semibold'
          }`}
          title={row.name}
        >
          {row.name}
        </span>
      ),
    },
    {
      key: 'total',
      header: 'Total outlet',
      summary: (
        <span className="block text-right">{formatNumber(total)}</span>
      ),
      render: (row) => (
        <span
          className={`block ${
            level === 'provinsi' ? 'pl-2 text-left' : 'text-center'
          }`}
        >
          {formatNumber(row.total)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      summary: onShowCountryMap ? (
        <div className="-mx-2 flex h-10 items-center justify-center">
          <Button
            type="button"
            variant="secondary"
            className="m-0 h-5 w-5 shrink-0 p-0"
            aria-label="Tampilkan peta seluruh Indonesia"
            title="Tampilkan peta seluruh Indonesia"
            onClick={onShowCountryMap}
          >
            <MapPinned className="h-3 w-3" aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <span className="block text-center" />
      ),
      sticky: true,
      render: (row) => {
        return (
          <div
            className={`flex items-center ${
              level === 'provinsi'
                ? 'pl-2 justify-start'
                : 'justify-center'
            }`}
          >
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
        groupSummary={
          level === 'provinsi'
            ? (groupLabel, groupRows) => [
                <span className="block text-left">{groupLabel}</span>,
                <span className="block text-left">
                  {formatNumber(
                    groupRows.reduce((sum, row) => sum + row.total, 0)
                  )}
                </span>,
                null,
              ]
            : undefined
        }
        selectedRowKey={selectedName}
        onRowClick={onRowClick}
        stickyHeader
        showSearch={false}
        scrollTestId={`competitor-${level}-scroll`}
        scrollContainerClassName="max-h-[340px] [&_th]:whitespace-pre-line [&_td]:whitespace-normal [&_th]:text-[10px] [&_td]:text-[10px] [&_th]:px-1 [&_td]:px-1 [&_th]:border [&_td]:border [&_th]:border-border [&_td]:border-border [&_th]:bg-muted [&_th]:font-semibold [&_th]:text-foreground [&_th]:text-left [&_td:nth-child(2)]:text-right [&_td:first-child]:bg-muted/40 max-md:[&_table]:w-full max-md:[&_th]:w-auto max-md:[&_td]:w-auto max-md:[&_th]:max-w-[8rem] max-md:[&_td]:max-w-[8rem] [&_table]:table-auto [&_th]:w-max [&_td]:w-max [&_th]:max-w-[12rem] [&_td]:max-w-[12rem] [&_th:last-child]:w-8 [&_td:last-child]:w-6 [&_th:last-child]:p-0 [&_td:last-child]:p-0 [&_th:last-child]:m-0 [&_td:last-child]:m-0 [&_th:last-child]:pl-1 [&_thead_tr:nth-child(2)_th:last-child]:sticky [&_thead_tr:nth-child(2)_th:last-child]:right-0 [&_thead_tr:nth-child(2)_th:last-child]:z-30"
        emptyMessage={emptyMessage}
        emptyTestId={`competitor-${level}-empty`}
      />
    </section>
  );
}

function normalizeBrandName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('id-ID');
}

export function CompetitorAnalysis({
  provinces,
}: CompetitorAnalysisProps) {
  const competitorsQuery = useCompetitorsQuery(true);
  const {
    loadPlacesForCompetitor,
    syncPlaces,
    isSyncing,
    removePlace,
    isDeletingPlace,
  } = useCompetitorPlacesFetcher();
  const competitors = useMemo(
    () => competitorsQuery.data ?? [],
    [competitorsQuery.data]
  );

  const [competitorName, setCompetitorName] = useState('');
  const [selectedCompetitor, setSelectedCompetitor] =
    useState<Competitor | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [submittedName, setSubmittedName] = useState('');
  const [places, setPlaces] = useState<CompetitorPlace[]>([]);
  const [progress, setProgress] = useState<CompetitorSearchProgress | null>(
    null
  );
  const [checkingSaved, setCheckingSaved] = useState(false);
  const [activeAction, setActiveAction] = useState<'search' | 'refresh' | null>(
    null
  );
  const [dataSource, setDataSource] = useState<
    'database' | 'google_saved' | 'google_refreshed' | null
  >(null);
  const [syncSummary, setSyncSummary] = useState<{
    created: number;
    updated: number;
    skipped: number;
    total: number;
  } | null>(null);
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
  const comboboxRef = useRef<HTMLDivElement | null>(null);
  const isLoading =
    checkingSaved || progress !== null || isSyncing || isDeletingPlace;

  const normalizedQuery = normalizeBrandName(competitorName);
  const filteredCompetitors = useMemo(() => {
    if (!normalizedQuery) {
      return competitors;
    }
    return competitors.filter((item) =>
      normalizeBrandName(item.name).includes(normalizedQuery)
    );
  }, [competitors, normalizedQuery]);

  const matchedCompetitor = useMemo(() => {
    if (!normalizedQuery) {
      return null;
    }
    return (
      competitors.find(
        (item) => normalizeBrandName(item.name) === normalizedQuery
      ) ?? null
    );
  }, [competitors, normalizedQuery]);

  const effectiveCompetitor = useMemo(() => {
    if (
      selectedCompetitor &&
      normalizeBrandName(selectedCompetitor.name) === normalizedQuery
    ) {
      return selectedCompetitor;
    }
    return matchedCompetitor;
  }, [matchedCompetitor, normalizedQuery, selectedCompetitor]);
  const hasCurrentSearchSelection = Boolean(
    submittedName &&
      effectiveCompetitor &&
      normalizeBrandName(submittedName) ===
        normalizeBrandName(effectiveCompetitor.name)
  );

  useEffect(
    () => () => {
      searchController.current?.abort();
    },
    []
  );

  const runCompetitorSearch = async (forceRefresh: boolean) => {
    const targetCompetitor = effectiveCompetitor;
    if (!targetCompetitor) {
      setError(
        competitorName.trim()
          ? 'Kompetitor tidak ditemukan di Master Kompetitor. Pilih dari daftar atau tambahkan di tab Master Kompetitor.'
          : 'Pilih atau ketik nama kompetitor dari Master Kompetitor terlebih dahulu.'
      );
      return;
    }

    searchController.current?.abort();
    const controller = new AbortController();
    searchController.current = controller;

    setError(null);
    setFailedRegions([]);
    setPlaces([]);
    setDataSource(null);
    setSyncSummary(null);
    setSelectedCompetitor(targetCompetitor);
    setCompetitorName(targetCompetitor.name);
    setDropdownOpen(false);
    setSubmittedName(targetCompetitor.name);
    setSelectedProvince(null);
    setSelectedDistrict(null);
    setSelectedSubdistrict(null);
    setActiveAction(forceRefresh ? 'refresh' : 'search');

    try {
      if (!forceRefresh) {
        setCheckingSaved(true);
        const savedRecords = await loadPlacesForCompetitor(targetCompetitor.id);
        if (controller.signal.aborted) {
          return;
        }
        setCheckingSaved(false);

        if (savedRecords.length > 0) {
          const matchingSavedPlaces = savedRecords
            .filter((record) =>
              matchesCompetitorBrandName(record.name, targetCompetitor.name)
            )
            .map((record) => toCompetitorPlaceFromRecord(record, provinces));

          if (matchingSavedPlaces.length > 0) {
            setPlaces(matchingSavedPlaces);
            setDataSource('database');
            return;
          }
        }
      }

      const apiKey = import.meta.env.VITE_GOOGLE_MAP_API_KEY ?? '';
      const result = await searchCompetitorPlacesByProvince(
        targetCompetitor.name,
        provinces,
        apiKey,
        setProgress,
        setPlaces,
        controller.signal
      );
      if (controller.signal.aborted) {
        return;
      }
      setFailedRegions(result.failedRegions);
      setProgress(null);

      const synced = await syncPlaces({
        competitor_id: targetCompetitor.id,
        update_existing: true,
        places: result.places.map((place) =>
          toSyncCompetitorPlaceInput(place, provinces)
        ),
      });
      if (controller.signal.aborted) {
        return;
      }
      setPlaces(
        synced.data
          .filter((record) =>
            matchesCompetitorBrandName(record.name, targetCompetitor.name)
          )
          .map((record) => toCompetitorPlaceFromRecord(record, provinces))
      );
      setSyncSummary(synced.meta);
      setDataSource(forceRefresh ? 'google_refreshed' : 'google_saved');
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
        setCheckingSaved(false);
        setProgress(null);
        setActiveAction(null);
      }
      if (searchController.current === controller) {
        searchController.current = null;
      }
    }
  };

  const handleSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await runCompetitorSearch(false);
  };

  const provinceRows = submittedName
    ? getProvinceRows(places, provinces)
    : [];
  const provincePlaces = selectedProvince
    ? places.filter((place) =>
        matchesRegion(place.regions.provinsi, selectedProvince, 'provinsi')
      )
    : [];
  const districtRows = selectedProvince
    ? getRegionRows(provincePlaces, 'kabupaten')
    : [];
  const districtPlaces = selectedDistrict
    ? provincePlaces.filter((place) =>
        matchesRegion(place.regions.kabupaten, selectedDistrict, 'kabupaten')
      )
    : [];
  const subdistrictRows = selectedDistrict
    ? getRegionRows(districtPlaces, 'kecamatan')
    : [];
  const subdistrictPlaces = selectedSubdistrict
    ? districtPlaces.filter((place) =>
        matchesRegion(place.regions.kecamatan, selectedSubdistrict, 'kecamatan')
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
        matchesRegion(place.regions[level], row.name, level)
      ),
    });
  };
  const handleDeletePlace = async (place: CompetitorPlace) => {
    if (typeof place.recordId !== 'number') {
      throw new Error('Lokasi kompetitor belum tersimpan di database.');
    }

    await removePlace(place.recordId);
    setPlaces((currentPlaces) =>
      currentPlaces.filter((currentPlace) => currentPlace.id !== place.id)
    );
    setMapSelection((currentSelection) =>
      currentSelection
        ? {
            ...currentSelection,
            places: currentSelection.places.filter(
              (currentPlace) => currentPlace.id !== place.id
            ),
          }
        : currentSelection
    );
  };

  return (
    <section role="tabpanel" aria-label="Potensi Kompetitor" className="space-y-4">
      <form className="flex flex-wrap items-end gap-3" onSubmit={handleSearch}>
        <div
          ref={comboboxRef}
          className="relative flex min-w-[16rem] flex-1 flex-col gap-1"
        >
          <label
            htmlFor="competitor-search-input"
            className="text-sm font-medium"
          >
            Nama kompetitor
          </label>
          <input
            id="competitor-search-input"
            type="text"
            role="combobox"
            aria-label="Nama kompetitor"
            aria-expanded={dropdownOpen}
            aria-controls="competitor-options-listbox"
            aria-autocomplete="list"
            autoComplete="off"
            value={competitorName}
            onFocus={() => setDropdownOpen(true)}
            onBlur={() => {
              window.setTimeout(() => setDropdownOpen(false), 120);
            }}
            onChange={(event) => {
              const nextValue = event.target.value;
              setCompetitorName(nextValue);
              setDropdownOpen(true);
              if (
                selectedCompetitor &&
                normalizeBrandName(selectedCompetitor.name) !==
                  normalizeBrandName(nextValue)
              ) {
                setSelectedCompetitor(null);
              }
            }}
            placeholder="Ketik & pilih kompetitor (contoh: Nescafe)"
            className="h-10 rounded-lg border border-input bg-background px-3 text-sm font-normal text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {dropdownOpen && !isLoading && (
            <ul
              id="competitor-options-listbox"
              role="listbox"
              aria-label="Daftar Master Kompetitor"
              className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-lg border border-border bg-background p-1 shadow-lg"
            >
              {competitorsQuery.isLoading ? (
                <li className="px-3 py-2 text-xs text-muted-foreground">
                  Memuat daftar kompetitor...
                </li>
              ) : filteredCompetitors.length === 0 ? (
                <li className="px-3 py-2 text-xs text-muted-foreground">
                  {competitors.length === 0
                    ? 'Belum ada kompetitor di Master Kompetitor.'
                    : 'Tidak ada kompetitor yang cocok di Master Kompetitor.'}
                </li>
              ) : (
                filteredCompetitors.map((comp) => {
                  const isSelected = effectiveCompetitor?.id === comp.id;
                  return (
                    <li key={comp.id} role="presentation">
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          setSelectedCompetitor(comp);
                          setCompetitorName(comp.name);
                          setDropdownOpen(false);
                          setError(null);
                        }}
                        className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-muted ${
                          isSelected ? 'bg-muted font-semibold' : ''
                        }`}
                      >
                        <span>{comp.name}</span>
                        {comp.places_count !== undefined && (
                          <span className="text-xs text-muted-foreground">
                            {comp.places_count.toLocaleString('id-ID')} lokasi
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          )}
        </div>
        <Button type="submit" className="h-10" disabled={isLoading}>
          {activeAction === 'search' && isLoading
            ? checkingSaved
              ? 'Memeriksa data...'
              : isSyncing
                ? 'Menyimpan...'
                : 'Mencari...'
            : 'Cari kompetitor'}
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="h-10 gap-1.5"
          disabled={isLoading || !effectiveCompetitor}
          onClick={() => void runCompetitorSearch(true)}
        >
          <RefreshCw
            className={`h-4 w-4 ${
              activeAction === 'refresh' && isLoading ? 'animate-spin' : ''
            }`}
            aria-hidden="true"
          />
          {activeAction === 'refresh' && isLoading
            ? isSyncing
              ? 'Menyimpan...'
              : 'Menyegarkan...'
            : 'Refresh Kompetitor'}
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
      {hasCurrentSearchSelection && !isLoading && !error && (
        <p className="text-sm text-muted-foreground">
          {places.length.toLocaleString('id-ID')} hasil ditemukan untuk "
          {submittedName}"
          {dataSource === 'database'
            ? ' dari data tersimpan.'
            : ` di ${provinces.length} provinsi.`}
        </p>
      )}
      {hasCurrentSearchSelection && !isLoading && dataSource === 'database' && (
        <p className="text-xs text-muted-foreground">
          Menampilkan data lokasi tersimpan dari database. Klik Refresh
          Kompetitor untuk memperbarui dari Google Maps Places API.
        </p>
      )}
      {hasCurrentSearchSelection &&
        !isLoading &&
        (dataSource === 'google_saved' || dataSource === 'google_refreshed') &&
        syncSummary && (
          <p className="text-xs text-muted-foreground">
            Disinkronkan ke database: {syncSummary.created} lokasi baru
            ditambahkan, {syncSummary.updated} diperbarui,{' '}
            {syncSummary.skipped} tidak berubah (total {syncSummary.total}{' '}
            lokasi tersimpan tanpa duplikasi).
          </p>
        )}
      {hasCurrentSearchSelection &&
        (dataSource === null || dataSource !== 'database') && (
          <p className="text-xs text-muted-foreground">
            Semua halaman Google Places dimuat hingga batas 60 hasil per
            pencarian provinsi; total dihitung dari hasil yang diterima dan
            dideduplikasi.
          </p>
        )}
      {hasCurrentSearchSelection && failedRegions.length > 0 && (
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

      {!hasCurrentSearchSelection ? (
        <section
          aria-label="Hasil kompetitor"
          data-testid="competitor-empty-state"
          className="rounded-md px-4 py-8 text-center text-sm text-muted-foreground"
        >
          Cari kompetitor untuk menampilkan hasil
        </section>
      ) : (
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
              level === 'kabupaten' && !selectedProvince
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
                onShowCountryMap={
                  level === 'provinsi'
                    ? () =>
                        setMapSelection({
                          locationPath: ['Seluruh Indonesia'],
                          places,
                        })
                    : undefined
                }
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
      )}
      <CompetitorMapDialog
        isOpen={mapSelection !== null}
        competitorName={submittedName}
        locationPath={mapSelection?.locationPath ?? []}
        places={mapSelection?.places ?? []}
        isDeleting={isDeletingPlace}
        onDeletePlace={handleDeletePlace}
        onClose={() => setMapSelection(null)}
      />
    </section>
  );
}
