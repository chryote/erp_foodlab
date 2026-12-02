import { useMemo, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { fetchDefaultPackages } from '@/api/client';
import type { HorizontalMenuItem } from '@/components/ui/HorizontalMenuCard';
import {
  CMO_LIST_PAGE_SIZE,
  cmoQueryKeys,
  getPaymentTypeMenuTitle,
  groupDefaultPackagesByBrand,
  useCmoEnumsResource,
} from '@/lib/cmoResources';
import { useDebouncedSearch } from '@/lib/useDebouncedValue';
import type { PaketUsahaSelection } from '@/modules/CMO/PaketUsahaMenu';

interface PaketUsahaSelectionMenuProps {
  companyOwnerId: number;
  onSelect: (selection: PaketUsahaSelection) => void;
  onSelectChild: (item: HorizontalMenuItem) => void;
  inline?: boolean;
}

export function PaketUsahaSelectionMenu({
  companyOwnerId,
  onSelect,
  onSelectChild,
  inline = false,
}: PaketUsahaSelectionMenuProps) {
  const [search, setSearch] = useState('');
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search);
  const [selectedBrand, setSelectedBrand] = useState<string | null>(null);
  const { enums, error: enumsError } = useCmoEnumsResource(true);
  const packagesQuery = useInfiniteQuery({
    queryKey: [
      ...cmoQueryKeys.paketUsahaPackages,
      'menu',
      companyOwnerId,
      debouncedSearch,
    ],
    queryFn: ({ pageParam }) =>
      fetchDefaultPackages({
        page: pageParam,
        per_page: CMO_LIST_PAGE_SIZE,
        company_owner_id: companyOwnerId,
        search: debouncedSearch.trim() || undefined,
        sort: 'brand_name,id',
        include: 'company,packetVendor,packetCategory,packet',
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _pages, lastPageParam) => {
      if (lastPage.meta.last_page !== undefined) {
        return lastPageParam < lastPage.meta.last_page
          ? lastPageParam + 1
          : undefined;
      }
      return lastPage.data.length === CMO_LIST_PAGE_SIZE
        ? lastPageParam + 1
        : undefined;
    },
  });
  const packages = useMemo(
    () => packagesQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [packagesQuery.data]
  );
  const { brandNames, packagesByBrand } = useMemo(() => {
    const grouped = groupDefaultPackagesByBrand(packages, companyOwnerId);
    return {
      ...grouped,
      brandNames: grouped.brandNames.sort((left, right) =>
        left.localeCompare(right, 'id', { sensitivity: 'base' })
      ),
    };
  }, [companyOwnerId, packages]);
  const error =
    packagesQuery.error instanceof Error
      ? packagesQuery.error.message
      : packagesQuery.error
        ? 'Gagal memuat daftar Paket Usaha.'
        : enumsError;

  const loadMore = () => {
    if (packagesQuery.hasNextPage && !packagesQuery.isFetchingNextPage) {
      void packagesQuery.fetchNextPage();
    }
  };

  return (
    <div
      role="menu"
      aria-label="Paket Usaha"
      data-testid="paket-usaha-brand-list"
      className={
        inline
          ? 'w-full max-w-[420px] rounded-lg border border-border bg-card p-3 shadow-lg'
          : 'absolute left-1/2 top-full z-40 mt-2 w-[min(92vw,360px)] -translate-x-1/2 rounded-lg border border-border bg-card p-3 shadow-lg sm:left-0 sm:translate-x-0'
      }
    >
      <label className="mb-2 block text-xs font-medium text-muted-foreground" htmlFor="cmo-paket-usaha-search">
        Cari Paket Usaha
      </label>
      <input
        id="cmo-paket-usaha-search"
        type="search"
        value={search}
        onChange={(event) => setSearch(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            submitSearch();
          }
        }}
        placeholder="Cari nama brand..."
        className="mb-3 h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
        data-testid="paket-usaha-search"
      />

      {packagesQuery.isLoading ? (
        <p role="status" className="py-3 text-center text-sm text-muted-foreground">
          Memuat paket usaha...
        </p>
      ) : error ? (
        <div role="alert" className="py-3 text-sm text-destructive">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => void packagesQuery.refetch()}
            className="mt-1 underline"
          >
            Coba lagi
          </button>
        </div>
      ) : brandNames.length === 0 ? (
        <p className="py-3 text-center text-sm text-muted-foreground">
          Belum ada paket usaha untuk perusahaan ini.
        </p>
      ) : (
        <div
          className="max-h-48 space-y-1 overflow-y-auto overscroll-contain"
          data-testid="paket-usaha-brand-scroll"
          onScroll={(event) => {
            const element = event.currentTarget;
            if (
              element.scrollHeight - element.scrollTop - element.clientHeight <
              32
            ) {
              loadMore();
            }
          }}
        >
          {brandNames.map((brandName) => (
            <div key={brandName}>
              <button
                type="button"
                role="menuitem"
                aria-expanded={selectedBrand === brandName}
                aria-pressed={selectedBrand === brandName}
                data-testid={`paket-usaha-brand-${brandName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                onClick={() =>
                  setSelectedBrand((current) =>
                    current === brandName ? null : brandName
                  )
                }
                className={`flex min-h-10 w-full items-center justify-between rounded-md px-3 text-left text-sm font-medium hover:bg-primary/5 ${
                  selectedBrand === brandName
                    ? 'bg-primary/10 text-primary'
                    : 'text-card-foreground'
                }`}
              >
                <span>{brandName}</span>
                <span className="text-xs text-muted-foreground">
                  {packagesByBrand.get(brandName)?.length ?? 0}
                </span>
              </button>
              {selectedBrand === brandName && (
                <div
                  role="menu"
                  aria-label={`Opsi Pembayaran ${brandName}`}
                  className="ml-3 grid grid-cols-1 gap-1 border-l border-border py-1 pl-2"
                  data-testid="paket-usaha-payment-type-menu"
                >
                  {enums.payment_type.map((paymentType) => (
                    <button
                      key={paymentType.value}
                      type="button"
                      role="menuitem"
                      data-testid={`paket-usaha-payment-type-${paymentType.value}`}
                      onClick={() => {
                        const selection = {
                          brandName,
                          paymentType,
                          packages: packagesByBrand.get(brandName) ?? [],
                        };
                        onSelect(selection);
                        onSelectChild({
                          code: `PAKET_USAHA_${paymentType.value.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`,
                          title: `${brandName} - ${getPaymentTypeMenuTitle(paymentType)}`,
                        });
                      }}
                      className="rounded-md px-3 py-2 text-left text-xs font-semibold hover:bg-primary/5"
                    >
                      {getPaymentTypeMenuTitle(paymentType)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
          {packagesQuery.isFetchingNextPage && (
            <p role="status" className="py-2 text-center text-xs text-muted-foreground">
              Memuat lebih banyak...
            </p>
          )}
          {packagesQuery.isFetchNextPageError && (
            <button
              type="button"
              onClick={loadMore}
              className="w-full py-2 text-center text-xs text-destructive underline"
            >
              Gagal memuat. Coba lagi.
            </button>
          )}
        </div>
      )}
    </div>
  );
}
