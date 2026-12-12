import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CmoAnalisisPotensiPage from '@/pages/menu/CMO/ANALISIS_POTENSI/direct';
import { formatWilayahShorthand } from '@/lib/utils';
import { setTheme } from '@/lib/theme';
import { compareIslandGroupLabels } from '@/modules/CMO/islandGroupUtils';

const queryMocks = vi.hoisted(() => ({
  provinceCalls: [] as unknown[][],
  kabupatenCalls: [] as unknown[][],
  kecamatanCalls: [] as unknown[][],
  kelurahanCalls: [] as unknown[][],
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
              id: 2,
              code: '11',
              name: 'Aceh',
              shorthand: 'Aceh',
              island_group_label: 'Sumatera',
              sum_population: 1_000,
            },
            {
              id: 1,
              code: '32',
              name: 'Jawa Barat',
              shorthand: 'JaBar',
              island_group_label: 'Jawa',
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
              shorthand: 'Kota Bandung',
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
  useInfiniteProvinsiQuery: (...args: unknown[]) => {
    queryMocks.provinceCalls.push(args);
    return queryMocks.provinceQuery;
  },
  useInfiniteKabupatenKotasQuery: (...args: unknown[]) => {
    queryMocks.kabupatenCalls.push(args);
    return args[0] === null ? queryMocks.emptyQuery : queryMocks.kabupatenQuery;
  },
  useInfiniteKecamatansQuery: (...args: unknown[]) => {
    queryMocks.kecamatanCalls.push(args);
    return queryMocks.emptyQuery;
  },
  useInfiniteKelurahansQuery: (...args: unknown[]) => {
    queryMocks.kelurahanCalls.push(args);
    return queryMocks.emptyQuery;
  },
  useWilayahBoundaryQuery: (...args: unknown[]) => {
    queryMocks.boundaryCalls.push(args);
    return queryMocks.boundaryQuery;
  },
  useCompetitorsQuery: () => ({
    data: [{ id: 10, name: 'Nescafe', places_count: 0 }],
    isLoading: false,
    error: null,
  }),
  useCompetitorCrudResource: () => ({
    competitors: [{ id: 10, name: 'Nescafe', places_count: 0 }],
    pageQuery: queryMocks.emptyQuery,
    loading: false,
    error: null,
    clearError: vi.fn(),
    createCompetitor: vi.fn(),
    updateCompetitor: vi.fn(),
    removeCompetitor: vi.fn(),
  }),
  useCompetitorPlacesFetcher: () => ({
    loadPlacesForCompetitor: vi.fn(async () => []),
    syncPlaces: vi.fn(),
    isSyncing: false,
  }),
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
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    window.localStorage.setItem('erp_foodlab.theme', 'light');
    queryMocks.provinceCalls = [];
    queryMocks.kabupatenCalls = [];
    queryMocks.kecamatanCalls = [];
    queryMocks.kelurahanCalls = [];
    queryMocks.boundaryCalls = [];
  });

  it('formats shorthand consistently while preserving DKI and DIY', () => {
    expect(formatWilayahShorthand('JaBar')).toBe('Jabar');
    expect(formatWilayahShorthand('PapSel')).toBe('Papsel');
    expect(formatWilayahShorthand('DKI Jakarta')).toBe('DKI Jakarta');
    expect(formatWilayahShorthand('DIY')).toBe('DIY');
    expect(formatWilayahShorthand('NTT')).toBe('NTT');
    expect(formatWilayahShorthand('NTB')).toBe('NTB');
    expect(formatWilayahShorthand('Kota Bandung')).toBe('Kt. Bandung');
    expect(formatWilayahShorthand('KOTA BANDUNG')).toBe('Kt. Bandung');
  });

  it('calculates potential from the entered population divisor', () => {
    render(<CmoAnalisisPotensiPage />);

    const sectionsGrid = screen.getByTestId('potential-sections-grid');
    expect(sectionsGrid).toHaveClass('md:grid-cols-4', 'gap-2');
    expect(within(sectionsGrid).getAllByRole('region')).toHaveLength(4);
    expect(within(sectionsGrid).queryByRole('heading')).not.toBeInTheDocument();
    expect(queryMocks.provinceCalls[0]).toEqual([
      '',
      true,
      'shorthand',
      true,
    ]);
    expect(queryMocks.kabupatenCalls[0]).toEqual([
      null,
      '',
      false,
      'shorthand',
      true,
    ]);
    expect(queryMocks.kecamatanCalls[0]).toEqual([
      null,
      '',
      false,
      'shorthand',
      true,
    ]);
    expect(queryMocks.kelurahanCalls[0]).toEqual([
      null,
      '',
      false,
      'shorthand',
      true,
    ]);
    const provinceTable = screen.getByTestId('potential-provinsi-scroll');
    expect(provinceTable).toHaveClass(
      '[&_td]:border',
      '[&_td:first-child]:bg-muted/40',
      '[&_table]:table-auto',
      '[&_th]:w-max',
      '[&_td]:w-max',
      '[&_th]:max-w-[12rem]',
      '[&_td]:max-w-[12rem]',
      'max-md:[&_table]:w-full',
      'max-md:[&_td]:max-w-[8rem]',
      '[&_th]:bg-muted',
      '[&_th]:font-semibold',
      '[&_th]:text-foreground',
      '[&_th]:text-left',
      '[&_td:nth-child(2)]:text-right',
      '[&_th:last-child]:pl-1',
      '[&_thead_tr:nth-child(2)_th:last-child]:sticky',
      '[&_thead_tr:nth-child(2)_th:last-child]:right-0',
      '[&_thead_tr:nth-child(2)_th:last-child]:z-30'
    );
    const provinceRow = within(provinceTable).getByRole('row', {
      name: /Jabar/,
    });
    const totalRow = within(provinceTable).getByRole('row', { name: /Total/ });
    expect(totalRow).toHaveTextContent('5.000');
    expect(totalRow).toHaveTextContent('0');
    const provinceGroups = within(provinceTable).getAllByTestId(
      'data-table-group-row'
    );
    expect(provinceGroups).toHaveLength(2);
    expect(provinceGroups[0]).toHaveTextContent('Jawa');
    expect(provinceGroups[1]).toHaveTextContent('Sumatera');
    expect(provinceGroups[0].children[0]).toHaveClass('!text-left');
    expect(
      provinceGroups[0].children[0].querySelector('span span')
    ).toHaveClass('text-left');
    expect(provinceGroups[0].children[1]).toHaveTextContent('4.000');
    expect(provinceGroups[0].children[1]).toHaveClass('!text-left');
    expect(provinceGroups[0].children[1].querySelector('span')).toHaveClass(
      'text-left'
    );
    expect(provinceGroups[0].children[2]).toHaveTextContent('0');
    expect(provinceGroups[0].children[2]).toHaveClass('!text-left');
    expect(provinceGroups[0].children[2].querySelector('span')).toHaveClass(
      'text-left'
    );
    expect(provinceGroups[1].children[1]).toHaveTextContent('1.000');
    expect(provinceGroups[1].children[1].querySelector('span')).toHaveClass(
      'text-left'
    );
    expect(
      within(totalRow).getAllByRole('columnheader')[1].querySelector('span')
    ).toHaveClass('text-center');
    expect(
      within(totalRow).getAllByRole('columnheader')[2].querySelector('span')
    ).toHaveClass('text-center');
    expect(
      within(totalRow).getAllByRole('columnheader')[0].querySelector('span')
    ).toHaveClass('text-center');
    expect(
      within(provinceRow).getAllByRole('cell')[1].querySelector('span')
    ).toHaveClass('pl-2', 'text-left');
    expect(
      within(provinceRow).getAllByRole('cell')[2].querySelector('span')
    ).toHaveClass('pl-2', 'text-left');
    expect(within(provinceRow).getByText('Jabar')).toHaveClass(
      'pl-2',
      'font-normal',
      'text-left'
    );
    expect(
      within(provinceRow)
        .getAllByRole('cell')[3]
        .querySelector('button')
        ?.parentElement
    ).toHaveClass('pl-2', 'justify-start');
    expect(within(provinceRow).queryByText('Jawa')).not.toBeInTheDocument();
    const totalHeaders = within(totalRow).getAllByRole('columnheader');
    expect(totalHeaders).toHaveLength(4);
    totalHeaders.forEach((header) => {
      expect(header).toHaveClass('!bg-lime-100');
      expect(header.querySelector('span')).toHaveClass('text-center');
    });
    act(() => setTheme('dark'));
    totalHeaders.forEach((header) =>
      expect(header).toHaveClass('!bg-lime-900', '!text-lime-100')
    );
    act(() => setTheme('light'));
    const actionsHeader = within(provinceTable).getByRole('columnheader', {
      name: 'Aksi',
    });

    expect(
      actionsHeader
    ).toHaveAttribute('rowspan', '1');
    expect(actionsHeader).toHaveClass('align-middle');
    expect(actionsHeader).not.toHaveClass('align-top');
    const getPotentialCell = () =>
      within(provinceRow).getAllByRole('cell')[2];
    expect(getPotentialCell().querySelector('span')).toHaveClass(
      'pl-2',
      'text-left'
    );
    expect(screen.getByTestId('population-divisor')).toHaveValue('10.000');
    expect(getPotentialCell()).toHaveTextContent('0');

    const divisorInput = screen.getByTestId('population-divisor');
    expect(divisorInput).toHaveClass('text-right');
    fireEvent.change(divisorInput, {
      target: { value: '1000' },
    });

    expect(divisorInput).toHaveValue('1.000');
    expect(getPotentialCell()).toHaveTextContent('4');
    expect(totalRow).toHaveTextContent('5');
    expect(provinceGroups[0].children[2]).toHaveTextContent('4');
  });

  it('orders island groups from Jawa through Papua as specified', () => {
    const groups = [
      'Papua',
      'Maluku',
      'Sulawesi',
      'Kalimantan',
      'Sumatera',
      'Lombok',
      'Bali',
      'Jawa',
    ];

    expect(groups.sort(compareIslandGroupLabels)).toEqual([
      'Jawa',
      'Bali',
      'Lombok',
      'Sumatera',
      'Kalimantan',
      'Sulawesi',
      'Maluku',
      'Papua',
    ]);
  });

  it('shows the original API name in a tooltip when touched', async () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    );
    render(<CmoAnalisisPotensiPage />);

    fireEvent.touchStart(screen.getByText('Jabar'));

    expect(await screen.findByRole('tooltip')).toHaveTextContent('Jawa Barat');
  });

  it('loads the next region level when a province row is selected', () => {
    render(<CmoAnalisisPotensiPage />);

    const provinceRow = screen.getByRole('row', { name: /Jabar/ });
    fireEvent.click(provinceRow);

    expect(
      queryMocks.kabupatenCalls[queryMocks.kabupatenCalls.length - 1]
    ).toEqual([1, '', true, 'shorthand', true]);
    expect(provinceRow).toHaveAttribute('aria-selected', 'true');
    expect(provinceRow).toHaveClass('data-table-selected-row');
    expect(provinceRow).not.toHaveClass('dark:bg-gray-800');
    expect(screen.getByTestId('potential-provinsi-scroll')).toHaveClass(
      '[&_th:last-child]:w-8',
      '[&_td:last-child]:p-0',
      '[&_td:last-child]:m-0'
    );
    expect(
      screen.queryByRole('button', { name: 'Inspeksi Jawa Barat' })
    ).not.toBeInTheDocument();
  });

  it('requests the selected region boundary using the API level and code', () => {
    render(<CmoAnalisisPotensiPage />);

    const provinceRow = screen.getByRole('row', { name: /Jabar/ });
    fireEvent.click(provinceRow);

    const cityRow = screen.getByRole('row', { name: /Kt\. Bandung/ });
    expect(
      screen.getByRole('columnheader', { name: /Kabupaten\/\s+Kota/ })
    ).toBeInTheDocument();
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

  it('provides a competitor search form and Master Kompetitor CRUD tab', () => {
    render(<CmoAnalisisPotensiPage />);
    fireEvent.click(screen.getByTestId('potential-tab-kompetitor'));

    expect(screen.getByLabelText('Nama kompetitor')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Cari kompetitor' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Refresh Kompetitor' })
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Data outlet kompetitor dan rating belum tersedia/)
    ).not.toBeInTheDocument();
    expect(
      screen.getAllByText('Cari kompetitor untuk menampilkan hasil')
    ).toHaveLength(1);
    expect(
      screen.queryByTestId('competitor-sections-grid')
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('potential-tab-master-kompetitor'));
    expect(
      screen.getByTestId('master-competitor-crud-page')
    ).toBeInTheDocument();
    expect(screen.getByText('Nescafe')).toBeInTheDocument();
  });
});
