import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Package, Scale, Truck, X } from 'lucide-react';
import type {
  DefaultPackage,
  ExpeditionDeliveryQuote,
} from '@/api/client';
import {
  Badge,
  Button,
  CardHeader,
  DataTable,
  DecimalInput,
  type DataTableColumn,
} from '@/components/ui';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/shadcn/accordion';
import { Combobox } from '@/components/ui/shadcn/combobox';
import { getApiErrorMessage } from '@/lib/apiErrors';
import {
  useExpeditionDeliveryQuotesQuery,
  useWilayahCascadingResource,
} from '@/lib/cmoResources';
import { useInfiniteDefaultPackagesQuery } from '@/lib/cpoResources';
import { useMenuCompany } from '@/lib/useMenuCompany';

interface QuoteRequest {
  provinsiId: number;
  kabupatenKotaId: number | null;
  defaultPackageId: number | null;
  weight: number;
  companyOwnerId: number;
  packageLabel: string | null;
}

type QuoteMode = 'package' | 'weight';

function getPackageLabel(pkg: DefaultPackage): string {
  const details = [pkg.packet?.name, pkg.packet_category?.name]
    .filter(Boolean)
    .join(' · ');
  return details ? `${pkg.brand_name} — ${details}` : pkg.brand_name;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
}

function getMatchedScopeLabel(scope: ExpeditionDeliveryQuote['matched_scope']) {
  switch (scope) {
    case 'kabupaten_kota':
      return 'Kabupaten / kota';
    case 'provinsi':
      return 'Provinsi';
    case 'expedition_fallback':
      return 'Tarif default';
    default:
      return scope;
  }
}

function getIsMobileViewport(): boolean {
  return (
    typeof window !== 'undefined' &&
    (typeof window.matchMedia !== 'function' ||
      window.matchMedia('(max-width: 767px)').matches)
  );
}

export default function CmoSimulasiOngkirPage() {
  const { company, loading: companyLoading, error: companyError } =
    useMenuCompany();
  const [provinsiId, setProvinsiId] = useState('');
  const [kabupatenKotaId, setKabupatenKotaId] = useState('');
  const [quoteMode, setQuoteMode] = useState<QuoteMode>('package');
  const [brandName, setBrandName] = useState('');
  const [defaultPackageId, setDefaultPackageId] = useState('');
  const [weight, setWeight] = useState('');
  const [isBrandComboboxOpen, setIsBrandComboboxOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [quoteRequest, setQuoteRequest] = useState<QuoteRequest | null>(null);
  const [isResultsModalOpen, setIsResultsModalOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(getIsMobileViewport);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;

    const mediaQuery = window.matchMedia('(max-width: 767px)');
    const updateViewport = () => setIsMobileViewport(mediaQuery.matches);
    mediaQuery.addEventListener('change', updateViewport);

    return () => mediaQuery.removeEventListener('change', updateViewport);
  }, []);

  const parsedProvinsiId = provinsiId ? Number(provinsiId) : null;
  const {
    provinsiList,
    kabupatenList,
    loadingProvinsi,
    loadingKabupaten,
    error: wilayahError,
  } = useWilayahCascadingResource(parsedProvinsiId, null, null);

  const packagesQuery = useInfiniteDefaultPackagesQuery(
    'brand_name,id',
    Boolean(company),
    'vendor',
    company?.id ?? null
  );
  useEffect(() => {
    if (
      !isBrandComboboxOpen ||
      !packagesQuery.hasNextPage ||
      packagesQuery.isFetchingNextPage
    ) {
      return;
    }

    void packagesQuery.fetchNextPage();
  }, [
    isBrandComboboxOpen,
    packagesQuery.fetchNextPage,
    packagesQuery.hasNextPage,
    packagesQuery.isFetchingNextPage,
  ]);
  const packages = useMemo(
    () => packagesQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [packagesQuery.data]
  );
  const brands = useMemo(
    () =>
      [...new Set(packages.map((pkg) => pkg.brand_name))].sort((a, b) =>
        a.localeCompare(b)
      ),
    [packages]
  );
  const brandPackages = packages.filter((pkg) => pkg.brand_name === brandName);
  const selectedPackage = packages.find(
    (pkg) => pkg.id === Number(defaultPackageId)
  );

  const quoteQuery = useExpeditionDeliveryQuotesQuery(
    quoteRequest?.provinsiId ?? null,
    quoteRequest?.kabupatenKotaId ?? null,
    quoteRequest?.weight ?? null,
    quoteRequest?.companyOwnerId ?? null,
    quoteRequest !== null,
    quoteRequest?.defaultPackageId ?? null
  );

  const columns = useMemo<DataTableColumn<ExpeditionDeliveryQuote>[]>(
    () => [
      {
        key: 'expedition',
        header: 'Ekspedisi',
        render: (row) => (
          <div className="flex items-center gap-2 font-semibold">
            <Truck className="size-4 text-primary" aria-hidden="true" />
            {row.expedition_name}
          </div>
        ),
      },
      {
        key: 'delivery_fee',
        header: 'Tarif tujuan',
        render: (row) => (
          <span className="font-semibold">
            {formatCurrency(Number(row.delivery_fee))}
          </span>
        ),
      },
      {
        key: 'weight',
        header: 'Berat',
        render: (row) => `${Number(row.weight).toLocaleString('id-ID')} kg`,
      },
      {
        key: 'estimasi',
        header: 'Estimasi',
        render: (row) => (
          <span>
            {row.estimasi ? `${row.estimasi} hari` : 'Belum tersedia'}
          </span>
        ),
      },
      {
        key: 'matched_scope',
        header: 'Tarif berdasarkan',
        render: (row) => (
          <Badge variant="neutral">
            {getMatchedScopeLabel(row.matched_scope)}
          </Badge>
        ),
      },
    ],
    []
  );

  const invalidateQuote = () => {
    setQuoteRequest(null);
    setFormError(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    if (!company) {
      setFormError('Perusahaan pemilik belum tersedia.');
      return;
    }
    if (!parsedProvinsiId) {
      setFormError('Provinsi tujuan wajib dipilih.');
      return;
    }

    let parsedWeight: number;
    let selectedDefaultPackageId: number | null = null;
    let packageLabel: string | null = null;

    if (quoteMode === 'package') {
      if (!brandName) {
        setFormError('Brand wajib dipilih.');
        return;
      }
      if (!defaultPackageId || !selectedPackage) {
        setFormError('Paket wajib dipilih.');
        return;
      }

      parsedWeight = Number(selectedPackage.weight);
      if (
        selectedPackage.weight == null ||
        !Number.isFinite(parsedWeight) ||
        parsedWeight <= 0
      ) {
        setFormError(
          'Berat paket belum tersedia. Pilih opsi berat kiriman untuk mengisi berat secara manual.'
        );
        return;
      }
      selectedDefaultPackageId = selectedPackage.id;
      packageLabel = getPackageLabel(selectedPackage);
    } else {
      parsedWeight = Number(weight.replace(',', '.'));
      if (!Number.isFinite(parsedWeight) || parsedWeight <= 0) {
        setFormError('Berat kiriman harus lebih besar dari 0 kg.');
        return;
      }
    }

    setQuoteRequest({
      provinsiId: parsedProvinsiId,
      kabupatenKotaId: kabupatenKotaId
        ? Number(kabupatenKotaId)
        : null,
      defaultPackageId: selectedDefaultPackageId,
      weight: parsedWeight,
      companyOwnerId: company.id,
      packageLabel,
    });
    setIsResultsModalOpen(isMobileViewport);
  };

  if (companyLoading) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Memuat data perusahaan...
      </p>
    );
  }

  if (companyError || !company) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {companyError ?? 'Perusahaan pemilik tidak ditemukan.'}
      </p>
    );
  }

  const destination = provinsiList.find(
    (province) => province.id === parsedProvinsiId
  );
  const destinationCity = kabupatenList.find(
    (city) => city.id === Number(kabupatenKotaId)
  );
  const summaryLocation = destinationCity
    ? `${destinationCity.name}, ${destination?.name ?? ''}`
    : destination?.name ?? 'Pilih tujuan pengiriman';
  const quoteError = getApiErrorMessage(
    quoteQuery.error,
    'Gagal memuat simulasi ongkir.'
  );

  return (
    <main className="mx-auto w-full max-w-340">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-start">
        <section
          className="min-w-0 border-b border-border md:flex md:h-[calc(100dvh-12rem)] md:flex-col md:overflow-y-auto md:border-b-0 md:px-1"
          aria-label="Detail pengiriman"
        >
          <CardHeader
            eyebrow="CMO / Pengiriman"
            title="Simulasi ongkir"
            subtitle="Pilih tujuan, lalu gunakan berat paket atau masukkan berat kiriman secara manual."
          />

          <form
            onSubmit={handleSubmit}
            className="space-y-5 pb-5 md:min-h-0 md:flex-1"
          >
            <div className="space-y-5">
              <section
                className="space-y-3"
                aria-label="Pilih provinsi dan kabupaten atau kota"
              >
                <p className="text-xs font-bold uppercase tracking-wide text-primary">
                  01 · Pilih provinsi &amp; kabupaten/kota
                </p>
                <div
                  className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
                  role="group"
                  aria-label="Lokasi tujuan"
                >
                  <div className="space-y-1.5">
                    <p className="text-sm font-medium">Provinsi tujuan</p>
                    <Combobox
                      options={provinsiList.map((province) => ({
                        value: String(province.id),
                        label: province.name,
                      }))}
                      value={provinsiId}
                      onValueChange={(value) => {
                        setProvinsiId(value);
                        setKabupatenKotaId('');
                        invalidateQuote();
                      }}
                      disabled={loadingProvinsi}
                      className="h-9 w-full justify-between rounded-lg border border-input bg-background px-3 py-1.5 text-sm font-normal text-foreground shadow-xs transition-colors hover:bg-background hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                      placeholder={
                        loadingProvinsi
                          ? 'Memuat provinsi...'
                          : 'Pilih provinsi...'
                      }
                      searchPlaceholder="Cari provinsi..."
                      emptyMessage="Provinsi tidak ditemukan."
                    />
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-sm font-medium">
                      Kabupaten / kota tujuan
                    </p>
                    <Combobox
                      options={kabupatenList.map((city) => ({
                        value: String(city.id),
                        label: city.name,
                      }))}
                      value={kabupatenKotaId}
                      onValueChange={(value) => {
                        setKabupatenKotaId(value);
                        invalidateQuote();
                      }}
                      disabled={!provinsiId || loadingKabupaten}
                      className="h-9 w-full justify-between rounded-lg border border-input bg-background px-3 py-1.5 text-sm font-normal text-foreground shadow-xs transition-colors hover:bg-background hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                      placeholder={
                        !provinsiId
                          ? 'Pilih provinsi dahulu...'
                          : loadingKabupaten
                            ? 'Memuat kabupaten / kota...'
                            : 'Pilih kabupaten / kota...'
                      }
                      searchPlaceholder="Cari kabupaten / kota..."
                      emptyMessage="Kabupaten / kota tidak ditemukan."
                    />
                  </div>
                </div>
              </section>
            </div>

            <Accordion
              type="single"
              collapsible={false}
              value={quoteMode}
              onValueChange={(value) => {
                if (value !== 'package' && value !== 'weight') return;

                setQuoteMode(value);
                if (value === 'package') {
                  setWeight('');
                } else {
                  setBrandName('');
                  setDefaultPackageId('');
                }
                invalidateQuote();
              }}
              className="w-full space-y-2"
            >
              <AccordionItem value="package" className="border-0">
                <AccordionTrigger className="py-0 text-xs font-bold uppercase tracking-wide text-primary hover:no-underline">
                  02 · Pilih brand &amp; paket
                </AccordionTrigger>
                <AccordionContent className="space-y-3 px-0 pt-3 pb-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                    <div className="space-y-1.5">
                      <p className="text-sm font-medium">Brand</p>
                      <Combobox
                        options={brands.map((brand) => ({
                          value: brand,
                          label: brand,
                        }))}
                        value={brandName}
                        onValueChange={(value) => {
                          setBrandName(value);
                          setDefaultPackageId('');
                          invalidateQuote();
                        }}
                        disabled={packagesQuery.isLoading}
                        onOpenChange={setIsBrandComboboxOpen}
                        className="h-9 w-full justify-between rounded-lg border border-input bg-background px-3 py-1.5 text-sm font-normal text-foreground shadow-xs transition-colors hover:bg-background hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                        placeholder={
                          packagesQuery.isLoading
                            ? 'Memuat brand...'
                            : 'Pilih brand...'
                        }
                        searchPlaceholder="Cari brand..."
                        emptyMessage="Brand tidak ditemukan."
                      />
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-sm font-medium">Paket</p>
                      <Combobox
                        options={brandPackages.map((pkg) => ({
                          value: String(pkg.id),
                          label: getPackageLabel(pkg),
                        }))}
                        value={defaultPackageId}
                        onValueChange={(value) => {
                          setDefaultPackageId(value);
                          invalidateQuote();
                        }}
                        disabled={!brandName || packagesQuery.isLoading}
                        className="h-9 w-full justify-between rounded-lg border border-input bg-background px-3 py-1.5 text-sm font-normal text-foreground shadow-xs transition-colors hover:bg-background hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                        placeholder={
                          !brandName
                            ? 'Pilih brand dahulu...'
                            : packagesQuery.isLoading
                              ? 'Memuat paket...'
                              : 'Pilih paket...'
                        }
                        searchPlaceholder="Cari paket..."
                        emptyMessage="Paket tidak ditemukan."
                      />
                    </div>
                  </div>
                  {selectedPackage && (
                    <p className="text-xs text-muted-foreground">
                      Berat yang digunakan:{' '}
                      {selectedPackage.weight != null
                        ? `${Number(selectedPackage.weight).toLocaleString('id-ID')} kg`
                        : 'belum tersedia'}
                    </p>
                  )}
                </AccordionContent>
              </AccordionItem>
              <AccordionItem value="weight" className="border-0">
                <AccordionTrigger className="py-0 text-xs font-bold uppercase tracking-wide text-primary hover:no-underline">
                  03 · Pilih berat kiriman
                </AccordionTrigger>
                <AccordionContent className="px-3 pt-3 pb-3">
                  <DecimalInput
                    id="shipping-quote-weight"
                    data-testid="shipping-quote-weight"
                    label="Berat kiriman (kg)"
                    value={weight}
                    onChange={(value) => {
                      setWeight(value);
                      invalidateQuote();
                    }}
                  />
                </AccordionContent>
              </AccordionItem>
            </Accordion>

            {(wilayahError || packagesQuery.isError) && (
              <p role="alert" className="text-sm text-destructive">
                {wilayahError ??
                  getApiErrorMessage(
                    packagesQuery.error,
                    'Gagal memuat daftar paket default.'
                  )}
              </p>
            )}
            {formError && (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
              {quoteRequest && (
                <Button
                  type="button"
                  variant="secondary"
                  className="md:hidden"
                  onClick={() => setIsResultsModalOpen(true)}
                >
                  Lihat hasil simulasi
                </Button>
              )}
              <Button
                type="submit"
                data-testid="shipping-quote-submit"
                disabled={quoteQuery.isFetching}
                className="gap-2"
              >
                <Scale className="size-4" aria-hidden="true" />
                {quoteQuery.isFetching
                  ? 'Menghitung tarif...'
                  : 'Simulasikan ongkir'}
              </Button>
            </div>
          </form>
        </section>

        {isResultsModalOpen && (
          <div
            className="fixed inset-0 z-40 bg-black/45 md:hidden"
            onClick={() => setIsResultsModalOpen(false)}
          />
        )}
        <section
          className={`${
            isResultsModalOpen ? 'block' : 'hidden'
          } fixed inset-4 z-50 max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl border border-border bg-background p-4 shadow-2xl md:static md:flex md:h-[calc(100dvh-12rem)] md:max-h-none md:flex-col md:overflow-y-auto md:rounded-none md:border-0 md:bg-transparent md:py-0 md:px-1 md:shadow-none`}
          data-testid="shipping-quote-results-panel"
          role={
            isResultsModalOpen && isMobileViewport ? 'dialog' : undefined
          }
          aria-modal={
            isResultsModalOpen && isMobileViewport ? true : undefined
          }
          aria-label="Hasil simulasi"
        >
          <div className="mb-4 flex items-start justify-between gap-3 md:mb-3">
            <div>
              <div className="flex items-center gap-2">
                <Package className="size-5 text-primary" aria-hidden="true" />
                <h2
                  id="shipping-quote-results"
                  className="text-base font-semibold"
                >
                  Hasil simulasi
                </h2>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {quoteRequest
                  ? `${company.name} → ${summaryLocation}${quoteRequest.packageLabel ? ` · ${quoteRequest.packageLabel}` : ''} · ${quoteRequest.weight.toLocaleString('id-ID')} kg`
                  : 'Lengkapi detail pengiriman untuk membandingkan tarif.'}
              </p>
            </div>
            <Button
              variant="secondary"
              className="h-9 w-9 shrink-0 p-0 md:hidden"
              aria-label="Tutup hasil simulasi"
              title="Tutup hasil simulasi"
              onClick={() => setIsResultsModalOpen(false)}
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>

          {quoteError && (
            <p role="alert" className="text-sm text-destructive">
              {quoteError}
            </p>
          )}
          {quoteRequest && !quoteError && (
            <DataTable
              columns={columns}
              data={quoteQuery.data ?? []}
              rowKey={(row) => row.expedition_id}
              emptyMessage={
                quoteQuery.isLoading
                  ? 'Menghitung tarif ekspedisi...'
                  : 'Belum ada tarif yang cocok untuk detail pengiriman ini.'
              }
              emptyTestId="shipping-quote-empty"
            />
          )}
        </section>
      </div>
    </main>
  );
}
