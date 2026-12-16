import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PaymentPacket } from '@/api/client';
import * as apiClient from '@/api/client';
import CmoLihatPetaPersebaranPage from '@/modules/CMO/pages/lihat_peta_persebaran';

vi.mock('@/api/client');

interface MockMarkerRecord {
  position: { lat: number; lng: number };
  title: string;
  onClick: () => void;
  setMap: ReturnType<typeof vi.fn>;
}

function createPacket(
  id: number,
  name: string,
  coordinates: string | null
): PaymentPacket {
  return {
    id,
    company_owner_id: 21,
    default_package_id: 1,
    payment_type: 'DP',
    nik: `nik-${id}`,
    name,
    jenis_kelamin: 'Laki-laki',
    phone_number: `0812345678${id}`,
    send_address: `${name} address`,
    provinsi_id: 1,
    kabupaten_kota_id: 1,
    kecamatan_id: 1,
    kelurahan_id: 1,
    latitude_longitude: coordinates,
  };
}

function installGoogleMapsMock() {
  const state = {
    markers: [] as MockMarkerRecord[],
    activeMarkers: [] as MockMarkerRecord[],
    mapStyles: [] as Array<unknown>,
    centers: [] as Array<{ lat: number; lng: number }>,
    zooms: [] as number[],
    mapOptions: [] as Array<{ gestureHandling?: string }>,
    fitBoundsCalls: 0,
  };

  class MockMap {
    constructor(
      _container: HTMLElement,
      options: { gestureHandling?: string }
    ) {
      state.mapOptions.push(options);
    }

    setCenter(position: { lat: number; lng: number }) {
      state.centers.push(position);
    }

    setZoom(zoom: number) {
      state.zooms.push(zoom);
    }

    getCenter() {
      return null;
    }

    fitBounds() {
      state.fitBoundsCalls += 1;
    }

    setOptions(options: { styles?: unknown[] }) {
      state.mapStyles.push(options.styles ?? []);
    }

    addListener() {
      return { remove: vi.fn() };
    }
  }

  class MockMarker {
    readonly setMap: ReturnType<typeof vi.fn>;

    constructor(
      readonly options: {
        position: { lat: number; lng: number };
        title?: string;
      }
    ) {
      const marker = {
        ...options,
        title: options.title ?? '',
        onClick: () => {},
        setMap: vi.fn(),
      };
      this.setMap = marker.setMap;
      this.setMap.mockImplementation((map: unknown) => {
        const index = state.activeMarkers.indexOf(marker);
        if (map === null && index >= 0) {
          state.activeMarkers.splice(index, 1);
        } else if (map !== null && index < 0) {
          state.activeMarkers.push(marker);
        }
      });
      state.markers.push(marker);
      state.activeMarkers.push(marker);
    }

    setPosition() {}

    setDraggable() {}

    addListener(event: string, handler: () => void) {
      if (event === 'click') {
        const marker = state.markers.find(
          (item) => item.setMap === this.setMap
        );
        if (marker) {
          marker.onClick = handler;
        }
      }
    }

    getPosition() {
      return null;
    }
  }

  class MockBounds {
    extend() {}
  }

  Object.defineProperty(window, 'google', {
    configurable: true,
    value: {
      maps: {
        Map: MockMap,
        Marker: MockMarker,
        LatLngBounds: MockBounds,
      },
    },
  });

  return state;
}

afterEach(() => {
  vi.resetAllMocks();
  Object.defineProperty(window, 'google', {
    configurable: true,
    value: undefined,
  });
});

describe('CMO Lihat peta persebaran', () => {
  it('loads all payment pages, plots valid outlet coordinates, and toggles map features', async () => {
    const mapState = installGoogleMapsMock();
    vi.mocked(apiClient.fetchPaymentPackets)
      .mockResolvedValueOnce({
        data: [createPacket(1, 'Outlet Satu', '-6.917464, 107.619123')],
        meta: { count: 1, last_page: 2 },
      })
      .mockResolvedValueOnce({
        data: [
          createPacket(2, 'Outlet Dua', '-6.921857, 107.607058'),
          createPacket(3, 'Outlet Tanpa Koordinat', null),
        ],
        meta: { count: 2, last_page: 2 },
      });
    vi.mocked(apiClient.fetchPaymentPacket).mockImplementation(async (id) => ({
      data: createPacket(
        id,
        id === 2 ? 'Outlet Dua' : 'Outlet Satu',
        id === 2 ? '-6.921857, 107.607058' : '-6.917464, 107.619123'
      ),
    }));
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter
          initialEntries={[
            '/cmo/21/lihat_peta_persebaran',
          ]}
        >
          <Routes>
            <Route
              path="/cmo/:companyId/lihat_peta_persebaran"
              element={<CmoLihatPetaPersebaranPage />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText('Outlet Tanpa Koordinat')).toBeInTheDocument();
    expect(screen.getByText('3 data • 2 memiliki koordinat')).toBeInTheDocument();
    expect(apiClient.fetchPaymentPackets).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        page: 1,
        per_page: 100,
        company_owner_id: 21,
      })
    );
    expect(apiClient.fetchPaymentPackets).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        page: 2,
        per_page: 100,
        company_owner_id: 21,
      })
    );
    await waitFor(() => expect(mapState.activeMarkers).toHaveLength(2));
    expect(mapState.fitBoundsCalls).toBe(1);
    expect(mapState.mapOptions).toEqual([
      expect.objectContaining({ gestureHandling: 'greedy' }),
    ]);
    expect(
      screen.getByRole('button', {
        name: 'Lihat Outlet Tanpa Koordinat di peta',
      })
    ).toBeDisabled();

    fireEvent.click(
      screen.getByRole('button', { name: 'Lihat Outlet Dua di peta' })
    );
    await waitFor(() =>
      expect(mapState.centers[mapState.centers.length - 1]).toEqual({
        lat: -6.921857,
        lng: 107.607058,
      })
    );

    act(() => {
      mapState.activeMarkers
        .find((marker) => marker.title === 'Outlet Satu')
        ?.onClick();
    });
    expect(await screen.findByTestId('distribution-packet-raw-data')).toHaveTextContent(
      '"data"'
    );
    expect(
      screen.getByTestId('distribution-packet-raw-data')
    ).toHaveTextContent('Outlet Satu');
    expect(apiClient.fetchPaymentPacket).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByRole('button', { name: 'Tutup Modal' }));
    const mapElement = screen.getByTestId('payment-packet-map');
    const exitFullscreen = vi.fn(async () => {
      Object.defineProperty(document, 'fullscreenElement', {
        configurable: true,
        value: null,
      });
    });
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: mapElement,
    });
    Object.defineProperty(document, 'exitFullscreen', {
      configurable: true,
      value: exitFullscreen,
    });
    act(() => {
      mapState.activeMarkers
        .find((marker) => marker.title === 'Outlet Dua')
        ?.onClick();
    });
    expect(await screen.findByTestId('distribution-packet-raw-data')).toHaveTextContent(
      'Outlet Dua'
    );
    expect(exitFullscreen).toHaveBeenCalledOnce();
    expect(apiClient.fetchPaymentPacket).toHaveBeenCalledWith(2);
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: null,
    });

    const showOtherPlaces = screen.getByRole('checkbox', {
      name: 'Tampilkan bangunan dan tempat lain',
    });
    fireEvent.click(showOtherPlaces);
    await waitFor(() =>
      expect(mapState.mapStyles[mapState.mapStyles.length - 1]).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ featureType: 'poi' }),
          expect.objectContaining({ featureType: 'landscape.man_made' }),
        ])
      )
    );

    fireEvent.click(showOtherPlaces);
    await waitFor(() =>
      expect(mapState.mapStyles[mapState.mapStyles.length - 1]).toEqual([])
    );
  });
});
