import React, { useEffect, useRef } from 'react';
import { ArrowDown, ArrowDownUp, ArrowUp, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTheme } from '@/lib/theme';
import {
  ShadcnTable,
  ShadcnTableBody,
  ShadcnTableCell,
  ShadcnTableHead,
  ShadcnTableHeader,
  ShadcnTableRow,
} from '@/components/ui/shadcn/table';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  render: (row: T, index: number) => React.ReactNode;
  summary?: React.ReactNode;
  headerRowSpan?: number;
  sortable?: boolean;
  sticky?: boolean;
}

export interface DataTableSearchProps {
  className?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchLabel?: string;
  searchPlaceholder?: string;
  searchTestId?: string;
  secondarySearchValue?: string;
  onSecondarySearchChange?: (value: string) => void;
  secondarySearchLabel?: string;
  secondarySearchPlaceholder?: string;
  secondarySearchTestId?: string;
  secondarySearchType?: 'search' | 'number';
  onSearchSubmit?: () => void;
}

export interface DataTableProps<T> extends DataTableSearchProps {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T) => string | number;
  groupBy?: (row: T) => string;
  groupSummary?: (groupLabel: string, rows: T[]) => React.ReactNode[];
  selectedRowKey?: string | number | null;
  onRowClick?: (row: T) => void;
  sortKey?: string | null;
  sortDirection?: 'asc' | 'desc';
  onSort?: (key: string) => void;
  stickyHeader?: boolean;
  scrollContainerClassName?: string;
  showSearch?: boolean;
  scrollTestId?: string;
  hasMore?: boolean;
  onLoadMore?: () => void;
  isLoading?: boolean;
  loadingMessage?: string;
  isLoadingMore?: boolean;
  loadMoreError?: string | null;
  onRetryLoadMore?: () => void;
  emptyMessage?: string;
  emptyTestId?: string;
}

export function DataTableSearch({
  className,
  searchValue,
  onSearchChange,
  searchLabel = 'Cari data',
  searchPlaceholder = 'Cari data...',
  searchTestId = 'ui-data-table-search',
  secondarySearchValue,
  onSecondarySearchChange,
  secondarySearchLabel = 'Cari data tambahan',
  secondarySearchPlaceholder = 'Cari data...',
  secondarySearchTestId = 'ui-data-table-secondary-search',
  secondarySearchType = 'search',
  onSearchSubmit,
}: DataTableSearchProps): React.ReactElement | null {
  if (
    (searchValue === undefined || !onSearchChange) &&
    (secondarySearchValue === undefined || !onSecondarySearchChange)
  ) {
    return null;
  }

  return (
    <form
      className={cn(
        'flex flex-col gap-2 pb-3 sm:flex-row sm:items-center sm:justify-between',
        className
      )}
      onSubmit={(event) => {
        event.preventDefault();
        onSearchSubmit?.();
      }}
    >
      {searchValue !== undefined && onSearchChange && (
        <label className="relative w-full">
          <span className="sr-only">{searchLabel}</span>
          <input
            type="search"
            className="h-9 w-full rounded-lg border border-input bg-background px-3 py-1.5 pr-9 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={searchLabel}
            data-testid={searchTestId}
            placeholder={searchPlaceholder}
            value={searchValue}
            onChange={(event) => onSearchChange(event.target.value)}
          />
          <Search
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
        </label>
      )}
      {secondarySearchValue !== undefined &&
        onSecondarySearchChange && (
          <label className="relative w-full">
            <span className="sr-only">{secondarySearchLabel}</span>
            <input
              type={secondarySearchType}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 py-1.5 pr-9 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={secondarySearchLabel}
              data-testid={secondarySearchTestId}
              placeholder={secondarySearchPlaceholder}
              value={secondarySearchValue}
              onChange={(event) =>
                onSecondarySearchChange(event.target.value)
              }
            />
            <Search
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
          </label>
        )}
      <button
        type="submit"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      >
        Cari
      </button>
    </form>
  );
}

export function DataTable<T>({
  columns,
  data,
  rowKey,
  groupBy,
  groupSummary,
  selectedRowKey,
  onRowClick,
  sortKey,
  sortDirection,
  onSort,
  stickyHeader = false,
  scrollContainerClassName,
  showSearch = true,
  searchValue,
  onSearchChange,
  searchLabel = 'Cari data',
  searchPlaceholder = 'Cari data...',
  searchTestId = 'ui-data-table-search',
  secondarySearchValue,
  onSecondarySearchChange,
  secondarySearchLabel = 'Cari data tambahan',
  secondarySearchPlaceholder = 'Cari data...',
  secondarySearchTestId = 'ui-data-table-secondary-search',
  secondarySearchType = 'search',
  scrollTestId,
  hasMore = false,
  onLoadMore,
  isLoading = false,
  loadingMessage = 'Memuat data...',
  isLoadingMore = false,
  loadMoreError,
  onRetryLoadMore,
  emptyMessage = 'No records found.',
  emptyTestId = 'empty-table',
}: DataTableProps<T>): React.ReactElement {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement>(null);
  const theme = useTheme();
  const summaryHeaderThemeClass =
    theme === 'dark'
      ? '!bg-lime-900 !text-lime-100'
      : '!bg-lime-100';

  useEffect(() => {
    if (stickyHeader && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [searchValue, secondarySearchValue, sortKey, stickyHeader]);

  useEffect(() => {
    const root = scrollContainerRef.current;
    const sentinel = loadMoreSentinelRef.current;
    if (
      !root ||
      !sentinel ||
      !hasMore ||
      !onLoadMore ||
      typeof IntersectionObserver === 'undefined'
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !isLoadingMore) {
          onLoadMore();
        }
      },
      { root, rootMargin: '0px 0px 48px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, isLoadingMore, onLoadMore]);

  if (data.length === 0 && !stickyHeader) {
    return (
      <p
        className="py-8 text-center text-sm text-muted-foreground"
        data-testid={emptyTestId}
        role={isLoading ? 'status' : undefined}
      >
        {isLoading ? loadingMessage : emptyMessage}
      </p>
    );
  }

  const isSortable = (column: DataTableColumn<T>) =>
    column.sortable && onSort !== undefined;
  const isActiveSort = (column: DataTableColumn<T>) =>
    sortKey === column.key;
  const renderHeader = (column: DataTableColumn<T>) => {
    if (!isSortable(column)) return column.header;

    return (
      <button
        type="button"
        className="inline-flex items-center gap-2 text-left"
        aria-label={`Urutkan ${column.header}`}
        onClick={() => onSort?.(column.key)}
      >
        {column.header}
        {isActiveSort(column) ? (
          sortDirection === 'desc' ? (
            <ArrowDown className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          )
        ) : (
          <ArrowDownUp className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    );
  };
  const getAriaSort = (
    column: DataTableColumn<T>
  ): 'none' | 'ascending' | 'descending' | undefined => {
    if (!isSortable(column)) return undefined;
    if (!isActiveSort(column)) return 'none';
    return sortDirection === 'desc' ? 'descending' : 'ascending';
  };
  const hasSummaryHeader = columns.some(
    (column) => column.summary !== undefined
  );
  const rowsWithGroupLabels = (() => {
    const entries: {
      row: T;
      index: number;
      groupLabel: string | null;
      groupRows: T[];
    }[] = [];
    let previousGroup: string | null = null;
    let currentGroup: (typeof entries)[number] | null = null;

    data.forEach((row, index) => {
      const group = groupBy?.(row) ?? null;
      const groupLabel = group !== null && group !== previousGroup ? group : null;
      previousGroup = group;
      const entry = { row, index, groupLabel, groupRows: [] as T[] };
      entries.push(entry);

      if (groupLabel !== null) {
        currentGroup = entry;
      } else if (group === null) {
        currentGroup = null;
      }
      currentGroup?.groupRows.push(row);
    });

    return entries;
  })();
  const isSelectedRow = (row: T) =>
    selectedRowKey !== undefined &&
    selectedRowKey !== null &&
    selectedRowKey === rowKey(row);
  const handleRowKeyDown = (
    event: React.KeyboardEvent<HTMLTableRowElement>,
    row: T
  ) => {
    if (
      event.target !== event.currentTarget ||
      (event.key !== 'Enter' && event.key !== ' ')
    ) {
      return;
    }
    event.preventDefault();
    onRowClick?.(row);
  };

  if (stickyHeader) {
    const handleScroll = (event: React.UIEvent<HTMLDivElement>) => {
      const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
      if (
        typeof IntersectionObserver === 'undefined' &&
        hasMore &&
        onLoadMore &&
        !isLoadingMore &&
        scrollHeight - scrollTop - clientHeight <= 48
      ) {
        onLoadMore();
      }
    };

    return (
      <div className="flex min-h-0 w-full flex-1 flex-col mt-2">
        {showSearch && (
          <DataTableSearch
            searchValue={searchValue}
            onSearchChange={onSearchChange}
            searchLabel={searchLabel}
            searchPlaceholder={searchPlaceholder}
            searchTestId={searchTestId}
            secondarySearchValue={secondarySearchValue}
            onSecondarySearchChange={onSecondarySearchChange}
            secondarySearchLabel={secondarySearchLabel}
            secondarySearchPlaceholder={secondarySearchPlaceholder}
            secondarySearchTestId={secondarySearchTestId}
            secondarySearchType={secondarySearchType}
          />
        )}
        <div
          className={cn(
            'max-h-[calc(100dvh-20rem)] min-h-0 w-full flex-1 overflow-auto lg:max-h-[32rem]',
            scrollContainerClassName
          )}
          data-testid={scrollTestId}
          ref={scrollContainerRef}
          onScroll={handleScroll}
        >
          {data.length === 0 ? (
            <p
              className="py-8 text-center text-sm text-muted-foreground"
              data-testid={emptyTestId}
              role={isLoading ? 'status' : undefined}
            >
              {isLoading ? loadingMessage : emptyMessage}
            </p>
          ) : (
            <table className="w-max min-w-full table-auto caption-bottom text-sm">
              <thead>
                <tr className="border-b border-input">
                  {columns.map((column) => (
                    <th
                      key={column.key}
                      rowSpan={
                        hasSummaryHeader
                          ? column.headerRowSpan ?? 1
                          : undefined
                      }
                      className={`sticky top-0 z-10 h-10 bg-background px-2 text-left align-middle font-medium text-muted-foreground ${
                        column.sticky ? 'right-0 z-20' : ''
                      }`}
                      aria-sort={getAriaSort(column)}
                    >
                      {renderHeader(column)}
                    </th>
                  ))}
                </tr>
                {hasSummaryHeader && (
                  <tr className="border-b border-input">
                    {columns
                      .filter((column) => column.headerRowSpan !== 2)
                      .map((column) => (
                        <th
                          key={`${column.key}-summary`}
                          className={`sticky top-10 z-10 h-10 px-2 text-left align-middle font-medium text-muted-foreground ${summaryHeaderThemeClass}`}
                        >
                          {column.summary}
                        </th>
                      ))}
                  </tr>
                )}
              </thead>
              <tbody>
                {rowsWithGroupLabels.map(
                  ({ row, index, groupLabel, groupRows }) => {
                    const selected = isSelectedRow(row);
                    const groupSummaryCells =
                      groupLabel !== null
                        ? groupSummary?.(groupLabel, groupRows)
                        : undefined;
                    return (
                      <React.Fragment key={rowKey(row)}>
                        {groupLabel && (
                          <tr
                            className="border-b border-input bg-muted/50"
                            data-testid="data-table-group-row"
                          >
                            {groupSummaryCells ? (
                              columns.map((column, cellIndex) => {
                                const cellContent =
                                  groupSummaryCells[cellIndex] ??
                                  (cellIndex === 0 ? groupLabel : null);
                                return cellIndex === 0 ? (
                                  <th
                                    key={`group-${column.key}`}
                                    scope="rowgroup"
                                    className="px-2 py-1 !text-left font-semibold text-foreground"
                                  >
                                    <span className="block text-left">
                                      {cellContent}
                                    </span>
                                  </th>
                                ) : (
                                  <td
                                    key={`group-${column.key}`}
                                    className="px-2 py-1 !text-left font-semibold text-foreground"
                                  >
                                    {cellContent}
                                  </td>
                                );
                              })
                            ) : (
                              <th
                                colSpan={columns.length}
                                scope="rowgroup"
                                className="px-2 py-1 !text-left font-semibold text-foreground"
                              >
                                <span className="block text-left">
                                  {groupLabel}
                                </span>
                              </th>
                            )}
                          </tr>
                        )}
                        <tr
                          className={cn(
                            'border-b border-input transition-colors hover:bg-muted/50',
                            onRowClick &&
                              'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                            selected && 'data-table-selected-row'
                          )}
                          tabIndex={onRowClick ? 0 : undefined}
                          aria-selected={
                            selectedRowKey === undefined ? undefined : selected
                          }
                          onClick={
                            onRowClick ? () => onRowClick(row) : undefined
                          }
                          onKeyDown={
                            onRowClick
                              ? (event) => handleRowKeyDown(event, row)
                              : undefined
                          }
                        >
                          {columns.map((column) => (
                            <td
                              key={column.key}
                              className={cn(
                                'whitespace-nowrap p-2 align-middle',
                                column.sticky && 'sticky right-0 z-10',
                                column.sticky &&
                                  (selected
                                    ? 'bg-card data-table-selected-cell'
                                    : 'bg-card')
                              )}
                            >
                              {column.render(row, index)}
                            </td>
                          ))}
                        </tr>
                      </React.Fragment>
                    );
                  }
                )}
              </tbody>
            </table>
          )}
            {isLoadingMore && (
              <p className="py-3 text-center text-sm text-muted-foreground" role="status">
                Memuat halaman berikutnya...
              </p>
            )}
            {loadMoreError && (
              <div className="flex flex-col items-center gap-2 py-3 text-sm text-red-600" role="alert">
                <p>{loadMoreError}</p>
                {onRetryLoadMore && (
                  <button
                    type="button"
                    className="underline underline-offset-2"
                    onClick={onRetryLoadMore}
                  >
                    Coba lagi
                  </button>
                )}
              </div>
            )}
            <div
              ref={loadMoreSentinelRef}
              className="h-px"
              data-testid={scrollTestId ? `${scrollTestId}-sentinel` : undefined}
              aria-hidden="true"
            />
        </div>
      </div>
    );
  }

  return (
    <div className="w-full shrink-0">
      <ShadcnTable>
        <ShadcnTableHeader>
          <ShadcnTableRow>
            {columns.map((column) => (
              <ShadcnTableHead key={column.key}>
                {renderHeader(column)}
              </ShadcnTableHead>
            ))}
          </ShadcnTableRow>
        </ShadcnTableHeader>
        <ShadcnTableBody>
          {rowsWithGroupLabels.map(
            ({ row, index, groupLabel, groupRows }) => {
              const selected = isSelectedRow(row);
              const groupSummaryCells =
                groupLabel !== null
                  ? groupSummary?.(groupLabel, groupRows)
                  : undefined;
              return (
                <React.Fragment key={rowKey(row)}>
                  {groupLabel && (
                    <ShadcnTableRow
                      className="bg-muted/50"
                      data-testid="data-table-group-row"
                    >
                      {groupSummaryCells ? (
                        columns.map((column, cellIndex) => {
                          const cellContent =
                            groupSummaryCells[cellIndex] ??
                            (cellIndex === 0 ? groupLabel : null);
                          return (
                            <ShadcnTableCell
                              key={`group-${column.key}`}
                              className={
                                cellIndex === 0
                                  ? '!text-left font-semibold text-foreground'
                                  : '!text-left font-semibold text-foreground'
                              }
                            >
                              {cellIndex === 0 ? (
                                <span className="block text-left">
                                  {cellContent}
                                </span>
                              ) : (
                                cellContent
                              )}
                            </ShadcnTableCell>
                          );
                        })
                      ) : (
                        <ShadcnTableCell
                          colSpan={columns.length}
                          className="!text-left font-semibold text-foreground"
                        >
                          <span className="block text-left">
                            {groupLabel}
                          </span>
                        </ShadcnTableCell>
                      )}
                    </ShadcnTableRow>
                  )}
                  <ShadcnTableRow
                    className={cn(
                      onRowClick && 'cursor-pointer',
                      selected && 'data-table-selected-row'
                    )}
                    tabIndex={onRowClick ? 0 : undefined}
                    aria-selected={
                      selectedRowKey === undefined ? undefined : selected
                    }
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    onKeyDown={
                      onRowClick
                        ? (event) => handleRowKeyDown(event, row)
                        : undefined
                    }
                  >
                    {columns.map((col) => (
                      <ShadcnTableCell key={col.key}>
                        {col.render(row, index)}
                      </ShadcnTableCell>
                    ))}
                  </ShadcnTableRow>
                </React.Fragment>
              );
            }
          )}
        </ShadcnTableBody>
      </ShadcnTable>
    </div>
  );
}
