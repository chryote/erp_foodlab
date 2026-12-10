import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  Competitor,
  CompetitorPlaceRecord,
  Provinsi,
  SyncCompetitorPlacesPayload,
} from '@/api/client';
import { CompetitorAnalysis } from '@/modules/cmo/CompetitorAnalysis';
import {
  searchCompetitorPlacesByProvince,
  summarizeCompetitorPlaces,
  type CompetitorPlace,
} from '@/modules/cmo/competitorAnalysisUtils';

const apiMocks = vi.hoisted(() => ({
  competitors: [] as Competitor[],
  savedPlacesByCompetitor: new Map<number, CompetitorPlaceRecord[]>(),
  fetchCompetitors: vi.fn(),
  fetchCompetitorPlaces: vi.fn(),
  syncCompetitorPlaces: vi.fn(),
  deleteCompetitorPlace: vi.fn(),
}));

vi.mock('@/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/client')>();
  return {
    ...actual,
    fetchCompetitors: (...args: unknown[]) => apiMocks.fetchCompetitors(...args),
    fetchCompetitorPlaces: (...args: unknown[]) =>
      apiMocks.fetchCompetitorPlaces(...args),
    syncCompetitorPlaces: (...args: unknown[]) =>
      apiMocks.syncCompetitorPlaces(...args),
    deleteCompetitorPlace: (...args: unknown[]) =>
      apiMocks.deleteCompetitorPlace(...args),
  };
});

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
  );
}

const province = (
  id: number,
  code: string,
  name: string,
  island_group_label: string
): Provinsi => ({ id, code, name, island_group_label });

const place = (
  id: string,
  region: string,
  district: string,
  subdistrict: string,
  village: string
): CompetitorPlace => ({
  id,
  name: `Outlet ${id}`,
  address: 'Indonesia',
  coordinates: null,
  rating: 4.5,
  userRatingsTotal: 10,
  businessStatus: 'OPERATIONAL',
  priceLevel: null,
  openNow: null,
  weekdayHours: [],
  plusCode: null,
  types: ['cafe'],
  mapsUrl: `https://maps.google.com/?query_place_id=${id}`,
  regions: {
    provinsi: region,
    kabupaten: district,
    kecamatan: subdistrict,
    kelurahan: village,
  },
});

function googlePlace(
  id: string,
  provinceName: string,
  districtName: string,
  displayName = `Cafe Rival ${id}`
) {
  return {
    id,
    displayName: { text: displayName },
    formattedAddress: `${districtName}, ${provinceName}, Indonesia`,
    addressComponents: [
      {
        longText: provinceName,
        types: ['administrative_area_level_1'],
      },
      {
        longText: districtName,
        types: ['administrative_area_level_2'],
      },
      {
        longText: 'Kecamatan Tengah',
        types: ['administrative_area_level_3'],
      },
      {
        longText: 'Kelurahan Satu',
        types: ['administrative_area_level_4'],
      },
    ],
    location: { latitude: -6.9, longitude: 107.6 },
    rating: 4.7,
    userRatingCount: 25,
    businessStatus: 'OPERATIONAL',
    types: ['cafe'],
  };
}

describe('competitor analysis', () => {
  beforeEach(() => {
    apiMocks.competitors = [{ id: 1, name: 'Cafe Rival', places_count: 0 }];
    apiMocks.savedPlacesByCompetitor = new Map();
    apiMocks.fetchCompetitors.mockReset().mockImplementation(async () => ({
      data: apiMocks.competitors,
      meta: { count: apiMocks.competitors.length },
    }));
    apiMocks.fetchCompetitorPlaces
      .mockReset()
      .mockImplementation(async (params?: { competitor_id?: number }) => {
        const list = params?.competitor_id
          ? (apiMocks.savedPlacesByCompetitor.get(params.competitor_id) ?? [])
          : [];
        return { data: list, meta: { count: list.length } };
      });
    apiMocks.syncCompetitorPlaces
      .mockReset()
      .mockImplementation(async (payload: SyncCompetitorPlacesPayload) => {
        const competitorId = payload.competitor_id ?? 1;
        const existing =
          apiMocks.savedPlacesByCompetitor.get(competitorId) ?? [];
        const byGoogleId = new Map(
          existing.map((item) => [item.google_place_id, item])
        );
        let created = 0;
        let updated = 0;
        let skipped = 0;
        let nextId = existing.length + 100;

        for (const item of payload.places) {
          const prev = byGoogleId.get(item.google_place_id);
          if (prev) {
            if (payload.update_existing ?? true) {
              byGoogleId.set(item.google_place_id, {
                ...prev,
                ...item,
                provinsi_name: item.provinsi_name ?? prev.provinsi_name,
                kabupaten_name: item.kabupaten_name ?? prev.kabupaten_name,
                kecamatan_name: item.kecamatan_name ?? prev.kecamatan_name,
                kelurahan_name: item.kelurahan_name ?? prev.kelurahan_name,
              });
              updated += 1;
            } else {
              skipped += 1;
            }
          } else {
            byGoogleId.set(item.google_place_id, {
              id: nextId++,
              competitor_id: competitorId,
              google_place_id: item.google_place_id,
              name: item.name,
              address: item.address ?? null,
              latitude: item.latitude ?? null,
              longitude: item.longitude ?? null,
              rating: item.rating ?? null,
              user_ratings_total: item.user_ratings_total ?? null,
              business_status: item.business_status ?? null,
              price_level: item.price_level ?? null,
              open_now: item.open_now ?? null,
              weekday_hours: item.weekday_hours ?? [],
              plus_code: item.plus_code ?? null,
              types: item.types ?? [],
              maps_url: item.maps_url ?? null,
              provinsi_name: item.provinsi_name ?? 'Belum diketahui',
              kabupaten_name: item.kabupaten_name ?? 'Belum diketahui',
              kecamatan_name: item.kecamatan_name ?? 'Belum diketahui',
              kelurahan_name: item.kelurahan_name ?? 'Belum diketahui',
            });
            created += 1;
          }
        }

        const merged = [...byGoogleId.values()];
        apiMocks.savedPlacesByCompetitor.set(competitorId, merged);
        return {
          data: merged,
          competitor: { id: competitorId, name: 'Cafe Rival', places_count: merged.length },
          meta: { created, updated, skipped, total: merged.length },
        };
      });
    apiMocks.deleteCompetitorPlace
      .mockReset()
      .mockImplementation(async (id: number) => {
        for (const [competitorId, records] of apiMocks.savedPlacesByCompetitor) {
          apiMocks.savedPlacesByCompetitor.set(
            competitorId,
            records.filter((record) => record.id !== id)
          );
        }
        return { message: 'Lokasi kompetitor berhasil dihapus.' };
      });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    delete window.google;
  });

  it('shows one prompt when no competitor is selected', () => {
    renderWithQuery(
      <CompetitorAnalysis
        provinces={[province(1, '32', 'Jawa Barat', 'Jawa')]}
      />
    );

    expect(screen.getByTestId('competitor-empty-state')).toHaveTextContent(
      'Cari kompetitor untuk menampilkan hasil'
    );
    expect(
      screen.getAllByText('Cari kompetitor untuk menampilkan hasil')
    ).toHaveLength(1);
    expect(
      screen.queryByTestId('competitor-sections-grid')
    ).not.toBeInTheDocument();
  });

  it('replaces region sections with the prompt when the selection is cleared', async () => {
    apiMocks.savedPlacesByCompetitor.set(1, [
      {
        id: 501,
        competitor_id: 1,
        google_place_id: 'cafe-rival-1',
        name: 'Cafe Rival',
        address: 'Bandung',
        latitude: -6.9,
        longitude: 107.6,
        rating: 4.5,
        user_ratings_total: 10,
        business_status: 'OPERATIONAL',
        price_level: null,
        open_now: null,
        weekday_hours: [],
        plus_code: null,
        types: ['cafe'],
        maps_url: null,
        provinsi_name: 'Jawa Barat',
        kabupaten_name: 'Kota Bandung',
        kecamatan_name: 'Coblong',
        kelurahan_name: 'Dago',
      },
    ]);

    renderWithQuery(
      <CompetitorAnalysis
        provinces={[province(1, '32', 'Jawa Barat', 'Jawa')]}
      />
    );
    await waitFor(() => expect(apiMocks.fetchCompetitors).toHaveBeenCalled());

    const input = screen.getByLabelText('Nama kompetitor');
    fireEvent.change(input, { target: { value: 'Cafe Rival' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cari kompetitor' }));
    expect(
      await screen.findByTestId('competitor-sections-grid')
    ).toBeInTheDocument();

    fireEvent.change(input, { target: { value: '' } });

    expect(screen.getByTestId('competitor-empty-state')).toHaveTextContent(
      'Cari kompetitor untuk menampilkan hasil'
    );
    expect(
      screen.queryByTestId('competitor-sections-grid')
    ).not.toBeInTheDocument();
  });

  it('opens the country map with all province pins from the province total row', async () => {
    vi.stubEnv('VITE_GOOGLE_MAP_API_KEY', 'test-google-key');
    apiMocks.savedPlacesByCompetitor.set(1, [
      {
        id: 501,
        competitor_id: 1,
        google_place_id: 'west-java-cafe',
        name: 'Cafe Rival Bandung',
        address: 'Bandung',
        latitude: -6.9,
        longitude: 107.6,
        rating: 4.5,
        user_ratings_total: 10,
        business_status: 'OPERATIONAL',
        price_level: null,
        open_now: null,
        weekday_hours: [],
        plus_code: null,
        types: ['cafe'],
        maps_url: null,
        provinsi_name: 'Jawa Barat',
        kabupaten_name: 'Kota Bandung',
        kecamatan_name: 'Coblong',
        kelurahan_name: 'Dago',
      },
      {
        id: 502,
        competitor_id: 1,
        google_place_id: 'jakarta-cafe',
        name: 'Cafe Rival Jakarta',
        address: 'Jakarta',
        latitude: -6.2,
        longitude: 106.8,
        rating: 4.2,
        user_ratings_total: 8,
        business_status: 'OPERATIONAL',
        price_level: null,
        open_now: null,
        weekday_hours: [],
        plus_code: null,
        types: ['cafe'],
        maps_url: null,
        provinsi_name: 'DKI Jakarta',
        kabupaten_name: 'Jakarta Selatan',
        kecamatan_name: 'Kebayoran Baru',
        kelurahan_name: 'Senayan',
      },
    ]);

    class CountryMap {
      setCenter = vi.fn();
      setZoom = vi.fn();
      fitBounds = vi.fn();

      constructor(_container: HTMLElement, _options: object) {}
    }
    class CountryBounds {
      extend = vi.fn();
    }
    class CountryMarker {
      static instances: CountryMarker[] = [];
      setMap = vi.fn();

      constructor(
        readonly options: {
          position: { lat: number; lng: number };
          title?: string;
        }
      ) {
        CountryMarker.instances.push(this);
      }

      addListener = vi.fn();
    }
    CountryMarker.instances = [];
    Object.defineProperty(window, 'google', {
      configurable: true,
      value: {
        maps: {
          Map: CountryMap,
          Marker: CountryMarker,
          LatLngBounds: CountryBounds,
        },
      },
    });

    renderWithQuery(
      <CompetitorAnalysis
        provinces={[
          province(1, '32', 'Jawa Barat', 'Jawa'),
          province(2, '31', 'DKI Jakarta', 'Jawa'),
        ]}
      />
    );
    await waitFor(() => expect(apiMocks.fetchCompetitors).toHaveBeenCalled());
    const input = screen.getByLabelText('Nama kompetitor');
    fireEvent.change(input, { target: { value: 'Cafe Rival' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cari kompetitor' }));

    const provinceTable = await screen.findByTestId('competitor-provinsi-scroll');
    const countryMapButton = within(provinceTable).getByRole('button', {
      name: 'Tampilkan peta seluruh Indonesia',
    });
    expect(countryMapButton).toHaveClass('bg-secondary');
    expect(countryMapButton.closest('th')).toHaveClass('!bg-lime-100');
    fireEvent.click(countryMapButton);

    const mapDialog = screen.getByRole('dialog', {
      name: 'Peta kompetitor — Seluruh Indonesia',
    });
    expect(mapDialog).toHaveTextContent('Cafe Rival Bandung');
    expect(mapDialog).toHaveTextContent('Cafe Rival Jakarta');
    expect(mapDialog).toHaveTextContent('2 lokasi');
    await waitFor(() => expect(CountryMarker.instances).toHaveLength(2));
    expect(CountryMarker.instances.map((marker) => marker.options.position)).toEqual([
      { lat: -6.9, lng: 107.6 },
      { lat: -6.2, lng: 106.8 },
    ]);
  });

  it('iterates over provinces, shows progress, and counts outlets at each region level', async () => {
    vi.stubEnv('VITE_GOOGLE_MAP_API_KEY', 'test-google-key');
    const fetchApi = vi.fn(
      async (_url: string, init?: RequestInit) => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        const request = JSON.parse(String(init?.body)) as {
          textQuery: string;
          pageToken?: string;
        };
        const inWestJava = request.textQuery.includes('Jawa Barat');
        const secondWestJavaPlace = googlePlace(
          'west-java-outlet-2',
          'Jawa Barat',
          'Kota Bandung'
        );
        secondWestJavaPlace.rating = 4.9;
        if (inWestJava && !request.pageToken) {
          return new Response(
            JSON.stringify({
              places: [googlePlace('west-java-outlet', 'Jawa Barat', 'Kota Bandung')],
              nextPageToken: 'west-java-page-2',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({
            places: inWestJava
              ? [
                  googlePlace('west-java-outlet', 'Jawa Barat', 'Kota Bandung'),
                  secondWestJavaPlace,
                ]
              : [
                  googlePlace(
                    'jakarta-outlet',
                    'DKI Jakarta',
                    'Jakarta Selatan'
                  ),
                ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
    );
    vi.stubGlobal('fetch', fetchApi);

    renderWithQuery(
      <CompetitorAnalysis
        provinces={[
          province(1, '32', 'Jawa Barat', 'Jawa'),
          province(2, '31', 'DKI Jakarta', 'Jawa'),
        ]}
      />
    );
    const input = screen.getByLabelText('Nama kompetitor');
    fireEvent.focus(input);
    const option = await screen.findByRole('option', { name: /Cafe Rival/ });
    fireEvent.click(option);
    fireEvent.click(screen.getByRole('button', { name: 'Cari kompetitor' }));

    expect(
      await screen.findByText('Mencari Cafe Rival di Jawa Barat (1/2)')
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/3 hasil ditemukan untuk "Cafe Rival"/)
    ).toBeInTheDocument();

    const provinceTable = screen.getByTestId('competitor-provinsi-scroll');
    expect(provinceTable).toHaveClass(
      '[&_thead_tr:nth-child(2)_th:last-child]:sticky',
      '[&_thead_tr:nth-child(2)_th:last-child]:right-0',
      '[&_thead_tr:nth-child(2)_th:last-child]:z-30'
    );
    const provinceTotal = within(provinceTable).getByRole('columnheader', {
      name: '3',
    });
    expect(provinceTotal).toBeInTheDocument();
    const westJavaRow = within(provinceTable).getByRole('row', {
      name: /Jawa Barat/,
    });
    expect(westJavaRow).toHaveTextContent('2');
    expect(within(westJavaRow).getByText('Jawa Barat')).toHaveClass(
      'pl-2',
      'font-normal',
      'text-left'
    );
    expect(
      within(westJavaRow).getAllByRole('cell')[1].querySelector('span')
    ).toHaveClass('pl-2', 'text-left');
    const provinceGroups = within(provinceTable).getAllByTestId(
      'data-table-group-row'
    );
    expect(provinceGroups).toHaveLength(1);
    expect(provinceGroups[0]).toHaveTextContent('Jawa');
    expect(provinceGroups[0].children[0]).toHaveClass('!text-left');
    expect(
      provinceGroups[0].children[0].querySelector('span span')
    ).toHaveClass('text-left');
    expect(provinceGroups[0].children[1]).toHaveTextContent('3');
    expect(provinceGroups[0].children[1]).toHaveClass('!text-left');
    expect(provinceGroups[0].children[1].querySelector('span')).toHaveClass(
      'text-left'
    );
    expect(
      within(westJavaRow)
        .getAllByRole('cell')[2]
        .querySelector('button')
        ?.parentElement
    ).toHaveClass('pl-2', 'justify-start');
    expect(
      within(westJavaRow).queryByText('Jawa')
    ).not.toBeInTheDocument();
    expect(
      within(provinceTable).getByRole('row', { name: /DKI Jakarta/ })
    ).toHaveTextContent('1');
    expect(
      within(provinceTable).getByRole('columnheader', { name: 'Total outlet' })
    ).toBeInTheDocument();
    expect(
      within(provinceTable).getByRole('columnheader', { name: 'Aksi' })
    ).toBeInTheDocument();
    const actionsHeader = within(provinceTable).getByRole('columnheader', {
      name: 'Aksi',
    });
    expect(actionsHeader).toHaveAttribute('rowspan', '1');
    const headerRows = within(provinceTable).getAllByRole('row').slice(0, 2);
    expect(within(headerRows[1]).getAllByRole('columnheader')).toHaveLength(3);
    const countryMapButton = within(headerRows[1]).getByRole('button', {
      name: 'Tampilkan peta seluruh Indonesia',
    });
    expect(countryMapButton).toHaveClass('bg-secondary');
    expect(countryMapButton.closest('th')).toHaveClass('!bg-lime-100');
    expect(
      within(headerRows[1]).getAllByRole('columnheader')[2]
    ).toHaveClass('!bg-lime-100');

    fireEvent.click(
      within(provinceTable).getByRole('row', { name: /Jawa Barat/ })
    );
    const districtTable = screen.getByTestId('competitor-kabupaten-scroll');
    const bandungRow = within(districtTable).getByRole('row', {
      name: /Kota Bandung/,
    });
    expect(bandungRow).toHaveTextContent('2');
    class TestMap {
      setCenter = vi.fn();
      setZoom = vi.fn();
      fitBounds = vi.fn();

      constructor(_container: HTMLElement, _options: object) {}
    }
    class TestBounds {
      extend = vi.fn();
    }
    class TestMarker {
      static instances: TestMarker[] = [];
      setMap = vi.fn();
      listeners = new Map<string, () => void>();
      addListener = vi.fn((event: string, callback: () => void) => {
        this.listeners.set(event, callback);
      });

      constructor(
        readonly options: {
          position: { lat: number; lng: number };
          title?: string;
        }
      ) {
        TestMarker.instances.push(this);
      }

      trigger(event: string) {
        this.listeners.get(event)?.();
      }
    }
    TestMarker.instances = [];
    Object.defineProperty(window, 'google', {
      configurable: true,
      value: {
        maps: {
          Map: TestMap,
          Marker: TestMarker,
          LatLngBounds: TestBounds,
        },
      },
    });
    fireEvent.click(
      within(bandungRow).getByRole('button', {
        name: 'Tampilkan peta Kota Bandung',
      })
    );
    const mapDialog = screen.getByRole('dialog', {
      name: 'Peta kompetitor — Jawa Barat, Kota Bandung',
    });
    expect(mapDialog).toHaveClass('h-dvh', 'max-h-dvh', 'w-screen');
    const mapLayout = within(mapDialog).getByTestId('competitor-map-layout');
    expect(mapLayout).toHaveClass(
      'md:grid-cols-[minmax(0,1fr)_minmax(0,4fr)]'
    );
    expect(
      within(mapLayout).getByTestId('competitor-map-mobile-results')
    ).toHaveClass('md:hidden');
    expect(
      within(mapLayout).getByTestId('competitor-map')
    ).toHaveAttribute('role', 'application');
    await waitFor(() => expect(TestMarker.instances).toHaveLength(2));
    const mobileResults = within(mapLayout).getByTestId(
      'competitor-map-mobile-results'
    );
    const mobileHeader = within(mobileResults).getByRole('heading', {
      name: 'Hasil kompetitor',
    }).parentElement?.parentElement;
    const mapSurface = mobileResults.parentElement;
    if (!mobileHeader || !mapSurface) {
      throw new Error('Mobile competitor map elements were not rendered.');
    }
    Object.defineProperty(mapSurface, 'clientWidth', {
      configurable: true,
      value: 360,
    });
    Object.defineProperty(mapSurface, 'clientHeight', {
      configurable: true,
      value: 640,
    });
    Object.defineProperty(mobileResults, 'offsetWidth', {
      configurable: true,
      value: 260,
    });
    Object.defineProperty(mobileResults, 'offsetHeight', {
      configurable: true,
      value: 320,
    });
    const capturePointer = vi.fn();
    Object.defineProperty(mobileHeader, 'setPointerCapture', {
      configurable: true,
      value: capturePointer,
    });
    const dispatchPointerEvent = (
      type: string,
      properties: Record<string, number>
    ) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.entries(properties).forEach(([key, value]) => {
        Object.defineProperty(event, key, { value });
      });
      fireEvent(mobileHeader, event);
    };
    dispatchPointerEvent('pointerdown', {
      pointerId: 7,
      clientX: 20,
      clientY: 20,
    });
    dispatchPointerEvent('pointermove', {
      pointerId: 7,
      clientX: 90,
      clientY: 100,
    });
    expect(capturePointer).toHaveBeenCalledWith(7);
    expect(mobileResults).toHaveStyle({ left: '82px', top: '92px' });
    dispatchPointerEvent('pointerup', {
      pointerId: 7,
      clientX: 90,
      clientY: 100,
    });

    const sortedItems = within(mobileResults).getAllByRole('button', {
      name: /^Pilih /,
    });
    expect(sortedItems[0]).toHaveAccessibleName('Pilih Cafe Rival west-java-outlet-2');
    expect(sortedItems[1]).toHaveAccessibleName('Pilih Cafe Rival west-java-outlet');

    fireEvent.click(
      within(districtTable).getByRole('row', { name: /Kota Bandung/ })
    );
    const subdistrictTable = screen.getByTestId(
      'competitor-kecamatan-scroll'
    );
    expect(
      within(subdistrictTable).getByRole('row', {
        name: /Kecamatan Tengah/,
      })
    ).toHaveTextContent('2');

    fireEvent.click(
      within(subdistrictTable).getByRole('row', {
        name: /Kecamatan Tengah/,
      })
    );
    expect(
      within(screen.getByTestId('competitor-kelurahan-scroll')).getByRole(
        'row',
        { name: /Kelurahan Satu/ }
      )
    ).toHaveTextContent('2');

    expect(fetchApi).toHaveBeenCalledTimes(3);
    const requestBodies = fetchApi.mock.calls.map(([, init]) => {
      return JSON.parse(String(init?.body)) as Record<string, unknown>;
    });
    expect(requestBodies).toEqual([
      {
        textQuery: 'Cafe Rival in Jawa Barat, Indonesia',
        languageCode: 'id',
        regionCode: 'ID',
        pageSize: 20,
      },
      {
        textQuery: 'Cafe Rival in Jawa Barat, Indonesia',
        languageCode: 'id',
        regionCode: 'ID',
        pageSize: 20,
        pageToken: 'west-java-page-2',
      },
      {
        textQuery: 'Cafe Rival in DKI Jakarta, Indonesia',
        languageCode: 'id',
        regionCode: 'ID',
        pageSize: 20,
      },
    ]);
    expect(fetchApi).toHaveBeenCalledWith(
      'https://places.googleapis.com/v1/places:searchText',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'X-Goog-Api-Key': 'test-google-key',
          'X-Goog-FieldMask': expect.stringMatching(
            /nextPageToken.*places\.addressComponents/
          ),
        }),
        body: JSON.stringify({
          textQuery: 'Cafe Rival in Jawa Barat, Indonesia',
          languageCode: 'id',
          regionCode: 'ID',
          pageSize: 20,
        }),
      })
    );

    fireEvent.click(
      within(mobileResults).getByRole('button', {
        name: 'Minimalkan daftar hasil',
      })
    );
    expect(
      within(mobileResults).getByRole('button', {
        name: 'Tampilkan daftar hasil',
      })
    ).toHaveAttribute('aria-expanded', 'false');
    expect(
      within(mobileResults).queryByRole('button', {
        name: 'Pilih Cafe Rival west-java-outlet-2',
      })
    ).not.toBeInTheDocument();
    act(() => TestMarker.instances[0].trigger('click'));
    const minimizedPopover = await screen.findByTestId(
      'competitor-place-popover'
    );
    expect(
      within(mobileResults).getByRole('button', {
        name: 'Tampilkan daftar hasil',
      })
    ).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(
      within(minimizedPopover).getByRole('button', {
        name: 'Tutup detail Cafe Rival west-java-outlet-2',
      })
    );
    await waitFor(() =>
      expect(screen.queryByTestId('competitor-place-popover')).not.toBeInTheDocument()
    );
    fireEvent.click(
      within(mobileResults).getByRole('button', {
        name: 'Tampilkan daftar hasil',
      })
    );

    const selectedListItem = within(mobileResults)
      .getByRole('button', { name: 'Pilih Cafe Rival west-java-outlet-2' })
      .closest('li');
    if (!selectedListItem) {
      throw new Error('The selected competitor list item was not rendered.');
    }
    const scrollIntoView = vi.fn();
    Object.defineProperty(selectedListItem, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    });
    act(() => TestMarker.instances[0].trigger('click'));
    await waitFor(() =>
      expect(scrollIntoView).toHaveBeenCalledWith({
        block: 'start',
        behavior: 'smooth',
      })
    );
    const placePopover = await screen.findByTestId(
      'competitor-place-popover'
    );
    expect(placePopover).toHaveTextContent('Cafe Rival west-java-outlet-2');
    expect(placePopover).toHaveTextContent('Kota Bandung, Jawa Barat, Indonesia');
    expect(placePopover).toHaveTextContent('4,9');
    expect(
      within(mobileResults).getByRole('button', {
        name: 'Pilih Cafe Rival west-java-outlet-2',
      })
    ).toHaveClass(
      'bg-[var(--competitor-place-selected-background)]',
      'hover:bg-[var(--competitor-place-selected-background)]'
    );
    fireEvent.click(
      within(placePopover).getByRole('button', {
        name: 'Tutup detail Cafe Rival west-java-outlet-2',
      })
    );
    await waitFor(() =>
      expect(screen.queryByTestId('competitor-place-popover')).not.toBeInTheDocument()
    );
    act(() => TestMarker.instances[0].trigger('click'));
    const reopenedPopover = await screen.findByTestId(
      'competitor-place-popover'
    );

    apiMocks.deleteCompetitorPlace.mockRejectedValueOnce(
      new Error('Server gagal menghapus lokasi.')
    );
    fireEvent.click(
      within(reopenedPopover).getByRole('button', {
        name: 'Hapus Cafe Rival west-java-outlet-2',
      })
    );
    let deleteDialog = screen.getByRole('alertdialog');
    fireEvent.click(
      within(deleteDialog).getByRole('button', { name: 'Hapus lokasi' })
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Server gagal menghapus lokasi.'
    );
    expect(screen.getByTestId('competitor-map-modal')).toBeInTheDocument();

    deleteDialog = screen.getByRole('alertdialog');
    fireEvent.click(
      within(deleteDialog).getByRole('button', { name: 'Hapus lokasi' })
    );
    await waitFor(() =>
      expect(apiMocks.deleteCompetitorPlace).toHaveBeenCalledTimes(2)
    );
    await waitFor(() =>
      expect(
        within(mobileResults).queryByRole('button', {
          name: 'Pilih Cafe Rival west-java-outlet-2',
        })
      ).not.toBeInTheDocument()
    );
    expect(screen.getByTestId('competitor-map-modal')).toBeInTheDocument();

    fireEvent.click(
      within(mobileResults).getByRole('button', {
        name: 'Hapus Cafe Rival west-java-outlet',
      })
    );
    deleteDialog = screen.getByRole('alertdialog');
    fireEvent.click(
      within(deleteDialog).getByRole('button', { name: 'Hapus lokasi' })
    );
    await waitFor(() =>
      expect(apiMocks.deleteCompetitorPlace).toHaveBeenCalledTimes(3)
    );
  });

  it('deduplicates place IDs across province batches and reports failures', async () => {
    const duplicatePlace = googlePlace(
      'same-outlet',
      'Jawa Barat',
      'Kota Bandung',
      'Outlet One same-outlet'
    );
    const fetchApi = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ places: [duplicatePlace] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockRejectedValueOnce(new Error('Request failed'));
    vi.stubGlobal('fetch', fetchApi);
    const onProgress = vi.fn();
    const onResults = vi.fn();

    const result = await searchCompetitorPlacesByProvince(
      'Outlet One',
      [province(1, '32', 'Jawa Barat', 'Jawa'), province(2, '31', 'DKI Jakarta', 'Jawa')],
      'test-key',
      onProgress,
      onResults
    );

    expect(result.places).toHaveLength(1);
    expect(result.failedRegions).toEqual(['DKI Jakarta: Request failed']);
    expect(onProgress).toHaveBeenCalledTimes(2);
    expect(onResults).toHaveBeenCalledTimes(1);
    expect(onResults).toHaveBeenLastCalledWith(result.places);
  });

  it('summarizes outlets independently at each administrative level', () => {
    const summaries = summarizeCompetitorPlaces([
      place('1', 'Jawa Barat', 'Kota Bandung', 'Coblong', 'Dago'),
      place('2', 'Jawa Barat', 'Kota Bandung', 'Coblong', 'Lebak Siliwangi'),
      place(
        '3',
        'DKI Jakarta',
        'Jakarta Selatan',
        'Kebayoran Baru',
        'Senayan'
      ),
    ]);

    expect(summaries.provinsi).toEqual([
      { name: 'DKI Jakarta', count: 1 },
      { name: 'Jawa Barat', count: 2 },
    ]);
    expect(summaries.kabupaten).toEqual([
      { name: 'Jakarta Selatan', count: 1 },
      { name: 'Kota Bandung', count: 2 },
    ]);
    expect(summaries.kecamatan).toHaveLength(2);
    expect(summaries.kelurahan).toHaveLength(3);
  });

  it('handles Nescafe/NESCAFE case-insensitively, reuses saved CompetitorPlace data, and updates on Refresh Kompetitor without duplicates', async () => {
    vi.stubEnv('VITE_GOOGLE_MAP_API_KEY', 'test-google-key');
    apiMocks.competitors = [{ id: 7, name: 'Nescafe', places_count: 1 }];
    apiMocks.savedPlacesByCompetitor.set(7, [
      {
        id: 501,
        competitor_id: 7,
        google_place_id: 'nescafe-1',
        name: 'Nescafe Jakarta',
        address: 'Jl. Thamrin, Jakarta',
        latitude: -6.2,
        longitude: 106.8,
        rating: 4.4,
        user_ratings_total: 20,
        business_status: 'OPERATIONAL',
        price_level: null,
        open_now: true,
        weekday_hours: [],
        plus_code: null,
        types: ['cafe'],
        maps_url: 'https://maps.google.com/?query_place_id=nescafe-1',
        provinsi_name: 'DKI Jakarta',
        kabupaten_name: 'Jakarta Pusat',
        kecamatan_name: 'Menteng',
        kelurahan_name: 'Gondangdia',
      },
    ]);

    const fetchApi = vi.fn(async () => {
      const updatedExisting = googlePlace(
        'nescafe-1',
        'DKI Jakarta',
        'Jakarta Pusat'
      );
      updatedExisting.rating = 4.9;
      const newOutlet = googlePlace(
        'nescafe-2',
        'DKI Jakarta',
        'Jakarta Selatan'
      );
      return new Response(
        JSON.stringify({ places: [updatedExisting, newOutlet] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });
    vi.stubGlobal('fetch', fetchApi);

    renderWithQuery(
      <CompetitorAnalysis
        provinces={[province(1, '31', 'DKI Jakarta', 'Jawa')]}
      />
    );

    const input = screen.getByLabelText('Nama kompetitor');
    await waitFor(() => expect(apiMocks.fetchCompetitors).toHaveBeenCalled());
    // User types uppercase NESCAFE -> resolves to Master Competitor "Nescafe"
    fireEvent.change(input, { target: { value: 'NESCAFE' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cari kompetitor' }));

    // Existing CompetitorPlace data is used without calling Google Maps API
    expect(
      await screen.findByText(/1 hasil ditemukan untuk "Nescafe" dari data tersimpan/)
    ).toBeInTheDocument();
    expect(fetchApi).not.toHaveBeenCalled();

    // Clicking Refresh Kompetitor hits Google Maps API and syncs without duplicating nescafe-1
    fireEvent.click(
      screen.getByRole('button', { name: 'Refresh Kompetitor' })
    );

    expect(
      await screen.findByText(/2 hasil ditemukan untuk "Nescafe" di 1 provinsi/)
    ).toBeInTheDocument();
    expect(fetchApi).toHaveBeenCalledTimes(1);
    expect(apiMocks.syncCompetitorPlaces).toHaveBeenCalledWith(
      expect.objectContaining({
        competitor_id: 7,
        update_existing: true,
        places: expect.arrayContaining([
          expect.objectContaining({ google_place_id: 'nescafe-1' }),
          expect.objectContaining({ google_place_id: 'nescafe-2' }),
        ]),
      })
    );
    expect(apiMocks.savedPlacesByCompetitor.get(7)).toHaveLength(2);
  });

  it('consolidates English and variant province names (Lainnya) into canonical database province rows', async () => {
    apiMocks.competitors = [{ id: 8, name: 'Nescafe', places_count: 4 }];
    apiMocks.savedPlacesByCompetitor.set(8, [
      {
        id: 1,
        competitor_id: 8,
        google_place_id: 'en-sulut',
        name: 'Nescafe Manado',
        provinsi_name: 'North Sulawesi',
        kabupaten_name: 'Kota Manado',
        kecamatan_name: 'Wenang',
        kelurahan_name: 'Pinaesaan',
      },
      {
        id: 2,
        competitor_id: 8,
        google_place_id: 'en-papua-tengah',
        name: 'Nescafe Timika',
        provinsi_name: 'Central Papua',
        kabupaten_name: 'Kabupaten Mimika',
        kecamatan_name: 'Mimika Baru',
        kelurahan_name: 'Timika Jaya',
      },
      {
        id: 3,
        competitor_id: 8,
        google_place_id: 'en-jakarta',
        name: 'Nescafe Jakarta',
        provinsi_name: 'Jakarta',
        kabupaten_name: 'Jakarta Selatan',
        kecamatan_name: 'Setiabudi',
        kelurahan_name: 'Karet',
      },
      {
        id: 4,
        competitor_id: 8,
        google_place_id: 'en-west-java',
        name: 'Nescafe Bekasi',
        provinsi_name: 'West Java',
        kabupaten_name: 'Kota Bekasi',
        kecamatan_name: 'Bekasi Selatan',
        kelurahan_name: 'Pekayon Jaya',
      },
    ]);

    renderWithQuery(
      <CompetitorAnalysis
        provinces={[
          province(1, '71', 'Sulawesi Utara', 'Sulawesi'),
          province(2, '94', 'Papua Tengah', 'Papua'),
          province(3, '31', 'Daerah Khusus Ibukota Jakarta', 'Jawa'),
          province(4, '32', 'Jawa Barat', 'Jawa'),
        ]}
      />
    );

    const input = screen.getByLabelText('Nama kompetitor');
    await waitFor(() => expect(apiMocks.fetchCompetitors).toHaveBeenCalled());
    fireEvent.change(input, { target: { value: 'Nescafe' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cari kompetitor' }));

    const provinceTable = await screen.findByTestId('competitor-provinsi-scroll');
    expect(
      within(provinceTable)
        .getAllByTestId('data-table-group-row')
        .map((row) => row.children[0].textContent?.trim())
    ).toEqual(['Jawa', 'Sulawesi', 'Papua']);
    expect(
      within(provinceTable).queryByText('Lainnya')
    ).not.toBeInTheDocument();
    expect(
      within(provinceTable).queryByText('North Sulawesi')
    ).not.toBeInTheDocument();
    expect(
      within(provinceTable).queryByText('Central Papua')
    ).not.toBeInTheDocument();
    expect(
      within(provinceTable).queryByText('West Java')
    ).not.toBeInTheDocument();

    expect(
      within(provinceTable).getByRole('row', { name: /Sulawesi Utara/ })
    ).toHaveTextContent('1');
    expect(
      within(provinceTable).getByRole('row', { name: /Papua Tengah/ })
    ).toHaveTextContent('1');
    expect(
      within(provinceTable).getByRole('row', {
        name: /Daerah Khusus Ibukota Jakarta/,
      })
    ).toHaveTextContent('1');
    expect(
      within(provinceTable).getByRole('row', { name: /Jawa Barat/ })
    ).toHaveTextContent('1');

    // Clicking canonical province drills down to the consolidated place's district
    fireEvent.click(
      within(provinceTable).getByRole('row', { name: /Sulawesi Utara/ })
    );
    expect(
      within(screen.getByTestId('competitor-kabupaten-scroll')).getByRole(
        'row',
        { name: /Kota Manado/ }
      )
    ).toHaveTextContent('1');
  });

  it('filters search results and saved CompetitorPlace data to match Competitor master name including Nescafe, NESCAFE, and Nescafé (é)', async () => {
    vi.stubEnv('VITE_GOOGLE_MAP_API_KEY', 'test-google-key');
    apiMocks.competitors = [{ id: 9, name: 'Nescafe', places_count: 0 }];

    const fetchApi = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          places: [
            googlePlace('ok-1', 'Jawa Barat', 'Kota Bandung', 'Nescafe'),
            googlePlace('ok-2', 'Jawa Barat', 'Kota Bandung', 'NESCAFE RENON'),
            googlePlace('ok-3', 'Jawa Barat', 'Kota Bandung', 'Kedai Nescafé'),
            googlePlace('noise-1', 'Jawa Barat', 'Kota Bandung', 'N.A.C Coffee'),
            googlePlace('noise-2', 'Jawa Barat', 'Kota Bandung', 'Nespresso Plaza'),
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });
    vi.stubGlobal('fetch', fetchApi);

    renderWithQuery(
      <CompetitorAnalysis
        provinces={[province(1, '32', 'Jawa Barat', 'Jawa')]}
      />
    );

    const input = screen.getByLabelText('Nama kompetitor');
    await waitFor(() => expect(apiMocks.fetchCompetitors).toHaveBeenCalled());
    fireEvent.change(input, { target: { value: 'Nescafe' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cari kompetitor' }));

    expect(
      await screen.findByText(/3 hasil ditemukan untuk "Nescafe" di 1 provinsi/)
    ).toBeInTheDocument();

    expect(apiMocks.syncCompetitorPlaces).toHaveBeenCalledWith(
      expect.objectContaining({
        competitor_id: 9,
        places: [
          expect.objectContaining({ google_place_id: 'ok-1', name: 'Nescafe' }),
          expect.objectContaining({ google_place_id: 'ok-2', name: 'NESCAFE RENON' }),
          expect.objectContaining({ google_place_id: 'ok-3', name: 'Kedai Nescafé' }),
        ],
      })
    );
  });
});
