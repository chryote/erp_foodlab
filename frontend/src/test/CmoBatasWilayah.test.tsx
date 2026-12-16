import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '@/api/client';
import { DEFAULT_CMO_MODULE } from '@/modules/CMO/CmoModuleCard';
import DashboardFlowSimulator from '@/pages/DashboardFlowSimulator';
import CmoBatasWilayahPage from '@/modules/CMO/pages/batas_wilayah';

vi.mock('@/api/client');

function installGoogleMapsMock() {
  const addedGeoJson: Array<Record<string, unknown>> = [];
  const createdPolylines: Array<Record<string, unknown>> = [];
  const styleCalls: unknown[] = [];
  const storedFeatures: Array<{
    props: Record<string, unknown>;
    getProperty: (name: string) => unknown;
  }> = [];
  const listeners: Record<
    string,
    Array<(event: { feature?: { getProperty: (name: string) => unknown } }) => void>
  > = {};
  const mapOptions: Array<{ gestureHandling?: string }> = [];
  let fitBoundsCalls = 0;

  class MockMap {
    constructor(
      _container: HTMLElement,
      options: { gestureHandling?: string }
    ) {
      mapOptions.push(options);
    }

    data = {
      addGeoJson: (geoJson: Record<string, unknown>) => {
        addedGeoJson.push(geoJson);
        const features = Array.isArray(geoJson.features)
          ? (geoJson.features as Array<{ properties?: Record<string, unknown> }>)
          : [];
        return features.map((f) => {
          const props = f.properties ?? {};
          const entry = {
            props,
            getProperty: (name: string) => props[name],
          };
          storedFeatures.push(entry);
          return entry;
        });
      },
      forEach: (
        cb: (feature: { getProperty: (name: string) => unknown }) => void
      ) => {
        [...storedFeatures].forEach(cb);
      },
      remove: (feature: { getProperty: (name: string) => unknown }) => {
        const idx = storedFeatures.indexOf(
          feature as (typeof storedFeatures)[number]
        );
        if (idx >= 0) {
          storedFeatures.splice(idx, 1);
        }
      },
      setStyle: (style: unknown) => styleCalls.push(style),
      addListener: (
        event: string,
        handler: (e: { feature?: { getProperty: (name: string) => unknown } }) => void
      ) => {
        listeners[event] = listeners[event] ?? [];
        listeners[event].push(handler);
        return { remove: vi.fn() };
      },
    };

    setCenter() {}
    setZoom() {}
    getCenter() {
      return null;
    }
    fitBounds() {
      fitBoundsCalls += 1;
    }
    setOptions() {}
    addListener() {
      return { remove: vi.fn() };
    }
  }

  class MockLatLngBounds {
    extend() {}
  }

  class MockPolyline {
    constructor(options: Record<string, unknown>) {
      createdPolylines.push(options);
    }

    setMap() {}
  }

  (
    window as unknown as {
      google?: { maps?: unknown };
    }
  ).google = {
    maps: {
      Map: MockMap,
      Marker: class {},
      Polyline: MockPolyline,
      SymbolPath: { CIRCLE: 'CIRCLE' },
      LatLngBounds: MockLatLngBounds,
      Geocoder: class {},
    },
  };

  return {
    addedGeoJson,
    createdPolylines,
    storedFeatures,
    getActiveFeatureStyle: () => {
      const style = styleCalls[styleCalls.length - 1];
      if (typeof style !== 'function') {
        return null;
      }

      return (
        style as (feature: {
          getProperty: (name: string) => unknown;
        }) => Record<string, unknown>
      )({
        getProperty: (name) => (name === '__role' ? 'active' : undefined),
      });
    },
    getFitBoundsCalls: () => fitBoundsCalls,
    mapOptions,
    triggerPolygonClick: (props: Record<string, unknown>) => {
      (listeners.click ?? []).forEach((handler) =>
        handler({
          feature: {
            getProperty: (name: string) => props[name],
          },
        })
      );
    },
  };
}

function makeBoundaryPayload(
  level: apiClient.WilayahLevel,
  code: string,
  name: string,
  parentCode: string | null
): apiClient.WilayahBoundaryPayload {
  return {
    level,
    code,
    parent_code: parentCode,
    name,
    bbox: [107.5, -7.0, 107.7, -6.8],
    feature: {
      type: 'Feature',
      id: code,
      properties: {
        level,
        code,
        parent_code: parentCode,
        name,
        bbox: [107.5, -7.0, 107.7, -6.8],
      },
      geometry: {
        type: 'MultiPolygon',
        coordinates: [
          [
            [
              [107.5, -7.0],
              [107.7, -7.0],
              [107.7, -6.8],
              [107.5, -6.8],
              [107.5, -7.0],
            ],
          ],
        ],
      },
    },
  };
}

function setupWilayahApiMocks() {
  vi.mocked(apiClient.fetchProvinsi).mockResolvedValue({
    data: [{ id: 1, code: '32', name: 'Jawa Barat', sum_population: 50000000 }],
    meta: { count: 1 },
  });
  vi.mocked(apiClient.fetchKabupatenKotas).mockResolvedValue({
    data: [
      {
        id: 10,
        provinsi_id: 1,
        code: '32.73',
        name: 'Kota Bandung',
        type: 'Kota',
        sum_population: 2591763,
      },
    ],
    meta: { count: 1 },
  });
  vi.mocked(apiClient.fetchKecamatans).mockResolvedValue({
    data: [
      {
        id: 100,
        kabupaten_kota_id: 10,
        code: '32.73.01',
        name: 'Sukasari',
        sum_population: 75000,
      },
    ],
    meta: { count: 1 },
  });
  vi.mocked(apiClient.fetchKelurahans).mockResolvedValue({
    data: [
      {
        id: 1000,
        kecamatan_id: 100,
        code: '32.73.01.1001',
        name: 'Sukarasa',
        sum_population: 18500,
      },
    ],
    meta: { count: 1 },
  });

  vi.mocked(apiClient.fetchWilayahBoundary).mockImplementation(
    async ({ level, code }) => {
      if (level === 'provinsi') {
        return { data: makeBoundaryPayload(level, code, 'Jawa Barat', null) };
      }
      if (level === 'kabupaten_kota') {
        return { data: makeBoundaryPayload(level, code, 'Kota Bandung', '32') };
      }
      if (level === 'kecamatan') {
        return { data: makeBoundaryPayload(level, code, 'Sukasari', '32.73') };
      }
      return {
        data: makeBoundaryPayload(level, code, 'Sukarasa', '32.73.01'),
      };
    }
  );

  vi.mocked(apiClient.fetchWilayahBoundaries).mockImplementation(
    async ({ level, parent_code }) => {
      const feature =
        level === 'provinsi'
          ? makeBoundaryPayload('provinsi', '32', 'Jawa Barat', null).feature
          : level === 'kabupaten_kota'
            ? makeBoundaryPayload('kabupaten_kota', '32.73', 'Kota Bandung', '32').feature
            : level === 'kecamatan'
              ? makeBoundaryPayload('kecamatan', '32.73.01', 'Sukasari', '32.73').feature
              : makeBoundaryPayload('kelurahan', '32.73.01.1001', 'Sukarasa', '32.73.01').feature;

      return {
        data: {
          type: 'FeatureCollection',
          level,
          parent_code: parent_code ?? null,
          count: 1,
          bbox: [107.5, -7.0, 107.7, -6.8],
          features: [feature],
        },
      };
    }
  );
}

describe('CMO Batas Wilayah page', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    delete (window as unknown as { google?: unknown }).google;
  });

  it('cascades provinsi through kelurahan, highlights polygons, and supports map click drill-down', async () => {
    vi.stubEnv('VITE_GOOGLE_MAP_API_KEY', 'test-google-key');
    const mapMock = installGoogleMapsMock();
    setupWilayahApiMocks();

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <CmoBatasWilayahPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(apiClient.fetchWilayahBoundaries).toHaveBeenCalledWith({
        level: 'provinsi',
      });
      expect(
        screen.getByRole('option', { name: '32 — Jawa Barat' })
      ).toBeInTheDocument();
      expect(mapMock.addedGeoJson.length).toBeGreaterThan(0);
    });
    expect(mapMock.mapOptions).toContainEqual(
      expect.objectContaining({ gestureHandling: 'greedy' })
    );

    // Click province polygon on map to drill down to Jawa Barat
    act(() => {
      mapMock.triggerPolygonClick({
        level: 'provinsi',
        code: '32',
        parent_code: null,
        name: 'Jawa Barat',
      });
    });

    await waitFor(() => {
      expect(apiClient.fetchWilayahBoundary).toHaveBeenCalledWith({
        level: 'provinsi',
        code: '32',
      });
      expect(apiClient.fetchWilayahBoundaries).toHaveBeenCalledWith({
        level: 'kabupaten_kota',
        parent_code: '32',
      });
    });
    await waitFor(() => {
      expect(mapMock.createdPolylines.length).toBeGreaterThan(0);
    });
    expect(mapMock.createdPolylines[0]).toMatchObject({
      clickable: false,
      strokeWeight: 1,
      strokeOpacity: 1,
      icons: undefined,
    });
    expect(
      screen.getByTestId('wilayah-outline-style-solid')
    ).toHaveAttribute('aria-pressed', 'true');
    expect(mapMock.getActiveFeatureStyle()).toMatchObject({
      fillOpacity: 0,
      strokeOpacity: 0,
      strokeWeight: 0,
    });

    const initialSolidCount = mapMock.createdPolylines.length;
    fireEvent.click(screen.getByTestId('wilayah-outline-style-dot'));
    await waitFor(() => {
      expect(mapMock.createdPolylines.length).toBeGreaterThan(
        initialSolidCount
      );
    });
    expect(
      mapMock.createdPolylines[mapMock.createdPolylines.length - 1]
    ).toMatchObject({
      strokeWeight: 1,
      strokeOpacity: 0,
      icons: [
        {
          repeat: '5px',
          icon: { path: 'CIRCLE', scale: 0.65 },
        },
      ],
    });

    const dotCount = mapMock.createdPolylines.length;
    fireEvent.click(screen.getByTestId('wilayah-outline-style-solid'));
    await waitFor(() => {
      expect(mapMock.createdPolylines.length).toBeGreaterThan(dotCount);
    });
    expect(
      mapMock.createdPolylines[mapMock.createdPolylines.length - 1]
    ).toMatchObject({
      strokeWeight: 1,
      strokeOpacity: 1,
      icons: undefined,
    });

    const widthControl = screen.getByTestId('wilayah-outline-width');
    expect(widthControl).toHaveValue('1');
    const solidCount = mapMock.createdPolylines.length;
    fireEvent.change(widthControl, { target: { value: '3' } });
    await waitFor(() => {
      expect(mapMock.createdPolylines.length).toBeGreaterThan(solidCount);
    });
    expect(
      mapMock.createdPolylines[mapMock.createdPolylines.length - 1]
    ).toMatchObject({ strokeWeight: 3, strokeOpacity: 1 });
    expect(
      screen.getByTestId('wilayah-outline-width-value')
    ).toHaveTextContent('3px');

    const thickerSolidCount = mapMock.createdPolylines.length;
    fireEvent.click(screen.getByTestId('wilayah-outline-style-dash'));
    await waitFor(() => {
      expect(mapMock.createdPolylines.length).toBeGreaterThan(thickerSolidCount);
    });
    expect(
      mapMock.createdPolylines[mapMock.createdPolylines.length - 1]
    ).toMatchObject({
      strokeWeight: 3,
      strokeOpacity: 0,
      icons: [{ icon: { strokeWeight: 3 } }],
    });

    // Select Kabupaten -> Kecamatan -> Kelurahan
    await waitFor(() => {
      expect(
        screen.getByRole('option', { name: '32.73 — Kota Bandung' })
      ).toBeInTheDocument();
    });
    fireEvent.change(screen.getByTestId('batas-wilayah-kabupaten-select'), {
      target: { value: '10' },
    });

    await waitFor(() => {
      expect(
        screen.getByRole('option', { name: '32.73.01 — Sukasari' })
      ).toBeInTheDocument();
    });
    fireEvent.change(screen.getByTestId('batas-wilayah-kecamatan-select'), {
      target: { value: '100' },
    });

    await waitFor(() => {
      expect(
        screen.getByRole('option', { name: '32.73.01.1001 — Sukarasa' })
      ).toBeInTheDocument();
    });
    fireEvent.change(screen.getByTestId('batas-wilayah-kelurahan-select'), {
      target: { value: '1000' },
    });

    await waitFor(() => {
      expect(apiClient.fetchWilayahBoundary).toHaveBeenCalledWith({
        level: 'kelurahan',
        code: '32.73.01.1001',
      });
    });

    expect(screen.getByTestId('batas-wilayah-info-card')).toHaveTextContent(
      '32.73.01.1001'
    );
    expect(screen.getByTestId('batas-wilayah-info-card')).toHaveTextContent(
      'Kelurahan / Desa'
    );
    expect(mapMock.getFitBoundsCalls()).toBeGreaterThan(0);
    expect(mapMock.addedGeoJson.length).toBeGreaterThan(0);
  });

  it('opens Batas Wilayah card inside DashboardFlowSimulator CMO module', async () => {
    vi.stubEnv('VITE_GOOGLE_MAP_API_KEY', 'test-google-key');
    installGoogleMapsMock();
    setupWilayahApiMocks();

    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 1,
        name: 'Super Admin',
        email: 'admin@foodlab.test',
        roles: ['superadmin'],
        permissions: [],
        is_superadmin: true,
      },
    });
    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: [{ id: 1, name: 'PT Foodlab', series: 1 }],
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchErpModules).mockResolvedValue({
      data: [DEFAULT_CMO_MODULE],
      meta: { count: 1 },
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <DashboardFlowSimulator />
        </MemoryRouter>
      </QueryClientProvider>
    );

    const companyBtn = await screen.findByTestId('company-tab-1');
    fireEvent.click(companyBtn);

    const cmoCard = await screen.findByTestId('module-card-CMO');
    fireEvent.click(cmoCard);

    const batasWilayahCard = await screen.findByTestId(
      'horizontal-menu-card-BATAS_WILAYAH'
    );
    expect(batasWilayahCard).toHaveTextContent('Batas Wilayah');
    fireEvent.click(batasWilayahCard);

    await waitFor(() => {
      expect(screen.getByTestId('cmo-batas-wilayah-page')).toBeInTheDocument();
    });
  });
});
