import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Provinsi } from '@/api/client';
import { CompetitorAnalysis } from '@/modules/CMO/CompetitorAnalysis';
import {
  searchCompetitorPlacesByProvince,
  summarizeCompetitorPlaces,
  type CompetitorPlace,
} from '@/modules/CMO/competitorAnalysisUtils';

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

function googlePlace(id: string, provinceName: string, districtName: string) {
  return {
    id,
    displayName: { text: `Outlet ${id}` },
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
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    delete window.google;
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

    render(
      <CompetitorAnalysis
        provinces={[
          province(1, '32', 'Jawa Barat', 'Jawa'),
          province(2, '31', 'DKI Jakarta', 'Jawa'),
        ]}
      />
    );
    fireEvent.change(screen.getByLabelText('Nama kompetitor'), {
      target: { value: 'Cafe Rival' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cari kompetitor' }));

    expect(
      await screen.findByText('Mencari Cafe Rival di Jawa Barat (1/2)')
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/3 hasil ditemukan untuk "Cafe Rival"/)
    ).toBeInTheDocument();

    const provinceTable = screen.getByTestId('competitor-provinsi-scroll');
    const provinceTotal = within(provinceTable).getByRole('columnheader', {
      name: '3',
    });
    expect(provinceTotal).toBeInTheDocument();
    expect(
      within(provinceTable).getByRole('row', { name: /Jawa Barat/ })
    ).toHaveTextContent('2');
    expect(
      within(provinceTable).getByRole('row', { name: /DKI Jakarta/ })
    ).toHaveTextContent('1');
    expect(
      within(provinceTable).getByRole('columnheader', { name: 'Total outlet' })
    ).toBeInTheDocument();
    expect(
      within(provinceTable).getByRole('columnheader', { name: 'Aksi' })
    ).toBeInTheDocument();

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
      addListener = vi.fn();

      constructor(
        readonly options: {
          position: { lat: number; lng: number };
          title?: string;
        }
      ) {
        TestMarker.instances.push(this);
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
    const sortedItems = within(mobileResults).getAllByRole('button');
    expect(sortedItems[0]).toHaveAccessibleName('Pilih Outlet west-java-outlet-2');
    expect(sortedItems[1]).toHaveAccessibleName('Pilih Outlet west-java-outlet');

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
  });

  it('deduplicates place IDs across province batches and reports failures', async () => {
    const duplicatePlace = googlePlace(
      'same-outlet',
      'Jawa Barat',
      'Kota Bandung'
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
});
