import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CmoAnalisisPotensiPage from '@/pages/menu/CMO/ANALISIS_POTENSI/direct';

const queryMocks = vi.hoisted(() => ({
  provinceCalls: 0,
  kabupatenCalls: [] as unknown[][],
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
}));

vi.mock('@/lib/cmoResources', () => ({
  useInfiniteProvinsiQuery: () => {
    queryMocks.provinceCalls += 1;
    return queryMocks.provinceQuery;
  },
  useInfiniteKabupatenKotasQuery: (...args: unknown[]) => {
    queryMocks.kabupatenCalls.push(args);
    return queryMocks.emptyQuery;
  },
  useInfiniteKecamatansQuery: () => queryMocks.emptyQuery,
  useInfiniteKelurahansQuery: () => queryMocks.emptyQuery,
}));

describe('CMO potential analysis', () => {
  beforeEach(() => {
    queryMocks.provinceCalls = 0;
    queryMocks.kabupatenCalls = [];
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

  it('loads the next region level only after inspecting a province', () => {
    render(<CmoAnalisisPotensiPage />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Inspeksi Jawa Barat' })
    );

    expect(
      queryMocks.kabupatenCalls[queryMocks.kabupatenCalls.length - 1]
    ).toEqual([1, '', true]);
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
