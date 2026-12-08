import { useMemo, useState } from 'react';
import type {
  KabupatenKota,
  Kecamatan,
  Kelurahan,
  Provinsi,
  WilayahLevel,
} from '@/api/client';
import {
  Button,
  CardHeader,
  DataTable,
  Modal,
  type DataTableColumn,
} from '@/components/ui';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/shadcn/popover';
import { MapPinned } from 'lucide-react';
import {
  useInfiniteKabupatenKotasQuery,
  useInfiniteKecamatansQuery,
  useInfiniteKelurahansQuery,
  useInfiniteProvinsiQuery,
} from '@/lib/cmoResources';
import {
  MarketPotentialMap,
  type MarketPotentialMapOutlet,
} from '@/modules/CMO/MarketPotentialMap';

type PotentialTab = 'wilayah' | 'kompetitor';
type RegionRecord = Provinsi | KabupatenKota | Kecamatan | Kelurahan;
type RegionLevel = 'provinsi' | 'kabupaten' | 'kecamatan' | 'kelurahan';
interface CompetitorOutlet extends MarketPotentialMapOutlet {
  provinsi_id: number;
  kabupaten_kota_id: number;
  kecamatan_id: number;
  kelurahan_id: number;
}
type MapSelection = {
  region: RegionRecord;
  regionLevel: RegionLevel;
  boundaryLevel: WilayahLevel;
  address: string;
};
type AreaQueryState = {
  hasNextPage?: boolean;
  isError: boolean;
  isFetchNextPageError: boolean;
  isFetchingNextPage: boolean;
  isLoading: boolean;
  error: unknown;
  fetchNextPage: () => Promise<unknown>;
  refetch: () => Promise<unknown>;
};

const REGION_LABELS: Record<RegionLevel, string> = {
  provinsi: 'Provinsi',
  kabupaten: 'Kabupaten/Kota',
  kecamatan: 'Kecamatan',
  kelurahan: 'Kelurahan',
};

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Gagal memuat data wilayah.';
}

function formatNumber(value: number): string {
  return value.toLocaleString('id-ID', { maximumFractionDigits: 2 });
}

const COMPETITOR_OUTLETS: CompetitorOutlet[] = [];

function AreaTable<T extends RegionRecord>({
  columns,
  data,
  onRowClick,
  query,
  selectedRowKey,
  testId,
  emptyMessage,
}: {
  columns: DataTableColumn<T>[];
  data: T[];
  onRowClick: (row: T) => void;
  query: AreaQueryState;
  selectedRowKey: number | null;
  testId: string;
  emptyMessage: string;
}) {
  if (query.isLoading) {
    return (
      <p role="status" className="py-8 text-center text-sm text-muted-foreground">
        Memuat data...
      </p>
    );
  }
  if (query.isError) {
    return (
      <div className="space-y-2 py-4 text-center">
        <p role="alert" className="text-sm text-destructive">
          {getErrorMessage(query.error)}
        </p>
        <Button
          type="button"
          variant="secondary"
          className="h-8 px-3 text-xs"
          onClick={() => void query.refetch()}
        >
          Coba lagi
        </Button>
      </div>
    );
  }

  const columnWidthClasses =
    columns.length === 4
      ? '[&_th:first-child]:w-[50%] [&_td:first-child]:w-[50%] [&_th:nth-child(2)]:w-[20%] [&_td:nth-child(2)]:w-[20%] [&_th:nth-child(3)]:w-[20%] [&_td:nth-child(3)]:w-[20%]'
      : '[&_th:first-child]:w-[65%] [&_td:first-child]:w-[65%] [&_th:nth-child(2)]:w-[25%] [&_td:nth-child(2)]:w-[25%]';
  const actionColumnClasses =
    '[&_th:last-child]:w-6 [&_td:last-child]:w-6 [&_th:last-child]:p-0 [&_td:last-child]:p-0 [&_th:last-child]:m-0 [&_td:last-child]:m-0';

  return (
    <div className="min-w-0 overflow-x-auto">
      <div className="max-md:min-w-[430px]">
        <DataTable
          columns={columns}
          data={data}
          rowKey={(row) => row.id}
          selectedRowKey={selectedRowKey}
          onRowClick={onRowClick}
          stickyHeader
          showSearch={false}
          scrollTestId={`${testId}-scroll`}
          scrollContainerClassName={`max-h-[340px] [&_table]:w-full [&_table]:table-fixed [&_th]:whitespace-normal [&_td]:whitespace-normal [&_th]:text-[10px] [&_td]:text-[10px] [&_th]:px-1 [&_td]:px-1 ${columnWidthClasses} ${actionColumnClasses}`}
          hasMore={Boolean(query.hasNextPage) && !query.isFetchNextPageError}
          onLoadMore={() => {
            if (query.hasNextPage && !query.isFetchingNextPage) {
              void query.fetchNextPage();
            }
          }}
          isLoadingMore={query.isFetchingNextPage}
          loadMoreError={
            query.isFetchNextPageError
              ? getErrorMessage(query.error)
              : null
          }
          onRetryLoadMore={() => {
            void (query.isFetchNextPageError
              ? query.fetchNextPage()
              : query.refetch());
          }}
          emptyMessage={emptyMessage}
          emptyTestId={`${testId}-empty`}
        />
      </div>
    </div>
  );
}

function RegionSection<T extends RegionRecord>({
  areaLevel,
  columns,
  data,
  onRowClick,
  query,
  selectedRowKey,
  testId,
  emptyMessage,
}: {
  areaLevel: RegionLevel;
  columns: DataTableColumn<T>[];
  data: T[];
  onRowClick: (row: T) => void;
  query: AreaQueryState;
  selectedRowKey: number | null;
  testId: string;
  emptyMessage: string;
}) {
  return (
    <section aria-label={REGION_LABELS[areaLevel]} className="min-w-0">
      <AreaTable
        columns={columns}
        data={data}
        onRowClick={onRowClick}
        query={query}
        selectedRowKey={selectedRowKey}
        testId={testId}
        emptyMessage={emptyMessage}
      />
    </section>
  );
}

function getOutletCount(
  outlets: CompetitorOutlet[],
  region: RegionRecord,
  regionLevel: RegionLevel
): number {
  return outlets.filter((outlet) => {
    if (regionLevel === 'provinsi') {
      return outlet.provinsi_id === region.id;
    }
    if (regionLevel === 'kabupaten') {
      return outlet.kabupaten_kota_id === region.id;
    }
    if (regionLevel === 'kecamatan') {
      return outlet.kecamatan_id === region.id;
    }
    return outlet.kelurahan_id === region.id;
  }).length;
}

export default function CmoAnalisisPotensiPage() {
  const [activeTab, setActiveTab] = useState<PotentialTab>('wilayah');
  const [populationDivisor, setPopulationDivisor] = useState('1');
  const [selectedProvinsiId, setSelectedProvinsiId] = useState<number | null>(
    null
  );
  const [selectedKabupatenId, setSelectedKabupatenId] = useState<number | null>(
    null
  );
  const [selectedKecamatanId, setSelectedKecamatanId] = useState<number | null>(
    null
  );
  const [selectedKelurahanId, setSelectedKelurahanId] = useState<number | null>(
    null
  );
  const [mapSelection, setMapSelection] = useState<MapSelection | null>(null);
  const [ratingSort, setRatingSort] = useState<'desc' | 'asc'>('desc');
  const [selectedOutletId, setSelectedOutletId] = useState<number | null>(null);
  const [outletPopoverOpen, setOutletPopoverOpen] = useState(false);

  const provinsiQuery = useInfiniteProvinsiQuery('', true);
  const kabupatenQuery = useInfiniteKabupatenKotasQuery(
    selectedProvinsiId,
    '',
    selectedProvinsiId !== null
  );
  const kecamatanQuery = useInfiniteKecamatansQuery(
    selectedKabupatenId,
    '',
    selectedKabupatenId !== null
  );
  const kelurahanQuery = useInfiniteKelurahansQuery(
    selectedKecamatanId,
    '',
    selectedKecamatanId !== null
  );

  const provinsiRows = useMemo(
    () => provinsiQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [provinsiQuery.data]
  );
  const kabupatenRows = useMemo(
    () => kabupatenQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [kabupatenQuery.data]
  );
  const kecamatanRows = useMemo(
    () => kecamatanQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [kecamatanQuery.data]
  );
  const kelurahanRows = useMemo(
    () => kelurahanQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [kelurahanQuery.data]
  );

  const selectedProvinsi =
    provinsiRows.find((region) => region.id === selectedProvinsiId) ?? null;
  const selectedKabupaten =
    kabupatenRows.find((region) => region.id === selectedKabupatenId) ?? null;
  const selectedKecamatan =
    kecamatanRows.find((region) => region.id === selectedKecamatanId) ?? null;
  const divisor = Number(populationDivisor);

  const sortedCompetitorOutlets = useMemo(
    () =>
      [...COMPETITOR_OUTLETS].sort((first, second) => {
        const firstRating = first.rating ?? Number.NEGATIVE_INFINITY;
        const secondRating = second.rating ?? Number.NEGATIVE_INFINITY;
        return ratingSort === 'desc'
          ? secondRating - firstRating
          : firstRating - secondRating;
      }),
    [ratingSort]
  );

  const selectRegion = (row: RegionRecord, level: RegionLevel) => {
    if (level === 'provinsi') {
      setSelectedProvinsiId(row.id);
      setSelectedKabupatenId(null);
      setSelectedKecamatanId(null);
      setSelectedKelurahanId(null);
    } else if (level === 'kabupaten') {
      setSelectedKabupatenId(row.id);
      setSelectedKecamatanId(null);
      setSelectedKelurahanId(null);
    } else if (level === 'kecamatan') {
      setSelectedKecamatanId(row.id);
      setSelectedKelurahanId(null);
    } else {
      setSelectedKelurahanId(row.id);
    }
  };

  const areaColumns = <T extends RegionRecord>(
    level: RegionLevel,
    path: string[]
  ): DataTableColumn<T>[] => [
    {
      key: 'name',
      header: REGION_LABELS[level],
      render: (row) => (
        <span className="block truncate" title={row.name}>
          {row.name}
        </span>
      ),
    },
    ...(activeTab === 'wilayah'
      ? [
          {
            key: 'population',
            header: 'Jumlah populasi',
            render: (row: T) =>
              row.sum_population == null
                ? '—'
                : formatNumber(row.sum_population),
          },
          {
            key: 'potential',
            header: 'Nilai potensi',
            render: (row: T) =>
              row.sum_population == null ||
              !Number.isFinite(divisor) ||
              divisor <= 0
                ? '—'
                : formatNumber(row.sum_population / divisor),
          },
        ]
      : [
          {
            key: 'outlet_count',
            header: 'Jumlah outlet',
            render: (row: T) => (
              <span aria-label="Data outlet kompetitor belum tersedia">
                {getOutletCount(COMPETITOR_OUTLETS, row, level) || '—'}
              </span>
            ),
          },
        ]),
    {
      key: 'actions',
      header: 'Aksi',
      sticky: true,
      render: (row) => {
        const regionPath = [...path, row.name];
        return (
          <div className="flex items-center justify-center">
            <Button
              type="button"
              variant="secondary"
              className="m-0 h-5 w-5 shrink-0 p-0"
              aria-label={`Tampilkan peta ${row.name}`}
              title="Tampilkan peta"
              onClick={(event) => {
                event.stopPropagation();
                setMapSelection({
                  region: row,
                  regionLevel: level,
                  boundaryLevel:
                    level === 'kabupaten' ? 'kabupaten_kota' : level,
                  address: regionPath.join(', '),
                });
              }}
            >
              <MapPinned className="h-3 w-3" aria-hidden="true" />
            </Button>
          </div>
        );
      },
    },
  ];

  const sharedPath = [
    selectedProvinsi?.name,
    selectedKabupaten?.name,
    selectedKecamatan?.name,
  ].filter((name): name is string => Boolean(name));
  const activeOutlet =
    sortedCompetitorOutlets.find(
      (outlet) => outlet.id === selectedOutletId
    ) ?? null;

  return (
    <div className="space-y-5">
      <CardHeader
        eyebrow="CMO / Analisis Potensi"
        title="Analisis potensi wilayah"
        subtitle="Jelajahi populasi dan sebaran outlet berdasarkan tingkat wilayah."
      />

      <div
        role="tablist"
        aria-label="Jenis analisis potensi"
        className="flex flex-wrap gap-1 border-b border-border"
      >
        {([
          ['wilayah', 'Potensi Wilayah'],
          ['kompetitor', 'Potensi Kompetitor'],
        ] as const).map(([tab, title]) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            data-testid={`potential-tab-${tab}`}
            className={`rounded-t-lg border px-4 py-2 text-sm ${
              activeTab === tab
                ? 'border-border border-b-background bg-background font-semibold text-primary'
                : 'border-transparent bg-muted/50 text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setActiveTab(tab)}
          >
            {title}
          </button>
        ))}
      </div>

      {activeTab === 'wilayah' ? (
        <section
          role="tabpanel"
          aria-label="Potensi Wilayah"
          className="space-y-4"
        >
          <label className="flex flex-wrap items-center gap-3 text-sm font-medium">
            Pembagi nilai potensi
            <input
              type="number"
              min="0.01"
              step="any"
              value={populationDivisor}
              onChange={(event) => setPopulationDivisor(event.target.value)}
              aria-label="Pembagi nilai potensi"
              data-testid="population-divisor"
              className="h-10 w-40 rounded-lg border border-input bg-background px-3 text-sm font-normal text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <span className="text-xs font-normal text-muted-foreground">
              Nilai potensi = jumlah populasi ÷ pembagi
            </span>
          </label>
          <div
            data-testid="potential-sections-grid"
            className="grid min-w-0 grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-4"
          >
            <RegionSection
              areaLevel="provinsi"
              columns={areaColumns('provinsi', [])}
              data={provinsiRows}
              onRowClick={(row) => selectRegion(row, 'provinsi')}
              query={provinsiQuery}
              selectedRowKey={selectedProvinsiId}
              testId="potential-provinsi"
              emptyMessage="Belum ada data provinsi."
            />
            <RegionSection
              areaLevel="kabupaten"
              columns={areaColumns(
                'kabupaten',
                selectedProvinsi ? [selectedProvinsi.name] : []
              )}
              data={kabupatenRows}
              onRowClick={(row) => selectRegion(row, 'kabupaten')}
              query={kabupatenQuery}
              selectedRowKey={selectedKabupatenId}
              testId="potential-kabupaten"
              emptyMessage={
                selectedProvinsi
                  ? 'Belum ada data kabupaten/kota.'
                  : 'Pilih provinsi untuk membuka daftar.'
              }
            />
            <RegionSection
              areaLevel="kecamatan"
              columns={areaColumns('kecamatan', sharedPath.slice(0, 2))}
              data={kecamatanRows}
              onRowClick={(row) => selectRegion(row, 'kecamatan')}
              query={kecamatanQuery}
              selectedRowKey={selectedKecamatanId}
              testId="potential-kecamatan"
              emptyMessage={
                selectedKabupaten
                  ? 'Belum ada data kecamatan.'
                  : 'Pilih kabupaten/kota untuk membuka daftar.'
              }
            />
            <RegionSection
              areaLevel="kelurahan"
              columns={areaColumns('kelurahan', sharedPath)}
              data={kelurahanRows}
              onRowClick={(row) => selectRegion(row, 'kelurahan')}
              query={kelurahanQuery}
              selectedRowKey={selectedKelurahanId}
              testId="potential-kelurahan"
              emptyMessage={
                selectedKecamatan
                  ? 'Belum ada data kelurahan.'
                  : 'Pilih kecamatan untuk membuka daftar.'
              }
            />
          </div>
        </section>
      ) : (
        <section
          role="tabpanel"
          aria-label="Potensi Kompetitor"
          className="space-y-4"
        >
          <p
            role="status"
            className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100"
          >
            Data outlet kompetitor dan rating belum tersedia melalui API.
            Jumlah outlet ditampilkan sebagai tidak tersedia sampai backend
            menyediakan data tersebut.
          </p>
          <div
            data-testid="competitor-sections-grid"
            className="grid min-w-0 grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-4"
          >
            <RegionSection
              areaLevel="provinsi"
              columns={areaColumns('provinsi', [])}
              data={provinsiRows}
              onRowClick={(row) => selectRegion(row, 'provinsi')}
              query={provinsiQuery}
              selectedRowKey={selectedProvinsiId}
              testId="competitor-provinsi"
              emptyMessage="Belum ada data provinsi."
            />
            <RegionSection
              areaLevel="kabupaten"
              columns={areaColumns(
                'kabupaten',
                selectedProvinsi ? [selectedProvinsi.name] : []
              )}
              data={kabupatenRows}
              onRowClick={(row) => selectRegion(row, 'kabupaten')}
              query={kabupatenQuery}
              selectedRowKey={selectedKabupatenId}
              testId="competitor-kabupaten"
              emptyMessage={
                selectedProvinsi
                  ? 'Belum ada data kabupaten/kota.'
                  : 'Pilih provinsi untuk membuka daftar.'
              }
            />
            <RegionSection
              areaLevel="kecamatan"
              columns={areaColumns('kecamatan', sharedPath.slice(0, 2))}
              data={kecamatanRows}
              onRowClick={(row) => selectRegion(row, 'kecamatan')}
              query={kecamatanQuery}
              selectedRowKey={selectedKecamatanId}
              testId="competitor-kecamatan"
              emptyMessage={
                selectedKabupaten
                  ? 'Belum ada data kecamatan.'
                  : 'Pilih kabupaten/kota untuk membuka daftar.'
              }
            />
            <RegionSection
              areaLevel="kelurahan"
              columns={areaColumns('kelurahan', sharedPath)}
              data={kelurahanRows}
              onRowClick={(row) => selectRegion(row, 'kelurahan')}
              query={kelurahanQuery}
              selectedRowKey={selectedKelurahanId}
              testId="competitor-kelurahan"
              emptyMessage={
                selectedKecamatan
                  ? 'Belum ada data kelurahan.'
                  : 'Pilih kecamatan untuk membuka daftar.'
              }
            />
          </div>
        </section>
      )}

      <Modal
        isOpen={mapSelection !== null}
        backdropClassName="p-0"
        title={
          mapSelection
            ? `${activeTab === 'wilayah' ? 'Peta wilayah' : 'Peta kompetitor'} — ${REGION_LABELS[mapSelection.regionLevel]} ${mapSelection.region.name}`
            : 'Peta wilayah'
        }
        subtitle={mapSelection?.address}
        testId="potential-map-modal"
        maxWidthClass="max-w-none"
        dialogClassName="h-dvh max-h-dvh w-screen rounded-none"
        bodyClassName="min-h-0 flex-1 overflow-hidden p-3"
        onClose={() => {
          setMapSelection(null);
          setSelectedOutletId(null);
          setOutletPopoverOpen(false);
        }}
      >
        {mapSelection && (
          activeTab === 'wilayah' ? (
            <MarketPotentialMap
              regionAddress={mapSelection.address}
              boundaryLevel={mapSelection.boundaryLevel}
              boundaryCode={mapSelection.region.code}
              outlets={[]}
            />
          ) : (
            <div className="grid min-h-0 min-w-0 flex-1 grid-cols-1 grid-rows-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-4 overflow-hidden lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:grid-rows-1">
              <section className="flex min-h-0 min-w-0 flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold">Daftar outlet</h3>
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    Urutkan rating
                    <select
                      value={ratingSort}
                      disabled={COMPETITOR_OUTLETS.length === 0}
                      onChange={(event) =>
                        setRatingSort(event.target.value as 'desc' | 'asc')
                      }
                      className="h-9 rounded-md border border-input bg-background px-2 text-foreground disabled:cursor-not-allowed disabled:opacity-60"
                      aria-label="Urutkan outlet berdasarkan rating"
                    >
                      <option value="desc">Tertinggi</option>
                      <option value="asc">Terendah</option>
                    </select>
                  </label>
                </div>
                <div className="min-h-0 flex-1 space-y-2 overflow-y-auto rounded-lg border border-border p-2">
                  {sortedCompetitorOutlets.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      Daftar outlet kompetitor belum tersedia.
                    </p>
                  ) : (
                    sortedCompetitorOutlets.map((outlet) => (
                      <Popover
                        key={outlet.id}
                        open={
                          selectedOutletId === outlet.id && outletPopoverOpen
                        }
                        onOpenChange={(open) => {
                          setOutletPopoverOpen(open);
                          if (!open) {
                            setSelectedOutletId(null);
                          }
                        }}
                      >
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            onClick={() => setSelectedOutletId(outlet.id)}
                            className={`w-full rounded-lg border p-3 text-left ${
                              selectedOutletId === outlet.id
                                ? 'border-primary bg-primary/5'
                                : 'border-border hover:bg-muted/50'
                            }`}
                          >
                            <span className="block text-sm font-semibold">
                              {outlet.name}
                            </span>
                            <span className="block text-xs text-muted-foreground">
                              {outlet.address}
                            </span>
                            <span className="mt-1 block text-xs">
                              Rating: {outlet.rating ?? '—'}
                            </span>
                          </button>
                        </PopoverTrigger>
                        <PopoverContent align="start" className="max-w-72">
                          <div className="space-y-1">
                            <p className="font-semibold">{outlet.name}</p>
                            <p className="text-sm text-muted-foreground">
                              {outlet.address}
                            </p>
                            <p className="text-sm">
                              Rating: {outlet.rating ?? '—'}
                            </p>
                          </div>
                        </PopoverContent>
                      </Popover>
                    ))
                  )}
                </div>
              </section>
              <section className="flex min-h-0 min-w-0 flex-col gap-2">
                <h3 className="text-sm font-semibold">Peta outlet kompetitor</h3>
                <MarketPotentialMap
                  regionAddress={mapSelection.address}
                  boundaryLevel={mapSelection.boundaryLevel}
                  boundaryCode={mapSelection.region.code}
                  outlets={sortedCompetitorOutlets}
                  onSelectOutlet={(outletId) => {
                    setSelectedOutletId(outletId);
                    setOutletPopoverOpen(true);
                  }}
                />
                {activeOutlet && (
                  <p className="text-xs text-muted-foreground">
                    Outlet terpilih: {activeOutlet.name}
                  </p>
                )}
              </section>
            </div>
          )
        )}
      </Modal>
    </div>
  );
}
