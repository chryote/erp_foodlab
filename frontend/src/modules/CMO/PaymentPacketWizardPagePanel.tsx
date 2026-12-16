import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import type {
  Company,
  DefaultPackage,
  Expedition,
  ExpeditionDeliveryQuote,
  GeneratePaymentPacketInvoicePayload,
  Ingredient,
  Item,
  ItemPacket,
  PaymentPacket,
  PaymentPacketInvoice,
  PaymentPacketPayload,
  PaymentType,
  SyncPaymentPacketItemInput,
} from '@/api/client';
import { fetchDefaultPackages } from '@/api/client';
import {
  Badge,
  Button,
  ConfirmDialog,
  Modal,
  SelectInput,
  SummaryBanner,
  TextInput,
  TextareaInput,
} from '@/components/ui';
import {
  DEFAULT_CMO_ENUMS,
  useExpeditionDeliveryQuotesQuery,
  useWilayahCascadingResource,
} from '@/lib/cmoResources';
import { cn } from '@/lib/utils';
import { formatCapitalIdr } from '@/modules/CFO/CapitalCompanyCrudModal';
import { copyTextToClipboard } from '@/modules/CMO/copyTextToClipboard';
import {
  OutletMapPicker,
  formatLatLngString,
  getProvinsiCenter,
  parseLatLngString,
} from '@/modules/CMO/OutletMapPicker';
import { resolvePackageOwnerName } from '@/modules/CMO/PaymentPacketDetailModal';
import {
  ContractSigningLinkCard,
  formatInvoiceTimestamp,
  formatVaNumberDisplay,
  getInvoiceStatusBadgeProps,
  parseMandiriVaDisplay,
} from '@/modules/CMO/PaymentPacketInvoiceModal';

interface WizardPacketItemDraft {
  rowId: number;
  item_id: number;
  item_name: string;
  item_code: string;
  quantity: string;
  price: string;
}

const BRAND_OPTIONS_PAGE_SIZE = 10;

interface ApiComboboxOption {
  value: string;
  label: string;
}

interface ApiComboboxProps {
  id: string;
  label: string;
  options: ApiComboboxOption[];
  value: string;
  placeholder: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  loading?: boolean;
  loadingMore?: boolean;
  hasMore?: boolean;
  error?: string | null;
  validationError?: string;
  onOpenChange?: (open: boolean) => void;
  onSearchChange?: (search: string) => void;
  onLoadMore?: () => void;
  onRetry?: () => void;
}

const ApiCombobox: React.FC<ApiComboboxProps> = ({
  id,
  label,
  options,
  value,
  placeholder,
  disabled = false,
  onChange,
  loading = false,
  loadingMore = false,
  hasMore = false,
  error = null,
  validationError,
  onOpenChange,
  onSearchChange,
  onLoadMore,
  onRetry,
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const selected = options.find((option) => option.value === value);
  const filteredOptions = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return options
      .filter(
        (option) =>
          !term ||
          option.label.toLocaleLowerCase().includes(term) ||
          option.value.toLocaleLowerCase().includes(term)
      )
      .slice(0, 50);
  }, [options, search]);

  const updateOpen = (nextOpen: boolean) => {
    setOpen(nextOpen);
    onOpenChange?.(nextOpen);
  };

  const selectOption = (option: ApiComboboxOption) => {
    onChange(option.value);
    setSearch('');
    onSearchChange?.('');
    updateOpen(false);
    setActiveIndex(0);
  };

  return (
    <div
      data-testid={`${id}-field`}
      className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:gap-3"
      onBlur={(event) => {
        if (
          !event.currentTarget.contains(event.relatedTarget as Node | null)
        ) {
          updateOpen(false);
        }
      }}
    >
      <label
        htmlFor={id}
        className="text-sm font-medium leading-snug text-foreground"
      >
        {label}
      </label>
      <div className="relative min-w-0">
        <input
          id={id}
          data-testid={id}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={`${id}-listbox`}
          autoComplete="off"
          disabled={disabled}
          aria-invalid={Boolean(validationError)}
          aria-describedby={validationError ? `${id}-validation-error` : undefined}
          value={open ? search : (selected?.label ?? '')}
          placeholder={placeholder}
          onFocus={() => {
            updateOpen(true);
            setSearch('');
            onSearchChange?.('');
          }}
          onChange={(event) => {
            setSearch(event.currentTarget.value);
            onSearchChange?.(event.currentTarget.value);
            setActiveIndex(0);
            updateOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              const nextIndex = Math.min(
                activeIndex + 1,
                Math.max(filteredOptions.length - 1, 0)
              );
              setActiveIndex(nextIndex);
              optionRefs.current[nextIndex]?.focus();
            } else if (event.key === 'Enter' && filteredOptions[activeIndex]) {
              event.preventDefault();
              selectOption(filteredOptions[activeIndex]);
            } else if (event.key === 'Escape') {
              updateOpen(false);
            }
          }}
          className={`h-9 w-full rounded-lg border bg-background px-3 text-sm text-foreground shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 ${
            validationError ? 'border-destructive' : 'border-input'
          }`}
        />
        {validationError && (
          <p
            id={`${id}-validation-error`}
            role="alert"
            className="mt-1 text-xs text-destructive"
          >
            {validationError}
          </p>
        )}
        {open && !disabled && (
          <div
            id={`${id}-listbox`}
            role="listbox"
            aria-label={label}
            className="absolute z-50 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md"
            onScroll={(event) => {
              const element = event.currentTarget;
              if (
                element.scrollHeight - element.scrollTop - element.clientHeight <
                  32 &&
                hasMore &&
                !loadingMore
              ) {
                onLoadMore?.();
              }
            }}
          >
            {loading && filteredOptions.length === 0 ? (
              <p role="status" className="px-3 py-2 text-sm text-muted-foreground">
                Memuat brand...
              </p>
            ) : filteredOptions.length === 0 && !error ? (
              <p className="px-3 py-2 text-sm text-muted-foreground">
                Data tidak ditemukan.
              </p>
            ) : (
              filteredOptions.map((option, index) => (
                <button
                  key={option.value}
                  ref={(element) => {
                    optionRefs.current[index] = element;
                  }}
                  id={`${id}-option-${index}`}
                  type="button"
                  role="option"
                  aria-selected={option.value === value}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selectOption(option)}
                  className={`w-full rounded-md px-3 py-2 text-left text-sm ${
                    index === activeIndex
                      ? 'bg-accent text-accent-foreground'
                      : 'hover:bg-accent/70'
                  }`}
                >
                  {option.label}
                </button>
              ))
            )}
            {error && (
              <div className="px-3 py-2 text-sm text-destructive">
                <p role="alert">{error}</p>
                <button
                  type="button"
                  className="mt-1 underline"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={onRetry}
                >
                  Coba lagi
                </button>
              </div>
            )}
            {loadingMore && (
              <p role="status" className="px-3 py-2 text-center text-xs text-muted-foreground">
                Memuat lebih banyak...
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export interface PaymentPacketWizardPanelProps {
  activeCompany: Company | null;
  brandName: string;
  onBrandChange: (brandName: string) => void;
  initialPaymentType: string | null;
  defaultPackages: DefaultPackage[];
  expeditions: Expedition[];
  items: Item[];
  itemPackets: ItemPacket[];
  ingredients: Ingredient[];
  editingPacket: PaymentPacket | null;
  mutating: boolean;
  onCancelEdit: () => void;
  onClearExternalError: () => void;
  onCreatePacket: (
    payload: PaymentPacketPayload
  ) => Promise<PaymentPacket | null>;
  onUpdatePacket: (
    id: number,
    payload: PaymentPacketPayload
  ) => Promise<PaymentPacket | null>;
  onPatchPacket: (
    id: number,
    payload: Partial<PaymentPacketPayload>
  ) => Promise<PaymentPacket | null>;
  onSyncItems: (
    paymentPacketId: number,
    items: SyncPaymentPacketItemInput[]
  ) => Promise<PaymentPacket | null>;
  onGenerateInvoice: (
    paymentPacketId: number,
    payload?: GeneratePaymentPacketInvoicePayload
  ) => Promise<PaymentPacketInvoice | null>;
  onSyncInvoice: (
    invoiceId: number
  ) => Promise<PaymentPacketInvoice | null>;
}

function getDefaultPackageOwnerLabel(pkg: DefaultPackage): string {
  if (pkg.company_id != null) {
    return pkg.company?.name ?? `Perusahaan #${pkg.company_id}`;
  }
  if (pkg.packet_vendor_id != null) {
    return pkg.packet_vendor?.name ?? `Vendor #${pkg.packet_vendor_id}`;
  }
  return '-';
}

export const PaymentPacketWizardPanel: React.FC<
  PaymentPacketWizardPanelProps
> = ({
  activeCompany,
  brandName,
  onBrandChange,
  initialPaymentType,
  defaultPackages,
  expeditions,
  items,
  itemPackets,
  ingredients,
  editingPacket,
  mutating,
  onCancelEdit,
  onClearExternalError,
  onCreatePacket,
  onUpdatePacket,
  onPatchPacket,
  onSyncItems,
  onGenerateInvoice,
  onSyncInvoice,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [draftPacket, setDraftPacket] = useState<PaymentPacket | null>(null);
  const [generatedInvoice, setGeneratedInvoice] =
    useState<PaymentPacketInvoice | null>(null);
  const [statusSyncMessage, setStatusSyncMessage] = useState<string | null>(
    null
  );
  const [countdownLabel, setCountdownLabel] = useState<string | null>(null);
  const [copiedInvoiceField, setCopiedInvoiceField] = useState<
    'bank' | 'va' | null
  >(null);

  // Screen 1 fields
  const [defaultPackageId, setDefaultPackageId] = useState('');
  const [paymentType, setPaymentType] = useState(
    initialPaymentType || DEFAULT_CMO_ENUMS.payment_type[0]?.value || 'DP'
  );
  const [nik, setNik] = useState('');
  const [name, setName] = useState('');
  const [jenisKelamin, setJenisKelamin] = useState('Laki-laki');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [waNumber, setWaNumber] = useState('');
  const [outletAddress, setOutletAddress] = useState('');
  const [sameAsOutletAddress, setSameAsOutletAddress] = useState(true);
  const [sendAddress, setSendAddress] = useState('');
  const [provinsiId, setProvinsiId] = useState('');
  const [kabupatenKotaId, setKabupatenKotaId] = useState('');
  const [kecamatanId, setKecamatanId] = useState('');
  const [kelurahanId, setKelurahanId] = useState('');
  const [latitudeLongitude, setLatitudeLongitude] = useState('');
  const [mapFocusCenter, setMapFocusCenter] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    seq: number;
  } | null>(null);

  // Screen 2 fields
  const [selectedExpeditionId, setSelectedExpeditionId] = useState<
    number | null
  >(null);
  const [confirmExpeditionOpen, setConfirmExpeditionOpen] = useState(false);

  // Screen 3 fields
  const [defaultItemRows, setDefaultItemRows] = useState<
    WizardPacketItemDraft[]
  >([]);
  const [additionalRows, setAdditionalRows] = useState<WizardPacketItemDraft[]>(
    []
  );
  const [itemSearch, setItemSearch] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [nextRowId, setNextRowId] = useState(1);

  const [localError, setLocalErrorState] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [validationDialog, setValidationDialog] = useState<{
    step: 1 | 2 | 3 | 4;
    messages: string[];
  } | null>(null);
  const setLocalError = (message: string | null) => {
    setLocalErrorState(message);
    setValidationDialog(
      message ? { step, messages: [message] } : null
    );
  };
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const [brandSearch, setBrandSearch] = useState('');
  const [brandComboboxOpen, setBrandComboboxOpen] = useState(false);

  const showValidationErrors = (
    errorStep: 1 | 2 | 3 | 4,
    errors: Record<string, string>
  ) => {
    setFieldErrors(errors);
    setValidationDialog({
      step: errorStep,
      messages: Object.values(errors),
    });
  };

  const clearFieldError = (field: string) => {
    setFieldErrors((previous) => {
      if (!(field in previous)) {
        return previous;
      }
      const next = { ...previous };
      delete next[field];
      return next;
    });
  };

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const parsedProvinsiId = provinsiId ? Number(provinsiId) : null;
  const parsedKabupatenId = kabupatenKotaId ? Number(kabupatenKotaId) : null;
  const parsedKecamatanId = kecamatanId ? Number(kecamatanId) : null;

  const {
    provinsiList,
    kabupatenList,
    kecamatanList,
    kelurahanList,
    loadingProvinsi,
    loadingKabupaten,
    loadingKecamatan,
    loadingKelurahan,
  } = useWilayahCascadingResource(
    parsedProvinsiId,
    parsedKabupatenId,
    parsedKecamatanId,
    true
  );

  const normalizedBrandSearch = brandSearch.trim();
  const brandOptionsQuery = useInfiniteQuery({
    queryKey: [
      'cmo',
      'payment-packet-brand-options',
      activeCompany?.id,
      normalizedBrandSearch,
    ],
    queryFn: ({ pageParam }) =>
      fetchDefaultPackages({
        page: pageParam,
        per_page: BRAND_OPTIONS_PAGE_SIZE,
        company_owner_id: activeCompany?.id,
        search: normalizedBrandSearch || undefined,
        sort: 'brand_name,id',
        include: 'company,packetVendor,packetCategory,packet,ingredients.item',
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) => {
      if (lastPage.meta.last_page !== undefined) {
        return lastPageParam < lastPage.meta.last_page
          ? lastPageParam + 1
          : undefined;
      }
      return lastPage.data.length === BRAND_OPTIONS_PAGE_SIZE
        ? lastPageParam + 1
        : undefined;
    },
    enabled: brandComboboxOpen && activeCompany !== null,
  });
  const brandOptionPackages = useMemo(
    () => brandOptionsQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [brandOptionsQuery.data]
  );
  const pagedBrandNames = useMemo(() => {
    const namesByBrand = new Map<string, string>();
    brandOptionPackages.forEach((pkg) => {
      const name = pkg.brand_name.trim();
      const normalizedName = name.toLocaleLowerCase();
      if (name && !namesByBrand.has(normalizedName)) {
        namesByBrand.set(normalizedName, name);
      }
    });
    return Array.from(namesByBrand.values()).sort((first, second) =>
      first.localeCompare(second, 'id', { sensitivity: 'base' })
    );
  }, [brandOptionPackages]);
  const brandOptionsError =
    brandOptionsQuery.error instanceof Error
      ? brandOptionsQuery.error.message
      : brandOptionsQuery.error
        ? 'Gagal memuat daftar brand Paket Usaha.'
        : null;
  const availableDefaultPackages = useMemo(() => {
    const packagesById = new Map<number, DefaultPackage>();
    brandOptionPackages.forEach((pkg) => packagesById.set(pkg.id, pkg));
    defaultPackages.forEach((pkg) => packagesById.set(pkg.id, pkg));
    return Array.from(packagesById.values());
  }, [brandOptionPackages, defaultPackages]);

  const brandPackages = useMemo(() => {
    const normalizedBrand = brandName?.trim().toLowerCase() ?? '';
    if (!normalizedBrand) {
      return availableDefaultPackages;
    }
    return availableDefaultPackages.filter(
      (pkg) => pkg.brand_name?.trim().toLowerCase() === normalizedBrand
    );
  }, [availableDefaultPackages, brandName]);

  const packageOptions = useMemo(() => {
    const source =
      brandPackages.length > 0 ? brandPackages : availableDefaultPackages;
    return source.map((pkg) => ({
      value: String(pkg.id),
      label: `${pkg.packet?.name ?? pkg.brand_name} — ${pkg.packet_category?.name ?? '-'} (${getDefaultPackageOwnerLabel(pkg)}) • ${Number(pkg.weight ?? 0).toLocaleString('id-ID', { maximumFractionDigits: 2 })} kg • ${formatCapitalIdr(Number(pkg.price ?? 0))}`,
    }));
  }, [availableDefaultPackages, brandPackages]);

  const selectedPackageObj = useMemo(() => {
    const pkgId = Number(defaultPackageId);
    if (pkgId) {
      return (
        availableDefaultPackages.find((p) => Number(p.id) === pkgId) ??
        draftPacket?.default_package ??
        null
      );
    }
    return draftPacket?.default_package ?? null;
  }, [availableDefaultPackages, defaultPackageId, draftPacket?.default_package]);

  const selectedPackageWeight = Number(selectedPackageObj?.weight ?? 0);
  const effectiveQuoteProvinsiId =
    parsedProvinsiId ?? draftPacket?.provinsi_id ?? null;
  const effectiveQuoteKabupatenId =
    parsedKabupatenId ?? draftPacket?.kabupaten_kota_id ?? null;

  const deliveryQuotesQuery = useExpeditionDeliveryQuotesQuery(
    effectiveQuoteProvinsiId,
    effectiveQuoteKabupatenId,
    selectedPackageWeight,
    activeCompany?.id ?? null,
    step === 2 && effectiveQuoteProvinsiId !== null
  );

  const quotesByExpeditionId = useMemo(() => {
    const map = new Map<number, ExpeditionDeliveryQuote>();
    for (const quote of deliveryQuotesQuery.data ?? []) {
      map.set(Number(quote.expedition_id), quote);
    }
    return map;
  }, [deliveryQuotesQuery.data]);

  const brandOptions = useMemo(
    () => {
      const optionsByBrand = new Map<string, string>();
      [...pagedBrandNames, brandName]
        .map((name) => name.trim())
        .filter(Boolean)
        .forEach((name) => {
          const normalized = name.toLocaleLowerCase();
          if (!optionsByBrand.has(normalized)) {
            optionsByBrand.set(normalized, name);
          }
        });
      return Array.from(optionsByBrand.values()).map((name) => ({
        value: name,
        label: name,
      }));
    },
    [brandName, pagedBrandNames]
  );

  const resetWizard = useCallback(() => {
    setStep(1);
    setDraftPacket(null);
    setGeneratedInvoice(null);
    setStatusSyncMessage(null);
    setCountdownLabel(null);
    const firstPkg =
      brandPackages[0] ?? availableDefaultPackages[0] ?? null;
    setDefaultPackageId(firstPkg ? String(firstPkg.id) : '');
    setPaymentType(
      initialPaymentType || DEFAULT_CMO_ENUMS.payment_type[0]?.value || 'DP'
    );
    setNik('');
    setName('');
    setJenisKelamin('Laki-laki');
    setEmail('');
    setPhoneNumber('');
    setWaNumber('');
    setOutletAddress('');
    setSameAsOutletAddress(true);
    setSendAddress('');
    setProvinsiId('');
    setKabupatenKotaId('');
    setKecamatanId('');
    setKelurahanId('');
    setLatitudeLongitude('');
    setMapFocusCenter(null);
    setSelectedExpeditionId(null);
    setConfirmExpeditionOpen(false);
    setDefaultItemRows([]);
    setAdditionalRows([]);
    setItemSearch('');
    setDropdownOpen(false);
    setNextRowId(1);
    setFieldErrors({});
    setLocalError(null);
    setValidationDialog(null);
  }, [availableDefaultPackages, brandPackages, initialPaymentType]);

  // Pre-select first package & payment_type when entering fresh
  useEffect(() => {
    if (editingPacket || draftPacket) {
      return;
    }
    if (initialPaymentType) {
      setPaymentType(initialPaymentType);
    }
    const available =
      brandPackages.length > 0 ? brandPackages : availableDefaultPackages;
    if (available.length > 0 && !available.some((p) => String(p.id) === defaultPackageId)) {
      setDefaultPackageId(String(available[0].id));
    }
    const selectedPackage = availableDefaultPackages.find(
      (pkg) => String(pkg.id) === defaultPackageId
    );
    if (
      selectedPackage &&
      selectedPackage.brand_name.trim() !== brandName
    ) {
      onBrandChange(selectedPackage.brand_name.trim());
    }
  }, [
    availableDefaultPackages,
    brandPackages,
    brandName,
    defaultPackageId,
    draftPacket,
    editingPacket,
    initialPaymentType,
    onBrandChange,
  ]);

  const hydratedEditPacketRef = useRef<PaymentPacket | null>(null);

  const hydrateFromPacket = useCallback(
    (sourcePacket: PaymentPacket) => {
      setStep(1);
      setDraftPacket(sourcePacket);
      setGeneratedInvoice(sourcePacket.invoices?.[0] ?? null);
      setStatusSyncMessage(null);
      setCountdownLabel(null);
      setDefaultPackageId(String(sourcePacket.default_package_id));
      onBrandChange(
        sourcePacket.default_package?.brand_name?.trim() ??
          availableDefaultPackages.find(
            (pkg) => pkg.id === sourcePacket.default_package_id
          )?.brand_name ??
          ''
      );
      setPaymentType(String(sourcePacket.payment_type));
      setNik(sourcePacket.nik ?? '');
      setName(sourcePacket.name ?? '');
      setJenisKelamin(sourcePacket.jenis_kelamin ?? 'Laki-laki');
      setEmail(sourcePacket.email ?? '');
      setPhoneNumber(sourcePacket.phone_number ?? '');
      setWaNumber(sourcePacket.wa_number ?? '');
      const resolvedOutlet =
        sourcePacket.outlet_address ?? sourcePacket.send_address ?? '';
      const isSameAddress =
        sourcePacket.outlet_address == null
          ? true
          : resolvedOutlet.trim() === (sourcePacket.send_address ?? '').trim();
      setOutletAddress(resolvedOutlet);
      setSameAsOutletAddress(isSameAddress);
      setSendAddress(
        isSameAddress
          ? (sourcePacket.send_address ?? resolvedOutlet)
          : (sourcePacket.send_address ?? '')
      );
      setProvinsiId(
        sourcePacket.provinsi_id ? String(sourcePacket.provinsi_id) : ''
      );
      setKabupatenKotaId(
        sourcePacket.kabupaten_kota_id
          ? String(sourcePacket.kabupaten_kota_id)
          : ''
      );
      setKecamatanId(
        sourcePacket.kecamatan_id ? String(sourcePacket.kecamatan_id) : ''
      );
      setKelurahanId(
        sourcePacket.kelurahan_id ? String(sourcePacket.kelurahan_id) : ''
      );
      setLatitudeLongitude(sourcePacket.latitude_longitude ?? '');
      setSelectedExpeditionId(sourcePacket.expedition_id ?? null);
      setConfirmExpeditionOpen(false);

      const existingItems = sourcePacket.items ?? [];
      let rowCounter = 1;
      const defRows: WizardPacketItemDraft[] = existingItems
        .filter((line) => !line.is_addition)
        .map((line) => ({
          rowId: rowCounter++,
          item_id: Number(line.item_id),
          item_name: line.item?.name ?? `Item #${line.item_id}`,
          item_code: line.item?.code ?? '-',
          quantity: String(line.quantity ?? 1),
          price: String(line.price ?? 0),
        }));
      const addRows: WizardPacketItemDraft[] = existingItems
        .filter((line) => line.is_addition)
        .map((line) => ({
          rowId: rowCounter++,
          item_id: Number(line.item_id),
          item_name: line.item?.name ?? `Item #${line.item_id}`,
          item_code: line.item?.code ?? '-',
          quantity: String(line.quantity ?? 1),
          price: String(line.price ?? 0),
        }));

      setDefaultItemRows(defRows);
      setAdditionalRows(addRows);
      setNextRowId(rowCounter);
      setItemSearch('');
      setDropdownOpen(false);
      setLocalError(null);
    },
    [availableDefaultPackages, onBrandChange]
  );

  // Hydrate when editing an existing packet
  useEffect(() => {
    if (!editingPacket) {
      hydratedEditPacketRef.current = null;
      return;
    }
    if (hydratedEditPacketRef.current === editingPacket) {
      return;
    }
    hydratedEditPacketRef.current = editingPacket;
    hydrateFromPacket(editingPacket);
  }, [editingPacket, hydrateFromPacket]);

  const populateDefaultItemsFromPackage = useCallback(
    (packageId: number, existingPacket: PaymentPacket | null) => {
      // If editing/continuing and packet already has saved default items for the SAME default_package_id, keep them
      const existingDefaults = (existingPacket?.items ?? []).filter(
        (line) => !line.is_addition
      );
      if (
        existingPacket &&
        Number(existingPacket.default_package_id) === packageId &&
        existingDefaults.length > 0
      ) {
        let counter = 1;
        setDefaultItemRows(
          existingDefaults.map((line) => ({
            rowId: counter++,
            item_id: Number(line.item_id),
            item_name: line.item?.name ?? `Item #${line.item_id}`,
            item_code: line.item?.code ?? '-',
            quantity: String(line.quantity ?? 1),
            price: String(line.price ?? 0),
          }))
        );
        return;
      }

      const pkg =
        availableDefaultPackages.find((p) => Number(p.id) === packageId) ??
        existingPacket?.default_package ??
        null;

      const pkgIngredients =
        pkg?.ingredients && pkg.ingredients.length > 0
          ? pkg.ingredients
          : ingredients.filter(
              (ing) => Number(ing.default_package_id) === packageId
            );

      const itemsById = new Map<number, Item>();
      for (const item of items) {
        itemsById.set(Number(item.id), item);
      }

      const rows: WizardPacketItemDraft[] = pkgIngredients.map((ing, idx) => {
        const matchedItem = itemsById.get(Number(ing.item_id)) ?? ing.item;
        const matchedIp = itemPackets.find((ip) => {
          if (Number(ip.item_id) !== Number(ing.item_id)) {
            return false;
          }
          if (pkg?.packet_id != null && Number(ip.packet_id) !== Number(pkg.packet_id)) {
            return false;
          }
          if (pkg?.company_id != null) {
            return Number(ip.company_id) === Number(pkg.company_id);
          }
          if (pkg?.packet_vendor_id != null) {
            return (
              Number(ip.packet_vendor_id) === Number(pkg.packet_vendor_id)
            );
          }
          return true;
        });

        const quantity =
          matchedIp?.quantity ??
          (pkg?.item_packet &&
          Number(pkg.item_packet.item_id) === Number(ing.item_id)
            ? pkg.item_packet.quantity
            : 1);

        return {
          rowId: idx + 1,
          item_id: Number(ing.item_id),
          item_name: matchedItem?.name ?? `Item #${ing.item_id}`,
          item_code: matchedItem?.code ?? '-',
          quantity: String(quantity ?? 1),
          price: String(ing.price ?? 0),
        };
      });

      setDefaultItemRows(rows);
    },
    [availableDefaultPackages, ingredients, itemPackets, items]
  );

  // Screen 1 Submit -> Next
  const handleNextFromStep1 = async () => {
    setLocalError(null);
    onClearExternalError();

    const pkgId = Number(defaultPackageId);
    const provId = Number(provinsiId);
    const kabId = Number(kabupatenKotaId);
    const kecId = Number(kecamatanId);
    const kelId = Number(kelurahanId);

    const trimmedEmail = email.trim();
    const trimmedOutletAddress = outletAddress.trim();
    const trimmedSendAddress = sendAddress.trim();
    const trimmedLatLng = latitudeLongitude.trim();
    const errors: Record<string, string> = {};

    if (!pkgId) errors.package = 'Pilih Paket wajib dipilih.';
    if (!/^\d{16}$/.test(nik.trim())) {
      errors.nik = 'NIK wajib terdiri dari 16 digit angka.';
    }
    if (!name.trim()) errors.name = 'Nama wajib diisi.';
    if (!jenisKelamin) errors.gender = 'Jenis Kelamin wajib dipilih.';
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = 'Format email tidak valid.';
    }
    if (!phoneNumber.trim()) {
      errors.phone = 'Nomor seluler wajib diisi.';
    }
    if (!sameAsOutletAddress && !trimmedOutletAddress) {
      errors.outletAddress = 'Alamat Gerai wajib diisi.';
    }
    if (!trimmedSendAddress) {
      errors.sendAddress = 'Alamat Kirim wajib diisi.';
    }
    if (!provId) errors.province = 'Provinsi kirim wajib dipilih.';
    if (!kabId) errors.city = 'Kabupaten/Kota kirim wajib dipilih.';
    if (!kecId) errors.district = 'Kecamatan kirim wajib dipilih.';
    if (!kelId) errors.village = 'Kelurahan kirim wajib dipilih.';
    if (trimmedLatLng && !parseLatLngString(trimmedLatLng)) {
      errors.coordinates =
        'Format koordinat harus "latitude, longitude" (contoh: -6.917464, 107.619123).';
    }
    if (Object.keys(errors).length > 0) {
      showValidationErrors(1, errors);
      return;
    }

    const resolvedOutletAddress = sameAsOutletAddress
      ? trimmedSendAddress
      : trimmedOutletAddress;
    const payload: PaymentPacketPayload = {
      ...(activeCompany ? { company_owner_id: activeCompany.id } : {}),
      default_package_id: pkgId,
      expedition_id: selectedExpeditionId,
      payment_type: paymentType as PaymentType,
      is_reorder: false,
      nik: nik.trim(),
      name: name.trim(),
      jenis_kelamin: jenisKelamin,
      email: trimmedEmail || null,
      phone_number: phoneNumber.trim(),
      wa_number: waNumber.trim() || null,
      outlet_address: resolvedOutletAddress,
      send_address: trimmedSendAddress,
      provinsi_id: provId,
      kabupaten_kota_id: kabId,
      kecamatan_id: kecId,
      kelurahan_id: kelId,
      latitude_longitude: trimmedLatLng || null,
    };

    const saved = draftPacket
      ? await onUpdatePacket(draftPacket.id, payload)
      : await onCreatePacket(payload);

    if (!saved) {
      return;
    }

    setDraftPacket(saved);
    setSelectedExpeditionId(saved.expedition_id ?? selectedExpeditionId);
    setStep(2);
  };

  // Screen 2 Submit -> Simpan (confirm -> patch expedition_id -> populate Screen 3 items -> Step 3)
  const handleRequestSaveExpedition = () => {
    setLocalError(null);
    onClearExternalError();
    if (!draftPacket) {
      showValidationErrors(2, {
        draft: 'Data paket pembayaran belum tersimpan.',
      });
      return;
    }
    if (!selectedExpeditionId) {
      showValidationErrors(2, {
        expedition: 'Silakan pilih ekspedisi terlebih dahulu.',
      });
      return;
    }
    setConfirmExpeditionOpen(true);
  };

  const handleConfirmSaveExpedition = async () => {
    setConfirmExpeditionOpen(false);
    if (!draftPacket || !selectedExpeditionId) {
      return;
    }

    const updated = await onPatchPacket(draftPacket.id, {
      expedition_id: selectedExpeditionId,
    });
    if (!updated) {
      return;
    }

    setDraftPacket(updated);
    populateDefaultItemsFromPackage(updated.default_package_id, updated);
    setStep(3);
  };

  // Screen 3 item search & rows
  const ownerItems = useMemo(() => {
    if (!activeCompany) {
      return items;
    }
    return items.filter(
      (item) =>
        item.company_owner_id == null ||
        Number(item.company_owner_id) === Number(activeCompany.id)
    );
  }, [activeCompany, items]);

  const activeDefaultPackageId = Number(
    selectedPackageObj?.id ??
      defaultPackageId ??
      draftPacket?.default_package_id ??
      0
  );

  const currentPackageItems = useMemo(() => {
    const allowedIds = new Set<number>();
    const fallbackItemsById = new Map<number, Item>();

    for (const row of defaultItemRows) {
      const id = Number(row.item_id);
      if (Number.isFinite(id) && id > 0) {
        allowedIds.add(id);
      }
    }

    for (const ing of selectedPackageObj?.ingredients ?? []) {
      const id = Number(ing.item_id);
      if (Number.isFinite(id) && id > 0) {
        allowedIds.add(id);
        if (ing.item) {
          fallbackItemsById.set(id, ing.item);
        }
      }
    }

    if (activeDefaultPackageId > 0) {
      for (const ing of ingredients) {
        if (Number(ing.default_package_id) === activeDefaultPackageId) {
          const id = Number(ing.item_id);
          if (Number.isFinite(id) && id > 0) {
            allowedIds.add(id);
            if (ing.item) {
              fallbackItemsById.set(id, ing.item);
            }
          }
        }
      }
    }

    const ownerItemsById = new Map<number, Item>();
    for (const item of ownerItems) {
      ownerItemsById.set(Number(item.id), item);
    }

    const resolved: Item[] = [];
    for (const id of allowedIds) {
      const matched = ownerItemsById.get(id) ?? fallbackItemsById.get(id);
      if (matched) {
        resolved.push(matched);
      }
    }

    return resolved;
  }, [
    activeDefaultPackageId,
    defaultItemRows,
    ingredients,
    ownerItems,
    selectedPackageObj,
  ]);

  const addableBaseItems = currentPackageItems;

  const addedAdditionalItemIds = useMemo(
    () => new Set(additionalRows.map((row) => row.item_id)),
    [additionalRows]
  );

  const selectableAdditionalItems = useMemo(() => {
    const term = itemSearch.trim().toLowerCase();
    return addableBaseItems.filter((item) => {
      if (addedAdditionalItemIds.has(Number(item.id))) {
        return false;
      }
      if (!term) {
        return true;
      }
      return (
        item.name.toLowerCase().includes(term) ||
        (item.code ?? '').toLowerCase().includes(term)
      );
    });
  }, [addableBaseItems, addedAdditionalItemIds, itemSearch]);

  const additionalItemPriceById = useMemo(() => {
    const map = new Map<number, number>();

    const registerIngredient = (ing: Ingredient) => {
      const id = Number(ing.item_id);
      const price = Number(ing.price);
      if (!Number.isFinite(id) || !Number.isFinite(price) || price < 0) {
        return;
      }
      map.set(id, price);
    };

    if (activeDefaultPackageId > 0) {
      for (const ing of ingredients) {
        if (Number(ing.default_package_id) === activeDefaultPackageId) {
          registerIngredient(ing);
        }
      }
    }

    for (const ing of selectedPackageObj?.ingredients ?? []) {
      registerIngredient(ing);
    }

    for (const row of defaultItemRows) {
      const price = Number(row.price);
      if (Number.isFinite(price) && price >= 0) {
        map.set(Number(row.item_id), price);
      }
    }

    return map;
  }, [
    activeDefaultPackageId,
    defaultItemRows,
    ingredients,
    selectedPackageObj,
  ]);

  const resolveAdditionalItemPrice = useCallback(
    (itemId: number): string => {
      const resolved = additionalItemPriceById.get(Number(itemId));
      return resolved !== undefined ? String(resolved) : '0';
    },
    [additionalItemPriceById]
  );

  const handleAddAdditionalItem = (item: Item) => {
    setLocalError(null);
    onClearExternalError();
    const itemId = Number(item.id);
    if (addedAdditionalItemIds.has(itemId)) {
      return;
    }
    setAdditionalRows((prev) => [
      ...prev,
      {
        rowId: nextRowId,
        item_id: itemId,
        item_name: item.name,
        item_code: item.code ?? '-',
        quantity: '1',
        price: resolveAdditionalItemPrice(itemId),
      },
    ]);
    setNextRowId((prev) => prev + 1);
    setItemSearch('');
    setDropdownOpen(false);
  };

  const handleUpdateAdditionalRow = (
    rowId: number,
    patch: Partial<Pick<WizardPacketItemDraft, 'quantity'>>
  ) => {
    setLocalError(null);
    setAdditionalRows((prev) =>
      prev.map((row) => (row.rowId === rowId ? { ...row, ...patch } : row))
    );
  };

  const handleRemoveAdditionalRow = (rowId: number) => {
    setLocalError(null);
    setFieldErrors((previous) => {
      const next = { ...previous };
      delete next[`additional-${rowId}-quantity`];
      delete next[`additional-${rowId}-price`];
      return next;
    });
    setAdditionalRows((prev) => prev.filter((row) => row.rowId !== rowId));
  };

  const additionalItemsSubtotal = useMemo(
    () =>
      additionalRows.reduce((sum, row) => {
        const qty = parseInt(row.quantity, 10);
        const price = parseFloat(row.price);
        if (!Number.isFinite(qty) || !Number.isFinite(price)) {
          return sum;
        }
        return sum + qty * price;
      }, 0),
    [additionalRows]
  );

  // Screen 3 Submit -> Next (sync-items + auto create invoice -> Step 4)
  const handleNextFromStep3 = async () => {
    setLocalError(null);
    onClearExternalError();

    if (!draftPacket) {
      showValidationErrors(3, {
        draft: 'Data paket pembayaran belum tersedia.',
      });
      return;
    }

    const payloadItems: SyncPaymentPacketItemInput[] = [];

    for (const row of defaultItemRows) {
      const qty = Math.max(1, parseInt(row.quantity, 10) || 1);
      const price = Math.max(0, parseFloat(row.price) || 0);
      payloadItems.push({
        item_id: row.item_id,
        is_addition: false,
        quantity: qty,
        price: Math.round(price * 100) / 100,
      });
    }

    const errors: Record<string, string> = {};
    for (const row of additionalRows) {
      const qty = parseInt(row.quantity, 10);
      if (!Number.isFinite(qty) || qty < 1) {
        errors[`additional-${row.rowId}-quantity`] =
          `Quantity bahan tambahan "${row.item_name}" minimal 1.`;
      }
      const price = row.price ? parseFloat(row.price) : 0;
      if (!Number.isFinite(price) || price < 0) {
        errors[`additional-${row.rowId}-price`] =
          `Harga bahan tambahan "${row.item_name}" tidak valid.`;
      }
      if (Object.keys(errors).length > 0) continue;
      payloadItems.push({
        item_id: row.item_id,
        is_addition: true,
        quantity: qty,
        price: Math.round(price * 100) / 100,
      });
    }
    if (Object.keys(errors).length > 0) {
      showValidationErrors(3, errors);
      return;
    }

    const syncedPacket = await onSyncItems(draftPacket.id, payloadItems);
    if (!syncedPacket) {
      return;
    }
    setDraftPacket(syncedPacket);

    const invoice = await onGenerateInvoice(syncedPacket.id, {
      bank: 'mandiri',
      use_midtrans: true,
    });
    if (!invoice) {
      return;
    }

    setGeneratedInvoice(invoice);
    setStatusSyncMessage(null);
    setStep(4);
  };

  useEffect(() => {
    if (
      step !== 4 ||
      !generatedInvoice?.expires_at ||
      generatedInvoice.payment_status !== 'pending'
    ) {
      setCountdownLabel(null);
      return;
    }

    const expiryMs = new Date(generatedInvoice.expires_at).getTime();
    if (Number.isNaN(expiryMs)) {
      setCountdownLabel(null);
      return;
    }

    const updateCountdown = () => {
      const diffSeconds = Math.max(0, Math.floor((expiryMs - Date.now()) / 1000));
      if (diffSeconds <= 0) {
        setCountdownLabel('Waktu habis — silakan cek status atau buat ulang VA');
        return;
      }
      const mins = Math.floor(diffSeconds / 60);
      const secs = diffSeconds % 60;
      setCountdownLabel(
        `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      );
    };

    updateCountdown();
    const timer = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(timer);
  }, [step, generatedInvoice?.expires_at, generatedInvoice?.payment_status]);

  const handleCheckPaymentStatus = async () => {
    if (!generatedInvoice) {
      return;
    }
    setLocalError(null);
    setStatusSyncMessage(null);
    const updated = await onSyncInvoice(generatedInvoice.id);
    if (!updated) {
      return;
    }
    setGeneratedInvoice(updated);
    const badge = getInvoiceStatusBadgeProps(updated.payment_status);
    setStatusSyncMessage(
      `Status terbaru dari Midtrans: ${badge.label}.`
    );
  };

  // Screen 4 Ok -> Complete wizard
  const handleCompleteWizard = () => {
    onClearExternalError();
    if (editingPacket) {
      onCancelEdit();
    }
    resetWizard();
  };

  const handleCopyInvoiceField = async (
    field: 'bank' | 'va',
    text: string
  ) => {
    const copied = await copyTextToClipboard(text);
    if (copied) {
      setCopiedInvoiceField(field);
      window.setTimeout(() => setCopiedInvoiceField(null), 2000);
    } else {
      setLocalError(`Gagal menyalin ${field === 'bank' ? 'bank' : 'VA'}.`);
    }
  };

  const isEditing = editingPacket !== null;
  const activeStepTitle =
    step === 1
      ? 'Data Pelanggan & Paket'
      : step === 2
        ? 'Pilih Ekspedisi'
        : step === 3
          ? 'Bahan Baku Paket & Tambahan'
          : 'Invoice / Pembayaran';

  const selectedExpedition = expeditions.find(
    (e) => Number(e.id) === Number(selectedExpeditionId)
  );

  return (
    <div
      data-testid="payment-packet-wizard"
      className="flex flex-col gap-4"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            {isEditing ? 'Edit Paket Pembayaran' : 'Input Paket Pembayaran'}
          </h3>
          <p className="text-xs text-muted-foreground">
            Langkah {step} dari 4 — {activeStepTitle}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {(isEditing || draftPacket !== null) && (
            <Button
              type="button"
              variant="ghost"
              className="h-7 px-2 text-xs"
              data-testid="payment-packet-wizard-cancel"
              onClick={() => {
                onClearExternalError();
                onCancelEdit();
                resetWizard();
              }}
            >
              {isEditing ? 'Batal Edit' : 'Reset'}
            </Button>
          )}
          <Badge
            variant="neutral"
            data-testid="payment-packet-wizard-step-badge"
          >
            Screen {step}/4
          </Badge>
        </div>
      </div>

      {localError && (
        <div
          role="alert"
          data-testid="payment-packet-wizard-error"
          className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700"
        >
          {localError}
        </div>
      )}

      {step === 1 && (
        <div
          data-testid="payment-packet-wizard-step-1"
          className="flex flex-col gap-3"
        >
          <ApiCombobox
            id="payment-packet-brand-select"
            label="Pilih Brand"
            options={brandOptions}
            value={brandName}
            placeholder="Cari atau pilih brand..."
            loading={brandOptionsQuery.isLoading}
            loadingMore={brandOptionsQuery.isFetchingNextPage}
            hasMore={Boolean(brandOptionsQuery.hasNextPage)}
            error={brandOptionsError}
            onOpenChange={setBrandComboboxOpen}
            onSearchChange={setBrandSearch}
            onLoadMore={() => {
              if (
                brandOptionsQuery.hasNextPage &&
                !brandOptionsQuery.isFetchingNextPage
              ) {
                void brandOptionsQuery.fetchNextPage();
              }
            }}
            onRetry={() => void brandOptionsQuery.refetch()}
            onChange={(nextBrand) => {
              setLocalError(null);
              onBrandChange(nextBrand);
              const normalizedBrand = nextBrand.trim().toLocaleLowerCase();
              const firstBrandPackage = availableDefaultPackages.find(
                (pkg) =>
                  pkg.brand_name.trim().toLocaleLowerCase() === normalizedBrand
              );
              setDefaultPackageId(
                firstBrandPackage ? String(firstBrandPackage.id) : ''
              );
            }}
          />

          <ApiCombobox
            id="payment-packet-default_package_id-select"
            label="Pilih Paket"
            options={packageOptions}
            value={defaultPackageId}
            placeholder="Pilih paket default..."
            validationError={fieldErrors.package}
            onChange={(nextValue) => {
              setLocalError(null);
              clearFieldError('package');
              setDefaultPackageId(nextValue);
              const selectedPackage = availableDefaultPackages.find(
                (pkg) => String(pkg.id) === nextValue
              );
              if (selectedPackage) {
                onBrandChange(selectedPackage.brand_name.trim());
              }
            }}
          />

          <TextInput
            id="payment-packet-nik-input"
            data-testid="payment-packet-nik-input"
            label="NIK"
            labelPlacement="left"
            maxLength={16}
            inputMode="numeric"
            placeholder="16 digit NIK"
            value={nik}
            error={fieldErrors.nik}
            onChange={(e) => {
              setLocalError(null);
              clearFieldError('nik');
              setNik(e.target.value.replace(/\D/g, '').slice(0, 16));
            }}
          />

          <TextInput
            id="payment-packet-name-input"
            data-testid="payment-packet-name-input"
            label="Nama"
            labelPlacement="left"
            placeholder="Nama lengkap pelanggan"
            value={name}
            error={fieldErrors.name}
            onChange={(e) => {
              setLocalError(null);
              clearFieldError('name');
              setName(e.target.value);
            }}
          />

          <SelectInput
            id="payment-packet-jenis_kelamin-select"
            data-testid="payment-packet-jenis_kelamin-select"
            label="Jenis Kelamin"
            labelPlacement="left"
            options={[
              { value: 'Laki-laki', label: 'Laki-laki' },
              { value: 'Perempuan', label: 'Perempuan' },
            ]}
            value={jenisKelamin}
            error={fieldErrors.gender}
            onChange={(e) => {
              setLocalError(null);
              clearFieldError('gender');
              setJenisKelamin(e.target.value);
            }}
          />

          <TextInput
            id="payment-packet-email-input"
            data-testid="payment-packet-email-input"
            label="Email"
            labelPlacement="left"
            type="email"
            placeholder="contoh@email.com"
            value={email}
            error={fieldErrors.email}
            onChange={(e) => {
              setLocalError(null);
              clearFieldError('email');
              setEmail(e.target.value);
            }}
          />

          <TextInput
            id="payment-packet-phone_number-input"
            data-testid="payment-packet-phone_number-input"
            label="Nomor Seluler"
            labelPlacement="left"
            placeholder="08xxxxxxxxxx"
            value={phoneNumber}
            error={fieldErrors.phone}
            onChange={(e) => {
              setLocalError(null);
              clearFieldError('phone');
              setPhoneNumber(e.target.value);
            }}
          />

          <TextInput
            id="payment-packet-wa_number-input"
            data-testid="payment-packet-wa_number-input"
            label="Nomor WA"
            labelPlacement="left"
            placeholder="08xxxxxxxxxx (opsional)"
            value={waNumber}
            onChange={(e) => {
              setLocalError(null);
              setWaNumber(e.target.value);
            }}
          />

          <section
            aria-label="Alamat Kirim"
            data-testid="payment-packet-send-address-group"
            className="space-y-3 rounded-xl border border-border p-3"
          >
            <h3 className="text-sm font-semibold text-foreground">
              Alamat Kirim
            </h3>
            <TextareaInput
              id="payment-packet-send_address-input"
              data-testid="payment-packet-send_address-input"
              label="Alamat Kirim"
              labelPlacement="left"
              placeholder="Alamat lengkap pengiriman..."
              value={sendAddress}
              error={fieldErrors.sendAddress}
              onChange={(e) => {
                setLocalError(null);
                clearFieldError('sendAddress');
                setSendAddress(e.target.value);
              }}
            />

            <ApiCombobox
              id="payment-packet-provinsi_id-select"
              label="Provinsi kirim"
              placeholder={
                loadingProvinsi ? 'Memuat provinsi...' : 'Pilih provinsi...'
              }
              options={provinsiList.map((p) => ({
                value: String(p.id),
                label: p.name,
              }))}
              value={provinsiId}
              validationError={fieldErrors.province}
              onChange={(nextProvId) => {
                setLocalError(null);
                clearFieldError('province');
                setProvinsiId(nextProvId);
                setKabupatenKotaId('');
                setKecamatanId('');
                setKelurahanId('');

                const matchedProv = provinsiList.find(
                  (p) => String(p.id) === nextProvId
                );
                const center = getProvinsiCenter(matchedProv);
                if (center) {
                  setLatitudeLongitude(
                    formatLatLngString(center.lat, center.lng)
                  );
                  setMapFocusCenter((prev) => ({
                    lat: center.lat,
                    lng: center.lng,
                    zoom: 10,
                    seq: (prev?.seq ?? 0) + 1,
                  }));
                }
              }}
            />

            <ApiCombobox
              id="payment-packet-kabupaten_kota_id-select"
              label="Kabupaten/Kota kirim"
              disabled={!provinsiId || loadingKabupaten}
              placeholder={
                !provinsiId
                  ? 'Pilih provinsi dahulu...'
                  : loadingKabupaten
                    ? 'Memuat kab/kota...'
                    : 'Pilih kabupaten/kota...'
              }
              options={kabupatenList.map((k) => ({
                value: String(k.id),
                label: k.name,
              }))}
              value={kabupatenKotaId}
              validationError={fieldErrors.city}
              onChange={(nextId) => {
                setLocalError(null);
                clearFieldError('city');
                setKabupatenKotaId(nextId);
                setKecamatanId('');
                setKelurahanId('');
              }}
            />

            <ApiCombobox
              id="payment-packet-kecamatan_id-select"
              label="Kecamatan kirim"
              disabled={!kabupatenKotaId || loadingKecamatan}
              placeholder={
                !kabupatenKotaId
                  ? 'Pilih kab/kota dahulu...'
                  : loadingKecamatan
                    ? 'Memuat kecamatan...'
                    : 'Pilih kecamatan...'
              }
              options={kecamatanList.map((k) => ({
                value: String(k.id),
                label: k.name,
              }))}
              value={kecamatanId}
              validationError={fieldErrors.district}
              onChange={(nextId) => {
                setLocalError(null);
                clearFieldError('district');
                setKecamatanId(nextId);
                setKelurahanId('');
              }}
            />

            <ApiCombobox
              id="payment-packet-kelurahan_id-select"
              label="Kelurahan kirim"
              disabled={!kecamatanId || loadingKelurahan}
              placeholder={
                !kecamatanId
                  ? 'Pilih kecamatan dahulu...'
                  : loadingKelurahan
                    ? 'Memuat kelurahan...'
                    : 'Pilih kelurahan...'
              }
              options={kelurahanList.map((k) => ({
                value: String(k.id),
                label: k.name,
              }))}
              value={kelurahanId}
              validationError={fieldErrors.village}
              onChange={(nextId) => {
                setLocalError(null);
                clearFieldError('village');
                setKelurahanId(nextId);
              }}
            />
          </section>

          <section
            aria-label="Alamat Gerai"
            data-testid="payment-packet-outlet-address-group"
            className="space-y-3 rounded-xl border border-border p-3"
          >
            <h3 className="text-sm font-semibold text-foreground">
              Alamat Gerai
            </h3>
            {!sameAsOutletAddress && (
              <TextareaInput
                id="payment-packet-outlet_address-input"
                data-testid="payment-packet-outlet_address-input"
                label="Alamat Gerai"
                labelPlacement="left"
                placeholder="Alamat lengkap gerai..."
                value={outletAddress}
                error={fieldErrors.outletAddress}
                onChange={(e) => {
                  setLocalError(null);
                  clearFieldError('outletAddress');
                  setOutletAddress(e.target.value);
                }}
              />
            )}

            <label
              htmlFor="payment-packet-same-address-checkbox"
              className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground select-none"
            >
              <input
                id="payment-packet-same-address-checkbox"
                data-testid="payment-packet-same-address-checkbox"
                type="checkbox"
                className="h-4 w-4 rounded border-input accent-primary"
                checked={sameAsOutletAddress}
                onChange={(e) => {
                  setLocalError(null);
                  clearFieldError('outletAddress');
                  clearFieldError('sendAddress');
                  setSameAsOutletAddress(e.target.checked);
                }}
              />
              <span>Alamat gerai sama dengan alamat kirim</span>
            </label>

            <OutletMapPicker
              value={latitudeLongitude}
              onChange={(next) => {
                setLocalError(null);
                clearFieldError('coordinates');
                setLatitudeLongitude(next);
              }}
              defaultSearchQuery={
                sameAsOutletAddress ? sendAddress : outletAddress
              }
              focusCenter={mapFocusCenter}
              centerPinMode
              centerPinColor="#4285F4"
            />
            {fieldErrors.coordinates && (
              <p
                role="alert"
                data-testid="payment-packet-coordinates-error"
                className="text-xs text-destructive"
              >
                {fieldErrors.coordinates}
              </p>
            )}
          </section>

          <div className="flex justify-end pt-2">
            <Button
              type="button"
              disabled={mutating}
              data-testid="payment-packet-wizard-next-1"
              onClick={handleNextFromStep1}
            >
              {mutating ? 'Menyimpan...' : 'Next'}
            </Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div
          data-testid="payment-packet-wizard-step-2"
          className="flex flex-col gap-3"
        >
          <div
            data-testid="expedition-quote-context-banner"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/30 px-3.5 py-2 text-xs"
          >
            <span className="text-muted-foreground">
              Tujuan:{' '}
              <strong className="text-foreground">
                {kabupatenList.find((k) => Number(k.id) === effectiveQuoteKabupatenId)?.name ??
                  draftPacket?.kabupaten_kota?.name ??
                  '-'}
                ,{' '}
                {provinsiList.find((p) => Number(p.id) === effectiveQuoteProvinsiId)?.name ??
                  draftPacket?.provinsi?.name ??
                  '-'}
              </strong>
            </span>
            <Badge variant="neutral" data-testid="expedition-quote-weight-badge">
              Berat Paket:{' '}
              {selectedPackageWeight.toLocaleString('id-ID', {
                maximumFractionDigits: 2,
              })}{' '}
              kg
            </Badge>
          </div>

          <div className="overflow-hidden rounded-xl border border-border">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/40">
                <tr>
                  <th colSpan={3} className="px-3 py-2 font-semibold">
                    Ekspedisi
                  </th>
                </tr>
                <tr className="border-t border-border/60 text-muted-foreground">
                  <th className="px-3 py-2 font-medium">Nama Ekspedisi</th>
                  <th className="px-3 py-2 font-medium">Biaya Pengiriman</th>
                  <th className="px-3 py-2 text-right font-medium">Pilih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {expeditions.length === 0 ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="px-3 py-4 text-center text-muted-foreground"
                    >
                      Belum ada data ekspedisi untuk perusahaan ini.
                    </td>
                  </tr>
                ) : (
                  expeditions.map((exp) => {
                    const isSelected =
                      Number(selectedExpeditionId) === Number(exp.id);
                    const quote = quotesByExpeditionId.get(Number(exp.id));
                    const resolvedFee = quote
                      ? Number(quote.delivery_fee)
                      : Number(exp.delivery_fee ?? 0);
                    return (
                      <tr
                        key={exp.id}
                        data-testid={`expedition-option-row-${exp.id}`}
                        className={cn(
                          'transition-colors',
                          isSelected ? 'bg-primary/10' : 'hover:bg-muted/30'
                        )}
                      >
                        <td className="px-3 py-2.5 font-medium text-foreground">
                          <div>{exp.name}</div>
                          {quote?.estimasi && (
                            <div className="text-[11px] font-normal text-muted-foreground">
                              Estimasi: {quote.estimasi} hari
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {deliveryQuotesQuery.isLoading
                            ? 'Menghitung tarif...'
                            : formatCapitalIdr(resolvedFee)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <Button
                            type="button"
                            variant={isSelected ? 'primary' : 'secondary'}
                            className="h-7 px-2.5 text-xs"
                            data-testid={`select-expedition-btn-${exp.id}`}
                            onClick={() => {
                              setLocalError(null);
                              clearFieldError('expedition');
                              setSelectedExpeditionId(exp.id);
                            }}
                          >
                            {isSelected ? 'Dipilih' : 'Pilih'}
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {fieldErrors.expedition && (
            <p
              role="alert"
              data-testid="payment-packet-expedition-error"
              className="text-xs text-destructive"
            >
              {fieldErrors.expedition}
            </p>
          )}

          <div className="flex items-center justify-between pt-2">
            <Button
              type="button"
              variant="secondary"
              data-testid="payment-packet-wizard-back-2"
              onClick={() => {
                setLocalError(null);
                setStep(1);
              }}
            >
              Kembali
            </Button>
            <Button
              type="button"
              disabled={mutating || expeditions.length === 0}
              data-testid="payment-packet-wizard-save-2"
              onClick={handleRequestSaveExpedition}
            >
              {mutating ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div
          data-testid="payment-packet-wizard-step-3"
          className="flex flex-col gap-3"
        >
          <div className="overflow-hidden rounded-xl border border-border">
            <div className="flex items-center justify-between border-b border-border bg-muted/40 px-3 py-2 text-xs font-semibold">
              <span>Bahan Baku Paket Default (is_addition: false)</span>
              <Badge variant="neutral">{defaultItemRows.length} item</Badge>
            </div>
            {defaultItemRows.length === 0 ? (
              <p className="px-3 py-3 text-xs text-muted-foreground">
                Paket default ini tidak memiliki daftar bahan baku.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border text-muted-foreground">
                  <tr>
                    <th className="px-3 py-1.5">Item</th>
                    <th className="px-3 py-1.5">Qty</th>
                    <th className="px-3 py-1.5">Harga</th>
                    <th className="px-3 py-1.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {defaultItemRows.map((row, idx) => {
                    const rowTotal =
                      (parseInt(row.quantity, 10) || 1) *
                      (parseFloat(row.price) || 0);
                    return (
                      <tr
                        key={row.rowId}
                        data-testid={`default-packet-item-row-${idx}`}
                      >
                        <td className="px-3 py-2 font-medium">
                          {row.item_name}
                        </td>
                        <td className="px-3 py-2">{row.quantity}</td>
                        <td className="px-3 py-2">
                          {formatCapitalIdr(parseFloat(row.price) || 0)}
                        </td>
                        <td className="px-3 py-2 text-right font-medium">
                          {formatCapitalIdr(rowTotal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <div ref={searchContainerRef} className="relative">
            <TextInput
              id="payment-packet-additional-item-search"
              data-testid="payment-packet-additional-item-search"
              label="Tambah Bahan Baku"
              labelPlacement="left"
              autoComplete="off"
              placeholder={
                addableBaseItems.length === 0
                  ? 'Tidak ada item pada paket default'
                  : 'Cari item bahan baku tambahan...'
              }
              disabled={addableBaseItems.length === 0}
              value={itemSearch}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setItemSearch(e.target.value);
                setDropdownOpen(true);
              }}
            />

            {dropdownOpen && addableBaseItems.length > 0 && (
              <div
                role="listbox"
                data-testid="payment-packet-additional-item-dropdown"
                className="absolute right-0 z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-border bg-card shadow-lg sm:w-[calc(100%-152px)]"
              >
                {selectableAdditionalItems.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-muted-foreground">
                    {addedAdditionalItemIds.size >= addableBaseItems.length
                      ? 'Semua item sudah ditambahkan.'
                      : 'Item tidak ditemukan.'}
                  </div>
                ) : (
                  selectableAdditionalItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={false}
                      data-testid={`additional-item-option-${item.id}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleAddAdditionalItem(item)}
                      className="flex w-full cursor-pointer items-center justify-between border-b border-border/50 px-3 py-2 text-left text-xs transition-colors last:border-b-0 hover:bg-muted/70"
                    >
                      <span className="font-medium text-foreground">
                        {item.name}
                      </span>
                      <span className="ml-2 shrink-0 text-[11px] text-muted-foreground">
                        {item.code ? `${item.code} • ` : ''}
                        {formatCapitalIdr(
                          parseFloat(
                            resolveAdditionalItemPrice(Number(item.id))
                          ) || 0
                        )}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-xl border border-border">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/40">
                <tr>
                  <th colSpan={4} className="px-3 py-2 font-semibold">
                    Tambah Bahan Baku (is_addition: true)
                  </th>
                </tr>
                <tr className="border-t border-border/60 text-muted-foreground">
                  <th className="px-2.5 py-1.5">Item</th>
                  <th className="w-20 px-2.5 py-1.5">Qty</th>
                  <th className="w-32 px-2.5 py-1.5">Harga</th>
                  <th className="px-2.5 py-1.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {additionalRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      data-testid="additional-items-empty"
                      className="px-3 py-3 text-center text-muted-foreground"
                    >
                      Belum ada bahan baku tambahan (opsional).
                    </td>
                  </tr>
                ) : (
                  additionalRows.map((row, idx) => {
                    const rowTotal =
                      (parseInt(row.quantity, 10) || 0) *
                      (parseFloat(row.price) || 0);
                    return (
                      <tr
                        key={row.rowId}
                        data-testid={`additional-item-row-${idx}`}
                      >
                        <td className="px-2.5 py-2">
                          <div className="font-medium text-foreground">
                            {row.item_name}
                          </div>
                          <button
                            type="button"
                            data-testid={`additional-item-remove-${idx}`}
                            onClick={() => handleRemoveAdditionalRow(row.rowId)}
                            className="text-[11px] text-destructive hover:underline"
                          >
                            Hapus
                          </button>
                        </td>
                        <td className="px-2.5 py-2">
                          <TextInput
                            id={`additional-item-qty-${idx}`}
                            data-testid={`additional-item-qty-${idx}`}
                            type="number"
                            min={1}
                            step={1}
                            value={row.quantity}
                            error={
                              fieldErrors[
                                `additional-${row.rowId}-quantity`
                              ]
                            }
                            onChange={(e) => {
                              clearFieldError(
                                `additional-${row.rowId}-quantity`
                              );
                              handleUpdateAdditionalRow(row.rowId, {
                                quantity: e.target.value,
                              });
                            }}
                          />
                        </td>
                        <td className="px-2.5 py-2">
                          <span
                            id={`additional-item-price-${idx}`}
                            data-testid={`additional-item-price-${idx}`}
                            className="font-medium text-foreground"
                          >
                            {formatCapitalIdr(parseFloat(row.price) || 0)}
                          </span>
                          {fieldErrors[`additional-${row.rowId}-price`] && (
                            <p role="alert" className="mt-1 text-xs text-destructive">
                              {fieldErrors[`additional-${row.rowId}-price`]}
                            </p>
                          )}
                        </td>
                        <td
                          data-testid={`additional-item-total-${idx}`}
                          className="px-2.5 py-2 text-right font-semibold"
                        >
                          {formatCapitalIdr(rowTotal)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <SummaryBanner
            label="Subtotal Bahan Baku Tambahan"
            value={formatCapitalIdr(additionalItemsSubtotal)}
            testId="additional-items-subtotal-banner"
          />

          <div className="flex items-center justify-between pt-2">
            <Button
              type="button"
              variant="secondary"
              data-testid="payment-packet-wizard-back-3"
              onClick={() => {
                setLocalError(null);
                setDropdownOpen(false);
                setStep(2);
              }}
            >
              Kembali
            </Button>
            <Button
              type="button"
              disabled={mutating}
              data-testid="payment-packet-wizard-next-3"
              onClick={handleNextFromStep3}
            >
              {mutating ? 'Memproses...' : 'Next'}
            </Button>
          </div>
        </div>
      )}

      {step === 4 && generatedInvoice && draftPacket && (() => {
        const statusBadge = getInvoiceStatusBadgeProps(
          generatedInvoice.payment_status
        );
        const { billerCode, billKey } = parseMandiriVaDisplay(
          generatedInvoice.va_number
        );
        const displayVaNumber = formatVaNumberDisplay(
          generatedInvoice.va_number
        );
        const formattedExpiry = formatInvoiceTimestamp(
          generatedInvoice.expires_at
        );
        const formattedPaidAt = formatInvoiceTimestamp(
          generatedInvoice.paid_at
        );

        return (
          <div
            data-testid="payment-packet-wizard-step-4"
            className="flex flex-col gap-3"
          >
            <div className="flex items-center justify-between rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 text-xs">
              <div>
                <span className="text-muted-foreground">Order ID:</span>{' '}
                <strong>{generatedInvoice.order_id}</strong>
              </div>
              <Badge
                variant={statusBadge.variant}
                data-testid="wizard-invoice-status-badge"
              >
                {statusBadge.label}
              </Badge>
            </div>

            {statusSyncMessage && (
              <div
                data-testid="wizard-invoice-status-sync-banner"
                className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-foreground"
              >
                {statusSyncMessage}
              </div>
            )}

            <div className="divide-y divide-border rounded-xl border border-border bg-background text-xs">
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-muted-foreground">
                  Vendor / Perusahaan
                </span>
                <strong data-testid="wizard-invoice-owner-name">
                  {resolvePackageOwnerName(draftPacket)}
                </strong>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-muted-foreground">Nama Paket</span>
                <strong data-testid="wizard-invoice-packet-name">
                  {draftPacket.default_package?.packet?.name ??
                    generatedInvoice.default_package_name}
                </strong>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-muted-foreground">Harga Paket</span>
                <span data-testid="wizard-invoice-package-price">
                  {formatCapitalIdr(
                    Number(generatedInvoice.default_package_price ?? 0)
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-muted-foreground">
                  Harga Bahan Baku Tambahan
                </span>
                <span data-testid="wizard-invoice-additional-total">
                  {formatCapitalIdr(
                    Number(generatedInvoice.additional_items_total ?? 0)
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-muted-foreground">
                  Ongkos Kirim ({selectedExpedition?.name ?? draftPacket.expedition?.name ?? '-'})
                </span>
                <span data-testid="wizard-invoice-delivery-fee">
                  {formatCapitalIdr(
                    Number(generatedInvoice.expedition_delivery_fee ?? 0)
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-muted-foreground">Metode Pembayaran</span>
                <strong data-testid="wizard-invoice-bank">
                  {generatedInvoice.bank
                    ? `${generatedInvoice.bank} Virtual Account`
                    : 'Mandiri Virtual Account'}
                </strong>
              </div>
              <div className="flex flex-col gap-1 px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">
                    Nomor VA Mandiri
                  </span>
                  <code
                    data-testid="wizard-invoice-va-number"
                    className="font-semibold text-foreground"
                  >
                    {displayVaNumber || 'Menunggu VA Midtrans'}
                  </code>
                </div>
                {billerCode && billKey && (
                  <div className="text-right text-[11px] text-muted-foreground">
                    Kode Perusahaan: <strong>{billerCode}</strong> • Kode
                    Bayar: <strong>{billKey}</strong>
                  </div>
                )}
                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-7 px-2.5 text-[11px]"
                    data-testid="wizard-invoice-bank-copy-btn"
                    onClick={() => {
                      const bank = generatedInvoice.bank || 'Mandiri';
                      void handleCopyInvoiceField('bank', bank);
                    }}
                  >
                    {copiedInvoiceField === 'bank'
                      ? 'Bank Tersalin'
                      : 'Salin Bank'}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-7 px-2.5 text-[11px]"
                    data-testid="wizard-invoice-va-copy-btn"
                    disabled={!displayVaNumber}
                    onClick={() => {
                      if (!displayVaNumber) return;
                      void handleCopyInvoiceField('va', displayVaNumber);
                    }}
                  >
                    {copiedInvoiceField === 'va' ? 'VA Tersalin' : 'Salin VA'}
                  </Button>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                <span className="text-muted-foreground">
                  Batas Waktu (10 Menit)
                </span>
                <div className="text-right">
                  <div data-testid="wizard-invoice-expires-at">
                    {formattedExpiry ?? '10 menit setelah dibuat'}
                  </div>
                  {countdownLabel && (
                    <div
                      data-testid="wizard-invoice-countdown"
                      className="text-[11px] font-medium text-amber-600"
                    >
                      Sisa waktu: {countdownLabel}
                    </div>
                  )}
                </div>
              </div>
              {formattedPaidAt && (
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="text-muted-foreground">Waktu Lunas</span>
                  <span
                    data-testid="wizard-invoice-paid-at"
                    className="font-medium text-emerald-600"
                  >
                    {formattedPaidAt}
                  </span>
                </div>
              )}
            </div>

            <SummaryBanner
              label="Total"
              value={formatCapitalIdr(Number(generatedInvoice.gross_amount ?? 0))}
              testId="wizard-invoice-gross-total"
            />

            {(generatedInvoice.contract ?? draftPacket.contract) && (
              <ContractSigningLinkCard
                contract={(generatedInvoice.contract ?? draftPacket.contract)!}
                testId="wizard-contract-link"
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                data-testid="payment-packet-wizard-back-4"
                onClick={() => {
                  setLocalError(null);
                  setStatusSyncMessage(null);
                  setStep(3);
                }}
              >
                Kembali
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={mutating}
                  data-testid="wizard-invoice-check-status-btn"
                  onClick={handleCheckPaymentStatus}
                >
                  {mutating ? 'Memeriksa...' : 'Cek Status Pembayaran'}
                </Button>
                <Button
                  type="button"
                  data-testid="payment-packet-wizard-ok-4"
                  onClick={handleCompleteWizard}
                >
                  Ok
                </Button>
              </div>
            </div>
          </div>
        );
      })()}

      <ConfirmDialog
        isOpen={confirmExpeditionOpen}
        nested
        title="Konfirmasi Simpan Ekspedisi"
        message={`Simpan ekspedisi "${selectedExpedition?.name ?? ''}" untuk pelanggan "${draftPacket?.name ?? ''}" dan lanjutkan ke rincian bahan baku?`}
        confirmLabel="Ya, Simpan"
        cancelLabel="Batal"
        loading={mutating}
        onConfirm={handleConfirmSaveExpedition}
        onCancel={() => setConfirmExpeditionOpen(false)}
      />
      <Modal
        isOpen={validationDialog !== null}
        title={`Periksa Form Langkah ${validationDialog?.step ?? step}`}
        testId="payment-packet-wizard-validation-dialog"
        onClose={() => setValidationDialog(null)}
        footer={
          <Button
            type="button"
            data-testid="payment-packet-wizard-validation-close"
            onClick={() => setValidationDialog(null)}
          >
            Tutup
          </Button>
        }
      >
        <ul className="list-disc space-y-1 pl-5 text-sm text-destructive">
          {validationDialog?.messages.map((message, index) => (
            <li key={`${index}-${message}`}>{message}</li>
          ))}
        </ul>
      </Modal>
    </div>
  );
};
