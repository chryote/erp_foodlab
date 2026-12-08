import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CmoAnalisisPotensiPage from '@/pages/menu/CMO/ANALISIS_POTENSI/direct';

const queryMocks = vi.hoisted(() => ({
  provinceCalls: 0,
  kabupatenCalls: [] as unknown[][],
  boundaryCalls: [] as unknown[][],
  emptyQuery: {
    data: { pages: [{ data: [], meta: { last_page: 1 } }] },
    hasNextPage: false,
    isError: false,
    isFetchNextPageError: false,
    isFetchingNextPage: false,
    isLoading: false,
    error: null,
    fetchNextPage: vi.fn(),
    refetch: vi.fn(),
  },
  provinceQuery: {
    data: {
      pages: [
        {
          data: [
            {
              id: 1,
              code: '32',
              name: 'Jawa Barat',
              sum_population: 4_000,
            },
          ],
          meta: { last_page: 1 },
        },
      ],
    },
    hasNextPage: false,
    isError: false,
    isFetchNextPageError: false,
    isFetchingNextPage: false,
    isLoading: false,
    error: null,
    fetchNextPage: vi.fn(),
    refetch: vi.fn(),
  },
  kabupatenQuery: {
    data: {
      pages: [
        {
          data: [
            {
              id: 2,
              provinsi_id: 1,
              code: '32.73',
              name: 'Kota Bandung',
              sum_population: 2500,
            },
          ],
          meta: { last_page: 1 },
        },
      ],
    },
    hasNextPage: false,
    isError: false,
    isFetchNextPageError: false,
    isFetchingNextPage: false,
    isLoading: false,
    error: null,
    fetchNextPage: vi.fn(),
    refetch: vi.fn(),
  },
  boundaryQuery: {
    data: {
      level: 'kabupaten_kota',
      code: '32.73',
      parent_code: '32',
      name: 'Kota Bandung',
      bbox: [107.5, -7, 107.7, -6.8],
      feature: {
        type: 'Feature',
        properties: { level: 'kabupaten_kota', code: '32.73' },
        geometry: { type: 'MultiPolygon', coordinates: [] },
      },
    },
    isError: false,
    isLoading: false,
    error: null,
  },
}));

vi.mock('@/lib/cmoResources', () => ({
  useInfiniteProvinsiQuery: () => {
    queryMocks.provinceCalls += 1;
    return queryMocks.provinceQuery;
  },
  useInfiniteKabupatenKotasQuery: (...args: unknown[]) => {
    queryMocks.kabupatenCalls.push(args);
    return args[0] === null ? queryMocks.emptyQuery : queryMocks.kabupatenQuery;
  },
  useInfiniteKecamatansQuery: () => queryMocks.emptyQuery,
  useInfiniteKelurahansQuery: () => queryMocks.emptyQuery,
  useWilayahBoundaryQuery: (...args: unknown[]) => {
    queryMocks.boundaryCalls.push(args);
    return queryMocks.boundaryQuery;
  },
}));

vi.mock('@/modules/CMO/WilayahBoundaryMap', () => ({
  WilayahBoundaryMap: ({
    activeBoundary,
  }: {
    activeBoundary: { feature: { geometry: { type: string } } } | null;
  }) => (
    <div
      data-testid="mock-wilayah-boundary-map"
      data-geometry-type={activeBoundary?.feature.geometry.type}
    />
  ),
}));

describe('CMO potential analysis', () => {
  beforeEach(() => {
    queryMocks.provinceCalls = 0;
    queryMocks.kabupatenCalls = [];
    queryMocks.boundaryCalls = [];
  });

  it('calculates potential from the entered population divisor', () => {
    render(<CmoAnalisisPotensiPage />);

    const sectionsGrid = screen.getByTestId('potential-sections-grid');
    expect(sectionsGrid).toHaveClass('lg:grid-cols-4', 'gap-2');
    expect(within(sectionsGrid).getAllByRole('region')).toHaveLength(4);
    expect(within(sectionsGrid).queryByRole('heading')).not.toBeInTheDocument();
    const provinceTable = screen.getByTestId('potential-provinsi-scroll');
    const provinceRow = within(provinceTable).getByRole('row', {
      name: /Jawa Barat/,
    });
    const getPotentialCell = () =>
      within(provinceRow).getAllByRole('cell')[2];
    expect(getPotentialCell()).toHaveTextContent('4.000');

    fireEvent.change(screen.getByTestId('population-divisor'), {
      target: { value: '1000' },
    });

    expect(getPotentialCell()).toHaveTextContent('4');
  });

  it('loads the next region level when a province row is selected', () => {
    render(<CmoAnalisisPotensiPage />);

    const provinceRow = screen.getByRole('row', { name: /Jawa Barat/ });
    fireEvent.click(provinceRow);

    expect(
      queryMocks.kabupatenCalls[queryMocks.kabupatenCalls.length - 1]
    ).toEqual([1, '', true]);
    expect(provinceRow).toHaveAttribute('aria-selected', 'true');
    expect(provinceRow).toHaveClass('data-table-selected-row');
    expect(provinceRow).not.toHaveClass('dark:bg-gray-800');
    expect(screen.getByTestId('potential-provinsi-scroll')).toHaveClass(
      '[&_th:last-child]:w-6',
      '[&_td:last-child]:p-0',
      '[&_td:last-child]:m-0'
    );
    expect(
      screen.queryByRole('button', { name: 'Inspeksi Jawa Barat' })
    ).not.toBeInTheDocument();
  });

  it('requests the selected region boundary using the API level and code', () => {
    render(<CmoAnalisisPotensiPage />);

    const provinceRow = screen.getByRole('row', { name: /Jawa Barat/ });
    fireEvent.click(provinceRow);

    const cityRow = screen.getByRole('row', { name: /Kota Bandung/ });
    fireEvent.click(
      within(cityRow).getByRole('button', {
        name: 'Tampilkan peta Kota Bandung',
      })
    );

    expect(queryMocks.boundaryCalls).toContainEqual(['kabupaten_kota', '32.73']);
    expect(
      screen.getByTestId('mock-wilayah-boundary-map')
    ).toHaveAttribute('data-geometry-type', 'MultiPolygon');
    expect(screen.getByTestId('potential-map-modal')).toHaveClass(
      'h-dvh',
      'max-h-dvh',
      'w-screen',
      'max-w-none',
      'rounded-none'
    );
    expect(
      screen.getByTestId('potential-map-modal-backdrop')
    ).toHaveClass('p-0');
  });

  it('explains unavailable competitor and rating data', () => {
    render(<CmoAnalisisPotensiPage />);
    fireEvent.click(screen.getByTestId('potential-tab-kompetitor'));

    const sectionsGrid = screen.getByTestId('competitor-sections-grid');
    expect(sectionsGrid).toHaveClass('lg:grid-cols-4', 'gap-2');
    expect(within(sectionsGrid).getAllByRole('region')).toHaveLength(4);
    expect(within(sectionsGrid).queryByRole('heading')).not.toBeInTheDocument();
    expect(
      screen.getByText(/Data outlet kompetitor dan rating belum tersedia/)
    ).toBeInTheDocument();
    expect(
      screen.getByRole('columnheader', { name: 'Jumlah outlet' })
    ).toBeInTheDocument();
  });
});
