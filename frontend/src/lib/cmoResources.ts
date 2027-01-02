import { useCallback, useMemo, useState } from 'react';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  ApiRequestError,
  type Brand,
  type BrandPayload,
  type CmoEnums,
  type Competitor,
  type CompetitorPayload,
  type CompetitorPlaceRecord,
  type DefaultPackage,
  type EnumOption,
  type Expedition,
  type ExpeditionDeliveryFeePayload,
  type ExpeditionDeliveryQuote,
  type ExpeditionPayload,
  type GeneratePaymentPacketInvoicePayload,
  type Ingredient,
  type Item,
  type ItemPacket,
  type KabupatenKota,
  type Kecamatan,
  type Kelurahan,
  type MitraPayload,
  type PaymentPacket,
  type PaymentPacketInvoice,
  type PaymentPacketPayload,
  type Provinsi,
  type SyncCompetitorPlacesPayload,
  type SyncCompetitorPlacesResponse,
  type SyncPaymentPacketItemInput,
  type UpdatePaymentPacketInvoicePayload,
  type WilayahBoundaryCollectionPayload,
  type WilayahBoundaryPayload,
  type WilayahLevel,
  createBrand,
  createCompetitor,
  createExpedition,
  createExpeditionDeliveryFee,
  createMitra,
  createPaymentPacket,
  createPaymentPacketContract,
  deleteBrand,
  deleteCompetitor,
  deleteCompetitorPlace,
  deleteExpedition,
  deleteExpeditionDeliveryFee,
  deleteMitra,
  deletePaymentPacket,
  fetchBrands,
  fetchCmoEnums,
  fetchCompetitorPlaces,
  fetchCompetitors,
  fetchDefaultPackages,
  fetchExpeditionDeliveryFees,
  fetchExpeditionDeliveryQuotes,
  fetchExpeditions,
  fetchIngredients,
  fetchItemPackets,
  fetchItems,
  fetchKabupatenKotas,
  fetchKecamatans,
  fetchKelurahans,
  fetchMitra,
  fetchMitras,
  fetchPaymentPacket,
  fetchPaymentPackets,
  fetchProvinsi,
  fetchWilayahBoundaries,
  fetchWilayahBoundary,
  generatePaymentPacketInvoice,
  patchMitra,
  patchPaymentPacket,
  syncCompetitorPlaces,
  syncPaymentPacketInvoiceMidtrans,
  syncPaymentPacketItems,
  updateBrand,
  updateCompetitor,
  updateExpedition,
  updateExpeditionDeliveryFee,
  updateMitra,
  updatePaymentPacket,
  updatePaymentPacketInvoice,
} from '@/api/client';
import { getActiveCompanyId } from '@/lib/activeCompanyStorage';
import { cfoQueryKeys } from '@/lib/cfoResources';

export const DEFAULT_CMO_ENUMS: CmoEnums = {
  payment_type: [
    { value: 'DP', nama: 'DP' },
    { value: 'Pelunasan', nama: 'Pelunasan' },
    { value: 'Langsung Lunas', nama: 'Langsung Lunas' },
  ],
};

export const cmoQueryKeys = {
  enums: ['cmo', 'enums'] as const,
  brands: ['cmo', 'brands'] as const,
  competitors: ['cmo', 'competitors'] as const,
  competitorPlaces: ['cmo', 'competitor-places'] as const,
  expeditions: ['cmo', 'expeditions'] as const,
  expeditionDeliveryFees: ['cmo', 'expedition-delivery-fees'] as const,
  expeditionDeliveryQuotes: ['cmo', 'expedition-delivery-quotes'] as const,
  paketUsahaPackages: ['cmo', 'paket-usaha-packages'] as const,
  paymentPackets: ['cmo', 'payment-packets'] as const,
  paymentPacketDetail: ['cmo', 'payment-packet-detail'] as const,
  mitras: ['cmo', 'mitras'] as const,
  mitraDetail: ['cmo', 'mitra-detail'] as const,
  wilayahProvinsi: ['wilayah', 'provinsi'] as const,
  wilayahKabupaten: ['wilayah', 'kabupaten-kotas'] as const,
  wilayahKecamatan: ['wilayah', 'kecamatans'] as const,
  wilayahKelurahan: ['wilayah', 'kelurahans'] as const,
  wilayahBoundary: ['wilayah', 'boundary'] as const,
  wilayahBoundaries: ['wilayah', 'boundaries'] as const,
};

export function getPaymentTypeMenuTitle(option: EnumOption): string {
  switch (option.value) {
    case 'DP':
    case 'Pelunasan':
      return `Input ${option.nama}`;
    default:
      return option.nama;
  }
}

export function groupDefaultPackagesByBrand(
  packages: DefaultPackage[],
  companyOwnerId: number | null
): {
  brandNames: string[];
  packagesByBrand: Map<string, DefaultPackage[]>;
} {
  const packagesByBrand = new Map<string, DefaultPackage[]>();
  const seenNormalizedBrands = new Map<string, string>();

  for (const pkg of packages) {
    if (
      companyOwnerId !== null &&
      pkg.company_owner_id !== undefined &&
      pkg.company_owner_id !== null &&
      pkg.company_owner_id !== companyOwnerId
    ) {
      continue;
    }

    const brandName = pkg.brand_name?.trim();
    if (!brandName) {
      continue;
    }

    const normalizedKey = brandName.toLowerCase();
    const canonicalBrand = seenNormalizedBrands.get(normalizedKey) ?? brandName;
    if (!seenNormalizedBrands.has(normalizedKey)) {
      seenNormalizedBrands.set(normalizedKey, canonicalBrand);
      packagesByBrand.set(canonicalBrand, []);
    }

    packagesByBrand.get(canonicalBrand)!.push(pkg);
  }

  return {
    brandNames: Array.from(packagesByBrand.keys()),
    packagesByBrand,
  };
}

export const CMO_LIST_PAGE_SIZE = 10;
export const WILAYAH_LIST_PAGE_SIZE = 20;

function getNextCmoListPage<T>(
  response: { data: T[]; meta: { last_page?: number } },
  page: number,
  pageSize = CMO_LIST_PAGE_SIZE
): number | undefined {
  if (response.meta.last_page !== undefined) {
    return page < response.meta.last_page ? page + 1 : undefined;
  }
  return response.data.length === pageSize ? page + 1 : undefined;
}

function getErrorMessage(err: unknown, fallback: string): string | null {
  if (!err) {
    return null;
  }
  if (err instanceof ApiRequestError && err.errors) {
    const flat = Object.values(err.errors).flat().filter(Boolean);
    if (flat.length > 0) {
      return flat.join(' ');
    }
  }
  return err instanceof Error ? err.message : fallback;
}

export function useInfiniteProvinsiQuery(
  search = '',
  enabled = false,
  sortField: 'name' | 'shorthand' = 'name',
  fetchAll = false
) {
  const searchTerm = search.trim();
  return useInfiniteQuery({
    queryKey: [
      ...cmoQueryKeys.wilayahProvinsi,
      'infinite',
      searchTerm,
      ...(fetchAll
        ? [sortField, true]
        : sortField === 'name'
          ? []
          : [sortField]),
    ],
    queryFn: ({ pageParam }) =>
      fetchProvinsi({
        ...(fetchAll
          ? {}
          : { page: pageParam, per_page: WILAYAH_LIST_PAGE_SIZE }),
        search: searchTerm || undefined,
        sort: `${sortField},id`,
      }),
    initialPageParam: 1,
    getNextPageParam: fetchAll
      ? () => undefined
      : (lastPage, _allPages, lastPageParam) =>
          getNextCmoListPage(
            lastPage,
            lastPageParam,
            WILAYAH_LIST_PAGE_SIZE
          ),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useInfiniteKabupatenKotasQuery(
  provinsiId: number | null,
  search = '',
  enabled = false,
  sortField: 'name' | 'shorthand' = 'name',
  fetchAll = false
) {
  const searchTerm = search.trim();
  return useInfiniteQuery({
    queryKey: [
      ...cmoQueryKeys.wilayahKabupaten,
      'infinite',
      provinsiId,
      searchTerm,
      ...(fetchAll
        ? [sortField, true]
        : sortField === 'name'
          ? []
          : [sortField]),
    ],
    queryFn: ({ pageParam }) =>
      fetchKabupatenKotas({
        ...(provinsiId !== null ? { provinsi_id: provinsiId } : {}),
        ...(fetchAll
          ? {}
          : { page: pageParam, per_page: WILAYAH_LIST_PAGE_SIZE }),
        search: searchTerm || undefined,
        sort: `${sortField},id`,
      }),
    initialPageParam: 1,
    getNextPageParam: fetchAll
      ? () => undefined
      : (lastPage, _allPages, lastPageParam) =>
          getNextCmoListPage(
            lastPage,
            lastPageParam,
            WILAYAH_LIST_PAGE_SIZE
          ),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useInfiniteKecamatansQuery(
  kabupatenKotaId: number | null,
  search = '',
  enabled = false,
  sortField: 'name' | 'shorthand' = 'name',
  fetchAll = false
) {
  const searchTerm = search.trim();
  return useInfiniteQuery({
    queryKey: [
      ...cmoQueryKeys.wilayahKecamatan,
      'infinite',
      kabupatenKotaId,
      searchTerm,
      ...(fetchAll
        ? [sortField, true]
        : sortField === 'name'
          ? []
          : [sortField]),
    ],
    queryFn: ({ pageParam }) => {
      if (kabupatenKotaId === null) {
        throw new Error('Kabupaten/kota ID is required.');
      }
      return fetchKecamatans({
        kabupaten_kota_id: kabupatenKotaId,
        ...(fetchAll
          ? {}
          : { page: pageParam, per_page: WILAYAH_LIST_PAGE_SIZE }),
        search: searchTerm || undefined,
        sort: `${sortField},id`,
      });
    },
    initialPageParam: 1,
    getNextPageParam: fetchAll
      ? () => undefined
      : (lastPage, _allPages, lastPageParam) =>
          getNextCmoListPage(
            lastPage,
            lastPageParam,
            WILAYAH_LIST_PAGE_SIZE
          ),
    enabled: enabled && kabupatenKotaId !== null,
    staleTime: 5 * 60 * 1000,
  });
}

export function useInfiniteKelurahansQuery(
  kecamatanId: number | null,
  search = '',
  enabled = false,
  sortField: 'name' | 'shorthand' = 'name',
  fetchAll = false
) {
  const searchTerm = search.trim();
  return useInfiniteQuery({
    queryKey: [
      ...cmoQueryKeys.wilayahKelurahan,
      'infinite',
      kecamatanId,
      searchTerm,
      ...(fetchAll
        ? [sortField, true]
        : sortField === 'name'
          ? []
          : [sortField]),
    ],
    queryFn: ({ pageParam }) => {
      if (kecamatanId === null) {
        throw new Error('Kecamatan ID is required.');
      }
      return fetchKelurahans({
        kecamatan_id: kecamatanId,
        ...(fetchAll
          ? {}
          : { page: pageParam, per_page: WILAYAH_LIST_PAGE_SIZE }),
        search: searchTerm || undefined,
        sort: `${sortField},id`,
      });
    },
    initialPageParam: 1,
    getNextPageParam: fetchAll
      ? () => undefined
      : (lastPage, _allPages, lastPageParam) =>
          getNextCmoListPage(
            lastPage,
            lastPageParam,
            WILAYAH_LIST_PAGE_SIZE
          ),
    enabled: enabled && kecamatanId !== null,
    staleTime: 5 * 60 * 1000,
  });
}

export function useInfiniteExpeditionsQuery(
  companyOwnerId: number | null,
  search: string,
  sort: string,
  enabled = true
) {
  return useInfiniteQuery({
    queryKey: [
      ...cmoQueryKeys.expeditions,
      'infinite',
      companyOwnerId,
      search,
      sort,
    ],
    queryFn: ({ pageParam }) =>
      fetchExpeditions({
        page: pageParam,
        per_page: CMO_LIST_PAGE_SIZE,
        company_owner_id: companyOwnerId ?? undefined,
        search: search.trim() || undefined,
        sort,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextCmoListPage(lastPage, lastPageParam),
    enabled,
  });
}

export function useExpeditionCrudResource(
  enabled: boolean,
  pageMode = false,
  companyOwnerId: number | null = null,
  search = '',
  sort = 'name,id'
) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);
  const effectiveCompanyOwnerId = companyOwnerId ?? getActiveCompanyId();

  const expeditionsQueryKey = useMemo(
    () => [...cmoQueryKeys.expeditions, effectiveCompanyOwnerId] as const,
    [effectiveCompanyOwnerId]
  );

  const expeditionsQuery = useQuery<Expedition[]>({
    queryKey: expeditionsQueryKey,
    queryFn: async () => {
      const res = await fetchExpeditions({
        company_owner_id: effectiveCompanyOwnerId ?? undefined,
      });
      return res?.data ?? [];
    },
    enabled: enabled && !pageMode,
  });

  const pageQuery = useInfiniteExpeditionsQuery(
    effectiveCompanyOwnerId,
    search,
    sort,
    enabled && pageMode
  );

  const pageItems = useMemo(
    () => pageQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [pageQuery.data]
  );

  const runMutation = useCallback(
    async <T>(fn: () => Promise<T>, fallbackError: string): Promise<T | null> => {
      setMutationError(null);
      try {
        return await fn();
      } catch (err) {
        setMutationError(getErrorMessage(err, fallbackError));
        return null;
      }
    },
    []
  );

  const createMutation = useMutation({
    mutationFn: async (payload: ExpeditionPayload) => {
      const res = await createExpedition(payload);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<Expedition[]>(
        expeditionsQueryKey,
        (prev = []) => [created, ...prev]
      );
      void queryClient.invalidateQueries({
        queryKey: cmoQueryKeys.expeditions,
      });
      void queryClient.invalidateQueries({ queryKey: cfoQueryKeys.modules });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (input: { id: number; payload: ExpeditionPayload }) => {
      const res = await updateExpedition(input.id, input.payload);
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<Expedition[]>(
        expeditionsQueryKey,
        (prev = []) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
      );
      void queryClient.invalidateQueries({
        queryKey: cmoQueryKeys.expeditions,
      });
      void queryClient.invalidateQueries({ queryKey: cfoQueryKeys.modules });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteExpedition(id);
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<Expedition[]>(
        expeditionsQueryKey,
        (prev = []) => prev.filter((item) => item.id !== deletedId)
      );
      void queryClient.invalidateQueries({
        queryKey: cmoQueryKeys.expeditions,
      });
      void queryClient.invalidateQueries({
        queryKey: cmoQueryKeys.expeditionDeliveryQuotes,
      });
      void queryClient.invalidateQueries({ queryKey: cfoQueryKeys.modules });
    },
  });

  const addExpedition = useCallback(
    (payload: ExpeditionPayload) =>
      runMutation(
        () => createMutation.mutateAsync(payload),
        'Gagal menambahkan ekspedisi.'
      ),
    [createMutation, runMutation]
  );

  const editExpedition = useCallback(
    (id: number, payload: ExpeditionPayload) =>
      runMutation(
        () => updateMutation.mutateAsync({ id, payload }),
        'Gagal memperbarui ekspedisi.'
      ),
    [runMutation, updateMutation]
  );

  const removeExpedition = useCallback(
    async (id: number) =>
      (await runMutation(
        () => deleteMutation.mutateAsync(id),
        'Gagal menghapus ekspedisi.'
      )) !== null,
    [deleteMutation, runMutation]
  );

  const activeError = pageMode ? pageQuery.error : expeditionsQuery.error;

  return {
    expeditions: pageMode ? pageItems : (expeditionsQuery.data ?? []),
    pageQuery,
    loading:
      (pageMode
        ? pageQuery.isLoading && pageItems.length === 0
        : expeditionsQuery.isLoading) ||
      createMutation.isPending ||
      updateMutation.isPending ||
      deleteMutation.isPending,
    error:
      mutationError ??
      getErrorMessage(activeError, 'Gagal memuat data ekspedisi.'),
    clearError: useCallback(() => setMutationError(null), []),
    createExpedition: addExpedition,
    updateExpedition: editExpedition,
    removeExpedition,
  };
}

export function useCmoEnumsResource(enabled = true) {
  const enumsQuery = useQuery<CmoEnums>({
    queryKey: cmoQueryKeys.enums,
    queryFn: async () => {
      const res = await fetchCmoEnums();
      return res?.data ?? DEFAULT_CMO_ENUMS;
    },
    enabled,
  });

  const paymentTypes =
    enumsQuery.data?.payment_type && enumsQuery.data.payment_type.length > 0
      ? enumsQuery.data.payment_type
      : DEFAULT_CMO_ENUMS.payment_type;

  return {
    enums: { payment_type: paymentTypes },
    loading: enumsQuery.isLoading,
    error: getErrorMessage(enumsQuery.error, 'Gagal memuat enum CMO.'),
  };
}

export function usePaketUsahaPackagesResource(
  companyOwnerId: number | null = null,
  enabled = true
) {
  const effectiveCompanyOwnerId = companyOwnerId ?? getActiveCompanyId();

  const packagesQuery = useQuery<DefaultPackage[]>({
    queryKey: [...cmoQueryKeys.paketUsahaPackages, effectiveCompanyOwnerId],
    queryFn: async () => {
      if (effectiveCompanyOwnerId === null) {
        return [];
      }
      const res = await fetchDefaultPackages({
        company_owner_id: effectiveCompanyOwnerId,
      });
      return res?.data ?? [];
    },
    enabled: enabled && effectiveCompanyOwnerId !== null,
  });

  const { brandNames, packagesByBrand } = useMemo(
    () =>
      groupDefaultPackagesByBrand(
        packagesQuery.data ?? [],
        effectiveCompanyOwnerId
      ),
    [effectiveCompanyOwnerId, packagesQuery.data]
  );

  return {
    effectiveCompanyOwnerId,
    packages: packagesQuery.data ?? [],
    brandNames,
    packagesByBrand,
    loading: packagesQuery.isLoading,
    error: getErrorMessage(
      packagesQuery.error,
      'Gagal memuat daftar Paket Usaha.'
    ),
  };
}

export function useWilayahCascadingResource(
  provinsiId: number | null,
  kabupatenKotaId: number | null,
  kecamatanId: number | null,
  enabled = true
) {
  const provinsiQuery = useQuery<Provinsi[]>({
    queryKey: cmoQueryKeys.wilayahProvinsi,
    queryFn: async () => {
      const res = await fetchProvinsi();
      return res?.data ?? [];
    },
    enabled,
    staleTime: 5 * 60 * 1000,
  });

  const kabupatenQuery = useQuery<KabupatenKota[]>({
    queryKey: [...cmoQueryKeys.wilayahKabupaten, provinsiId],
    queryFn: async () => {
      if (provinsiId === null) {
        return [];
      }
      const res = await fetchKabupatenKotas({ provinsi_id: provinsiId });
      return res?.data ?? [];
    },
    enabled: enabled && provinsiId !== null,
    staleTime: 5 * 60 * 1000,
  });

  const kecamatanQuery = useQuery<Kecamatan[]>({
    queryKey: [...cmoQueryKeys.wilayahKecamatan, kabupatenKotaId],
    queryFn: async () => {
      if (kabupatenKotaId === null) {
        return [];
      }
      const res = await fetchKecamatans({ kabupaten_kota_id: kabupatenKotaId });
      return res?.data ?? [];
    },
    enabled: enabled && kabupatenKotaId !== null,
    staleTime: 5 * 60 * 1000,
  });

  const kelurahanQuery = useQuery<Kelurahan[]>({
    queryKey: [...cmoQueryKeys.wilayahKelurahan, kecamatanId],
    queryFn: async () => {
      if (kecamatanId === null) {
        return [];
      }
      const res = await fetchKelurahans({ kecamatan_id: kecamatanId });
      return res?.data ?? [];
    },
    enabled: enabled && kecamatanId !== null,
    staleTime: 5 * 60 * 1000,
  });

  return {
    provinsiList: provinsiQuery.data ?? [],
    kabupatenList: kabupatenQuery.data ?? [],
    kecamatanList: kecamatanQuery.data ?? [],
    kelurahanList: kelurahanQuery.data ?? [],
    loadingProvinsi: provinsiQuery.isLoading,
    loadingKabupaten: kabupatenQuery.isLoading,
    loadingKecamatan: kecamatanQuery.isLoading,
    loadingKelurahan: kelurahanQuery.isLoading,
    error:
      getErrorMessage(provinsiQuery.error, 'Gagal memuat provinsi.') ??
      getErrorMessage(kabupatenQuery.error, 'Gagal memuat kabupaten/kota.') ??
      getErrorMessage(kecamatanQuery.error, 'Gagal memuat kecamatan.') ??
      getErrorMessage(kelurahanQuery.error, 'Gagal memuat kelurahan.'),
  };
}

export function useWilayahBoundaryQuery(
  level: WilayahLevel | null,
  code: string | null,
  enabled = true
) {
  return useQuery<WilayahBoundaryPayload | null>({
    queryKey: [...cmoQueryKeys.wilayahBoundary, level, code],
    queryFn: async () => {
      if (!level || !code) {
        return null;
      }
      const res = await fetchWilayahBoundary({ level, code });
      return res?.data ?? null;
    },
    enabled: enabled && Boolean(level && code),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
}

export function useWilayahBoundariesQuery(
  level: WilayahLevel | null,
  parentCode: string | null,
  enabled = true
) {
  const canQuery =
    enabled &&
    level !== null &&
    (level === 'provinsi' || Boolean(parentCode));

  return useQuery<WilayahBoundaryCollectionPayload | null>({
    queryKey: [...cmoQueryKeys.wilayahBoundaries, level, parentCode ?? 'all'],
    queryFn: async () => {
      if (!level) {
        return null;
      }
      const res = await fetchWilayahBoundaries({
        level,
        ...(parentCode ? { parent_code: parentCode } : {}),
      });
      return res?.data ?? null;
    },
    enabled: canQuery,
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
}

export const PAYMENT_PACKET_INCLUDES =
  'companyOwner,defaultPackage,defaultPackage.company,defaultPackage.packetVendor,defaultPackage.packetCategory,defaultPackage.packet,defaultPackage.ingredients.item,expedition,provinsi,kabupatenKota,kecamatan,kelurahan,items.item,invoices,contract,contract.primaryDocument';

export const CMO_DISTRIBUTION_PAGE_SIZE = 100;

export function usePaymentPacketDetailQuery(paymentPacketId: number | null) {
  return useQuery({
    queryKey: [...cmoQueryKeys.paymentPacketDetail, paymentPacketId],
    queryFn: async () => {
      if (paymentPacketId === null) {
        throw new Error('Payment packet ID is required.');
      }
      const response = await fetchPaymentPacket(paymentPacketId);
      return response.data;
    },
    enabled: paymentPacketId !== null,
  });
}

export function usePaymentPacketDistributionQuery(
  companyOwnerId: number | null
) {
  return useInfiniteQuery({
    queryKey: [
      ...cmoQueryKeys.paymentPackets,
      'distribution-map',
      companyOwnerId,
    ],
    queryFn: ({ pageParam }) =>
      fetchPaymentPackets({
        page: pageParam,
        per_page: CMO_DISTRIBUTION_PAGE_SIZE,
        company_owner_id: companyOwnerId ?? undefined,
        include: 'defaultPackage',
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextCmoListPage(
        lastPage,
        lastPageParam,
        CMO_DISTRIBUTION_PAGE_SIZE
      ),
    enabled: companyOwnerId !== null,
  });
}

export function useInfinitePaymentPacketsQuery(
  companyOwnerId: number | null,
  brandName: string | null,
  paymentType: string | null,
  search: string,
  sort: string,
  enabled = true,
  isReorder: boolean | null = null
) {
  return useInfiniteQuery({
    queryKey: [
      ...cmoQueryKeys.paymentPackets,
      'infinite',
      companyOwnerId,
      brandName,
      paymentType,
      isReorder,
      search,
      sort,
    ],
    queryFn: async ({ pageParam }) => {
      const res = await fetchPaymentPackets({
        page: pageParam,
        per_page: CMO_LIST_PAGE_SIZE,
        company_owner_id: companyOwnerId ?? undefined,
        brand_name: brandName ?? undefined,
        payment_type: paymentType ?? undefined,
        is_reorder: isReorder ?? undefined,
        search: search.trim() || undefined,
        sort,
        include: PAYMENT_PACKET_INCLUDES,
      });
      return res ?? { data: [], meta: { count: 0 } };
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextCmoListPage(lastPage, lastPageParam),
    enabled: enabled && companyOwnerId !== null,
  });
}

export function usePaymentPacketWizardResource(
  enabled: boolean,
  companyOwnerId: number | null,
  filterBrandName: string | null,
  filterPaymentType: string | null,
  search: string,
  sort = '-created_at,-id',
  isReorder: boolean | null = null
) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);
  const effectiveCompanyOwnerId = companyOwnerId ?? getActiveCompanyId();

  const pageQuery = useInfinitePaymentPacketsQuery(
    effectiveCompanyOwnerId,
    filterBrandName,
    filterPaymentType,
    search,
    sort,
    enabled,
    isReorder
  );

  const paymentPackets = useMemo(
    () => pageQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [pageQuery.data]
  );

  const defaultPackagesQuery = useQuery<DefaultPackage[]>({
    queryKey: [
      ...cmoQueryKeys.paketUsahaPackages,
      'with-ingredients',
      effectiveCompanyOwnerId,
    ],
    queryFn: async () => {
      if (effectiveCompanyOwnerId === null) {
        return [];
      }
      const res = await fetchDefaultPackages({
        company_owner_id: effectiveCompanyOwnerId,
        include: 'company,packetVendor,packetCategory,packet,ingredients.item',
      });
      return res?.data ?? [];
    },
    enabled: enabled && effectiveCompanyOwnerId !== null,
  });

  const expeditionsQuery = useQuery<Expedition[]>({
    queryKey: [...cmoQueryKeys.expeditions, effectiveCompanyOwnerId],
    queryFn: async () => {
      const res = await fetchExpeditions({
        company_owner_id: effectiveCompanyOwnerId ?? undefined,
      });
      return res?.data ?? [];
    },
    enabled: enabled && effectiveCompanyOwnerId !== null,
  });

  const itemsQuery = useQuery<Item[]>({
    queryKey: ['cpo', 'items', 'owner', effectiveCompanyOwnerId],
    queryFn: async () => {
      if (effectiveCompanyOwnerId === null) {
        return [];
      }
      const res = await fetchItems({
        company_owner_id: effectiveCompanyOwnerId,
      });
      return res?.data ?? [];
    },
    enabled: enabled && effectiveCompanyOwnerId !== null,
  });

  const itemPacketsQuery = useQuery<ItemPacket[]>({
    queryKey: ['cpo', 'item-packets', 'owner', effectiveCompanyOwnerId],
    queryFn: async () => {
      if (effectiveCompanyOwnerId === null) {
        return [];
      }
      const res = await fetchItemPackets({
        company_owner_id: effectiveCompanyOwnerId,
      });
      return res?.data ?? [];
    },
    enabled: enabled && effectiveCompanyOwnerId !== null,
  });

  const ingredientsQuery = useQuery<Ingredient[]>({
    queryKey: ['cpo', 'ingredients', 'owner', effectiveCompanyOwnerId],
    queryFn: async () => {
      const res = await fetchIngredients();
      return res?.data ?? [];
    },
    enabled: enabled && effectiveCompanyOwnerId !== null,
  });

  const runMutation = useCallback(
    async <T>(fn: () => Promise<T>, fallbackError: string): Promise<T | null> => {
      setMutationError(null);
      try {
        return await fn();
      } catch (err) {
        setMutationError(getErrorMessage(err, fallbackError));
        return null;
      }
    },
    []
  );

  const invalidatePaymentPackets = useCallback(() => {
    return Promise.all([
      queryClient.invalidateQueries({
        queryKey: cmoQueryKeys.paymentPackets,
      }),
      queryClient.invalidateQueries({
        queryKey: cmoQueryKeys.paymentPacketDetail,
      }),
      queryClient.invalidateQueries({
        queryKey: cmoQueryKeys.mitras,
      }),
      queryClient.invalidateQueries({
        queryKey: cmoQueryKeys.mitraDetail,
      }),
      queryClient.invalidateQueries({ queryKey: cfoQueryKeys.modules }),
    ]);
  }, [queryClient]);

  const upsertInvoiceInPacketCache = useCallback(
    (invoice: PaymentPacketInvoice) => {
      const mergePacket = (packet: PaymentPacket): PaymentPacket => {
        if (packet.id !== invoice.payment_packet_id) {
          return packet;
        }
        const existing = packet.invoices ?? [];
        const hasMatch = existing.some((item) => item.id === invoice.id);
        const nextInvoices = hasMatch
          ? existing.map((item) => (item.id === invoice.id ? invoice : item))
          : [invoice, ...existing];
        return {
          ...packet,
          invoices: nextInvoices,
          contract: invoice.contract ?? packet.contract,
        };
      };

      queryClient.setQueriesData<{
        pages?: Array<{ data: PaymentPacket[] }>;
        pageParams?: unknown[];
      }>(
        { queryKey: [...cmoQueryKeys.paymentPackets, 'infinite'] },
        (oldData) => {
          if (!oldData?.pages) {
            return oldData;
          }
          return {
            ...oldData,
            pages: oldData.pages.map((page) => ({
              ...page,
              data: page.data.map(mergePacket),
            })),
          };
        }
      );

      queryClient.setQueryData<PaymentPacket | undefined>(
        [...cmoQueryKeys.paymentPacketDetail, invoice.payment_packet_id],
        (oldPacket) => (oldPacket ? mergePacket(oldPacket) : oldPacket)
      );
    },
    [queryClient]
  );

  const createMutation = useMutation({
    mutationFn: async (payload: PaymentPacketPayload) => {
      const res = await createPaymentPacket(payload);
      return res.data;
    },
    onSuccess: invalidatePaymentPackets,
  });

  const updateMutation = useMutation({
    mutationFn: async (input: { id: number; payload: PaymentPacketPayload }) => {
      const res = await updatePaymentPacket(input.id, input.payload);
      return res.data;
    },
    onSuccess: invalidatePaymentPackets,
  });

  const patchMutation = useMutation({
    mutationFn: async (input: {
      id: number;
      payload: Partial<PaymentPacketPayload>;
    }) => {
      const res = await patchPaymentPacket(input.id, input.payload);
      return res.data;
    },
    onSuccess: invalidatePaymentPackets,
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await deletePaymentPacket(id);
      return id;
    },
    onSuccess: invalidatePaymentPackets,
  });

  const syncItemsMutation = useMutation({
    mutationFn: async (input: {
      paymentPacketId: number;
      items: SyncPaymentPacketItemInput[];
    }) => {
      const res = await syncPaymentPacketItems(
        input.paymentPacketId,
        input.items
      );
      return res.data;
    },
    onSuccess: invalidatePaymentPackets,
  });

  const generateInvoiceMutation = useMutation({
    mutationFn: async (input: {
      paymentPacketId: number;
      payload?: GeneratePaymentPacketInvoicePayload;
    }) => {
      const res = await generatePaymentPacketInvoice(
        input.paymentPacketId,
        input.payload
      );
      return res.data;
    },
    onSuccess: (invoice) => {
      upsertInvoiceInPacketCache(invoice);
      return invalidatePaymentPackets();
    },
  });

  const updateInvoiceMutation = useMutation({
    mutationFn: async (input: {
      invoiceId: number;
      payload: UpdatePaymentPacketInvoicePayload;
    }) => {
      const res = await updatePaymentPacketInvoice(
        input.invoiceId,
        input.payload
      );
      return res.data;
    },
    onSuccess: (invoice) => {
      upsertInvoiceInPacketCache(invoice);
      return invalidatePaymentPackets();
    },
  });

  const syncInvoiceMutation = useMutation({
    mutationFn: async (invoiceId: number) => {
      const res = await syncPaymentPacketInvoiceMidtrans(invoiceId);
      return res.data;
    },
    onSuccess: (invoice) => {
      upsertInvoiceInPacketCache(invoice);
      return invalidatePaymentPackets();
    },
  });

  const createContractMutation = useMutation({
    mutationFn: async (paymentPacketId: number) => {
      const res = await createPaymentPacketContract(paymentPacketId);
      return res.data;
    },
    onSuccess: invalidatePaymentPackets,
  });

  const createPacket = useCallback(
    (payload: PaymentPacketPayload) =>
      runMutation(
        () => createMutation.mutateAsync(payload),
        'Gagal menyimpan paket pembayaran.'
      ),
    [createMutation, runMutation]
  );

  const editPacket = useCallback(
    (id: number, payload: PaymentPacketPayload) =>
      runMutation(
        () => updateMutation.mutateAsync({ id, payload }),
        'Gagal memperbarui paket pembayaran.'
      ),
    [runMutation, updateMutation]
  );

  const patchPacket = useCallback(
    (id: number, payload: Partial<PaymentPacketPayload>) =>
      runMutation(
        () => patchMutation.mutateAsync({ id, payload }),
        'Gagal memperbarui ekspedisi paket pembayaran.'
      ),
    [patchMutation, runMutation]
  );

  const removePacket = useCallback(
    async (id: number) =>
      (await runMutation(
        () => deleteMutation.mutateAsync(id),
        'Gagal menghapus paket pembayaran.'
      )) !== null,
    [deleteMutation, runMutation]
  );

  const syncItems = useCallback(
    (paymentPacketId: number, items: SyncPaymentPacketItemInput[]) =>
      runMutation(
        () => syncItemsMutation.mutateAsync({ paymentPacketId, items }),
        'Gagal menyimpan bahan baku paket pembayaran.'
      ),
    [runMutation, syncItemsMutation]
  );

  const generateInvoice = useCallback(
    (
      paymentPacketId: number,
      payload: GeneratePaymentPacketInvoicePayload = {}
    ) =>
      runMutation(
        () => generateInvoiceMutation.mutateAsync({ paymentPacketId, payload }),
        'Gagal membuat invoice paket pembayaran.'
      ),
    [generateInvoiceMutation, runMutation]
  );

  const updateInvoice = useCallback(
    (invoiceId: number, payload: UpdatePaymentPacketInvoicePayload) =>
      runMutation(
        () => updateInvoiceMutation.mutateAsync({ invoiceId, payload }),
        'Gagal memperbarui invoice.'
      ),
    [runMutation, updateInvoiceMutation]
  );

  const syncInvoice = useCallback(
    (invoiceId: number) =>
      runMutation(
        () => syncInvoiceMutation.mutateAsync(invoiceId),
        'Gagal memeriksa status pembayaran Midtrans.'
      ),
    [runMutation, syncInvoiceMutation]
  );

  const createContract = useCallback(
    (paymentPacketId: number) =>
      runMutation(
        () => createContractMutation.mutateAsync(paymentPacketId),
        'Gagal membuat Surat Kontrak.'
      ),
    [createContractMutation, runMutation]
  );

  const loadPacketDetail = useCallback(
    async (id: number): Promise<PaymentPacket | null> =>
      runMutation(async () => {
        const res = await fetchPaymentPacket(id);
        return res.data;
      }, 'Gagal memuat detail paket pembayaran.'),
    [runMutation]
  );

  const isMutating =
    createMutation.isPending ||
    updateMutation.isPending ||
    patchMutation.isPending ||
    deleteMutation.isPending ||
    syncItemsMutation.isPending ||
    generateInvoiceMutation.isPending ||
    updateInvoiceMutation.isPending ||
    syncInvoiceMutation.isPending ||
    createContractMutation.isPending;

  return {
    effectiveCompanyOwnerId,
    paymentPackets,
    pageQuery,
    defaultPackages: defaultPackagesQuery.data ?? [],
    expeditions: expeditionsQuery.data ?? [],
    items: itemsQuery.data ?? [],
    itemPackets: itemPacketsQuery.data ?? [],
    ingredients: ingredientsQuery.data ?? [],
    loading:
      (pageQuery.isLoading && paymentPackets.length === 0) ||
      defaultPackagesQuery.isLoading ||
      isMutating,
    mutating: isMutating,
    error:
      mutationError ??
      getErrorMessage(pageQuery.error, 'Gagal memuat data paket pembayaran.') ??
      getErrorMessage(
        defaultPackagesQuery.error,
        'Gagal memuat data paket default.'
      ),
    clearError: useCallback(() => setMutationError(null), []),
    createPaymentPacket: createPacket,
    updatePaymentPacket: editPacket,
    patchPaymentPacket: patchPacket,
    removePaymentPacket: removePacket,
    syncPaymentPacketItems: syncItems,
    generatePaymentPacketInvoice: generateInvoice,
    updatePaymentPacketInvoice: updateInvoice,
    syncPaymentPacketInvoice: syncInvoice,
    createPaymentPacketContract: createContract,
    loadPaymentPacketDetail: loadPacketDetail,
  };
}

export function useExpeditionDeliveryFeeCrudResource(
  expeditionId: number | null,
  enabled: boolean,
  provinsiId: number | null = null,
  search = '',
  kabupatenKotaId: number | null = null,
  sort = 'provinsi_id,kabupaten_kota_id,min_weight,id'
) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);

  const pageQuery = useInfiniteQuery({
    queryKey: [
      ...cmoQueryKeys.expeditionDeliveryFees,
      'infinite',
      expeditionId,
      provinsiId,
      kabupatenKotaId,
      search,
      sort,
    ],
    queryFn: ({ pageParam }) =>
      fetchExpeditionDeliveryFees({
        page: pageParam,
        per_page: CMO_LIST_PAGE_SIZE,
        expedition_id: expeditionId ?? undefined,
        provinsi_id: provinsiId ?? undefined,
        kabupaten_kota_id: kabupatenKotaId ?? undefined,
        search: search.trim() || undefined,
        sort,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextCmoListPage(lastPage, lastPageParam),
    enabled: enabled && expeditionId !== null,
  });

  const fees = useMemo(
    () => pageQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [pageQuery.data]
  );

  const runMutation = useCallback(
    async <T>(fn: () => Promise<T>, fallbackError: string): Promise<T | null> => {
      setMutationError(null);
      try {
        return await fn();
      } catch (err) {
        setMutationError(getErrorMessage(err, fallbackError));
        return null;
      }
    },
    []
  );

  const invalidateFees = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: cmoQueryKeys.expeditionDeliveryFees,
    });
    void queryClient.invalidateQueries({
      queryKey: cmoQueryKeys.expeditionDeliveryQuotes,
    });
    void queryClient.invalidateQueries({
      queryKey: cmoQueryKeys.paymentPackets,
    });
  }, [queryClient]);

  const createMutation = useMutation({
    mutationFn: async (payload: ExpeditionDeliveryFeePayload) => {
      const res = await createExpeditionDeliveryFee(payload);
      return res.data;
    },
    onSuccess: invalidateFees,
  });

  const updateMutation = useMutation({
    mutationFn: async (input: {
      id: number;
      payload: Partial<ExpeditionDeliveryFeePayload>;
    }) => {
      const res = await updateExpeditionDeliveryFee(input.id, input.payload);
      return res.data;
    },
    onSuccess: invalidateFees,
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteExpeditionDeliveryFee(id);
      return id;
    },
    onSuccess: invalidateFees,
  });

  return {
    fees,
    pageQuery,
    loading:
      (pageQuery.isLoading && fees.length === 0) ||
      createMutation.isPending ||
      updateMutation.isPending ||
      deleteMutation.isPending,
    error:
      mutationError ??
      getErrorMessage(pageQuery.error, 'Gagal memuat tarif ongkir ekspedisi.'),
    clearError: useCallback(() => setMutationError(null), []),
    createDeliveryFee: useCallback(
      (payload: ExpeditionDeliveryFeePayload) =>
        runMutation(
          () => createMutation.mutateAsync(payload),
          'Gagal menambahkan tarif ongkir.'
        ),
      [createMutation, runMutation]
    ),
    updateDeliveryFee: useCallback(
      (id: number, payload: Partial<ExpeditionDeliveryFeePayload>) =>
        runMutation(
          () => updateMutation.mutateAsync({ id, payload }),
          'Gagal memperbarui tarif ongkir.'
        ),
      [runMutation, updateMutation]
    ),
    removeDeliveryFee: useCallback(
      async (id: number) =>
        (await runMutation(
          () => deleteMutation.mutateAsync(id),
          'Gagal menghapus tarif ongkir.'
        )) !== null,
      [deleteMutation, runMutation]
    ),
  };
}

export function useExpeditionDeliveryQuotesQuery(
  provinsiId: number | null,
  kabupatenKotaId: number | null,
  weight: number | null,
  companyOwnerId: number | null,
  enabled = true,
  defaultPackageId: number | null = null
) {
  return useQuery<ExpeditionDeliveryQuote[]>({
    queryKey: [
      ...cmoQueryKeys.expeditionDeliveryQuotes,
      provinsiId,
      kabupatenKotaId,
      weight,
      companyOwnerId,
      defaultPackageId,
    ],
    queryFn: async () => {
      if (provinsiId === null) {
        return [];
      }
      const res = await fetchExpeditionDeliveryQuotes({
        provinsi_id: provinsiId,
        kabupaten_kota_id: kabupatenKotaId,
        weight: weight ?? 0,
        company_owner_id: companyOwnerId,
        default_package_id: defaultPackageId,
      });
      return res?.data ?? [];
    },
    enabled: enabled && provinsiId !== null,
  });
}

export function useBrandsQuery(enabled = true) {
  return useQuery<Brand[]>({
    queryKey: cmoQueryKeys.brands,
    queryFn: async () => {
      const res = await fetchBrands({ sort: 'name,id' });
      return res?.data ?? [];
    },
    enabled,
  });
}

export function useInfiniteBrandsQuery(
  search = '',
  sort = 'name,id',
  enabled = true
) {
  const searchTerm = search.trim();
  return useInfiniteQuery({
    queryKey: [...cmoQueryKeys.brands, 'infinite', searchTerm, sort],
    queryFn: async ({ pageParam }) => {
      const res = await fetchBrands({
        page: pageParam,
        per_page: CMO_LIST_PAGE_SIZE,
        search: searchTerm || undefined,
        sort,
      });
      return res ?? { data: [], meta: { count: 0 } };
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextCmoListPage(lastPage, lastPageParam),
    enabled,
  });
}

export function useBrandCrudResource(
  enabled: boolean,
  pageMode = true,
  search = '',
  sort = 'name,id'
) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);

  const listQuery = useQuery<Brand[]>({
    queryKey: cmoQueryKeys.brands,
    queryFn: async () => {
      const res = await fetchBrands({ sort: 'name,id' });
      return res?.data ?? [];
    },
    enabled: enabled && !pageMode,
  });

  const pageQuery = useInfiniteBrandsQuery(
    search,
    sort,
    enabled && pageMode
  );

  const pageItems = useMemo(
    () => pageQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [pageQuery.data]
  );

  const runMutation = useCallback(
    async <T>(fn: () => Promise<T>, fallbackError: string): Promise<T | null> => {
      setMutationError(null);
      try {
        return await fn();
      } catch (err) {
        setMutationError(getErrorMessage(err, fallbackError));
        return null;
      }
    },
    []
  );

  const createMutation = useMutation({
    mutationFn: async (payload: BrandPayload) => {
      const res = await createBrand(payload);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: cmoQueryKeys.brands,
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (input: { id: number; payload: BrandPayload }) => {
      const res = await updateBrand(input.id, input.payload);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: cmoQueryKeys.brands,
      });
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.outlets,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteBrand(id);
      return id;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: cmoQueryKeys.brands,
      });
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.outlets,
      });
    },
  });

  const activeError = pageMode ? pageQuery.error : listQuery.error;

  return {
    brands: pageMode ? pageItems : (listQuery.data ?? []),
    pageQuery,
    loading:
      (pageMode
        ? pageQuery.isLoading && pageItems.length === 0
        : listQuery.isLoading) ||
      createMutation.isPending ||
      updateMutation.isPending ||
      deleteMutation.isPending,
    error:
      mutationError ??
      getErrorMessage(activeError, 'Gagal memuat data brand.'),
    clearError: useCallback(() => setMutationError(null), []),
    createBrand: useCallback(
      (payload: BrandPayload) =>
        runMutation(
          () => createMutation.mutateAsync(payload),
          'Gagal menambahkan brand.'
        ),
      [createMutation, runMutation]
    ),
    updateBrand: useCallback(
      (id: number, payload: BrandPayload) =>
        runMutation(
          () => updateMutation.mutateAsync({ id, payload }),
          'Gagal memperbarui brand.'
        ),
      [runMutation, updateMutation]
    ),
    removeBrand: useCallback(
      async (id: number) =>
        (await runMutation(
          () => deleteMutation.mutateAsync(id),
          'Gagal menghapus brand.'
        )) !== null,
      [deleteMutation, runMutation]
    ),
  };
}

export function useCompetitorsQuery(enabled = true) {
  return useQuery<Competitor[]>({
    queryKey: cmoQueryKeys.competitors,
    queryFn: async () => {
      const res = await fetchCompetitors();
      return res?.data ?? [];
    },
    enabled,
  });
}

export function useInfiniteCompetitorsQuery(
  search = '',
  sort = 'name,id',
  enabled = true
) {
  const searchTerm = search.trim();
  return useInfiniteQuery({
    queryKey: [
      ...cmoQueryKeys.competitors,
      'infinite',
      searchTerm,
      sort,
    ],
    queryFn: async ({ pageParam }) => {
      const res = await fetchCompetitors({
        page: pageParam,
        per_page: CMO_LIST_PAGE_SIZE,
        search: searchTerm || undefined,
        sort,
      });
      return res ?? { data: [], meta: { count: 0 } };
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextCmoListPage(lastPage, lastPageParam),
    enabled,
  });
}

export function useCompetitorCrudResource(
  enabled: boolean,
  pageMode = true,
  search = '',
  sort = 'name,id'
) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);

  const listQuery = useQuery<Competitor[]>({
    queryKey: cmoQueryKeys.competitors,
    queryFn: async () => {
      const res = await fetchCompetitors();
      return res?.data ?? [];
    },
    enabled: enabled && !pageMode,
  });

  const pageQuery = useInfiniteCompetitorsQuery(
    search,
    sort,
    enabled && pageMode
  );

  const pageItems = useMemo(
    () => pageQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [pageQuery.data]
  );

  const runMutation = useCallback(
    async <T>(fn: () => Promise<T>, fallbackError: string): Promise<T | null> => {
      setMutationError(null);
      try {
        return await fn();
      } catch (err) {
        setMutationError(getErrorMessage(err, fallbackError));
        return null;
      }
    },
    []
  );

  const createMutation = useMutation({
    mutationFn: async (payload: CompetitorPayload) => {
      const res = await createCompetitor(payload);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: cmoQueryKeys.competitors,
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (input: { id: number; payload: CompetitorPayload }) => {
      const res = await updateCompetitor(input.id, input.payload);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: cmoQueryKeys.competitors,
      });
      void queryClient.invalidateQueries({
        queryKey: cmoQueryKeys.competitorPlaces,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteCompetitor(id);
      return id;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: cmoQueryKeys.competitors,
      });
      void queryClient.invalidateQueries({
        queryKey: cmoQueryKeys.competitorPlaces,
      });
    },
  });

  const activeError = pageMode ? pageQuery.error : listQuery.error;

  return {
    competitors: pageMode ? pageItems : (listQuery.data ?? []),
    pageQuery,
    loading:
      (pageMode
        ? pageQuery.isLoading && pageItems.length === 0
        : listQuery.isLoading) ||
      createMutation.isPending ||
      updateMutation.isPending ||
      deleteMutation.isPending,
    error:
      mutationError ??
      getErrorMessage(activeError, 'Gagal memuat data kompetitor.'),
    clearError: useCallback(() => setMutationError(null), []),
    createCompetitor: useCallback(
      (payload: CompetitorPayload) =>
        runMutation(
          () => createMutation.mutateAsync(payload),
          'Gagal menambahkan kompetitor.'
        ),
      [createMutation, runMutation]
    ),
    updateCompetitor: useCallback(
      (id: number, payload: CompetitorPayload) =>
        runMutation(
          () => updateMutation.mutateAsync({ id, payload }),
          'Gagal memperbarui kompetitor.'
        ),
      [runMutation, updateMutation]
    ),
    removeCompetitor: useCallback(
      async (id: number) =>
        (await runMutation(
          () => deleteMutation.mutateAsync(id),
          'Gagal menghapus kompetitor.'
        )) !== null,
      [deleteMutation, runMutation]
    ),
  };
}

export function useCompetitorPlacesFetcher() {
  const queryClient = useQueryClient();

  const loadPlacesForCompetitor = useCallback(
    async (competitorId: number): Promise<CompetitorPlaceRecord[]> => {
      const data = await queryClient.fetchQuery({
        queryKey: [...cmoQueryKeys.competitorPlaces, competitorId],
        queryFn: async () => {
          const res = await fetchCompetitorPlaces({
            competitor_id: competitorId,
          });
          return res?.data ?? [];
        },
        staleTime: 0,
      });
      return data;
    },
    [queryClient]
  );

  const syncMutation = useMutation({
    mutationFn: async (
      payload: SyncCompetitorPlacesPayload
    ): Promise<SyncCompetitorPlacesResponse> => {
      return syncCompetitorPlaces(payload);
    },
    onSuccess: (response) => {
      if (response.competitor?.id) {
        queryClient.setQueryData<CompetitorPlaceRecord[]>(
          [...cmoQueryKeys.competitorPlaces, response.competitor.id],
          response.data
        );
      }
      void queryClient.invalidateQueries({
        queryKey: cmoQueryKeys.competitors,
      });
      void queryClient.invalidateQueries({
        queryKey: cmoQueryKeys.competitorPlaces,
      });
    },
  });

  const deletePlaceMutation = useMutation({
    mutationFn: deleteCompetitorPlace,
    onSuccess: (_response, deletedId) => {
      queryClient.setQueriesData<CompetitorPlaceRecord[]>(
        { queryKey: cmoQueryKeys.competitorPlaces },
        (records) => records?.filter((record) => record.id !== deletedId)
      );
      void queryClient.invalidateQueries({
        queryKey: cmoQueryKeys.competitorPlaces,
      });
      void queryClient.invalidateQueries({
        queryKey: cmoQueryKeys.competitors,
      });
    },
  });

  return {
    loadPlacesForCompetitor,
    syncPlaces: syncMutation.mutateAsync,
    isSyncing: syncMutation.isPending,
    removePlace: deletePlaceMutation.mutateAsync,
    isDeletingPlace: deletePlaceMutation.isPending,
  };
}

export function useMitraDetailQuery(mitraId: number | null) {
  return useQuery({
    queryKey: [...cmoQueryKeys.mitraDetail, mitraId],
    queryFn: async () => {
      if (mitraId === null) {
        throw new Error('Mitra ID is required');
      }
      const res = await fetchMitra(mitraId);
      return res.data;
    },
    enabled: mitraId !== null,
  });
}

export function useInfiniteMitraOptionsQuery(
  companyOwnerId: number | null,
  search: string,
  enabled = true
) {
  const effectiveCompanyOwnerId = companyOwnerId ?? getActiveCompanyId();

  return useInfiniteQuery({
    queryKey: [
      ...cmoQueryKeys.mitras,
      'options',
      effectiveCompanyOwnerId,
      search,
    ],
    queryFn: ({ pageParam }) =>
      fetchMitras({
        page: pageParam,
        per_page: CMO_LIST_PAGE_SIZE,
        company_owner_id: effectiveCompanyOwnerId ?? undefined,
        search: search.trim() || undefined,
        sort: 'name,id',
        include:
          'defaultPackage.packet,defaultPackage.ingredients.item,provinsi,kabupatenKota,kecamatan,kelurahan',
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextCmoListPage(lastPage, lastPageParam),
    enabled: enabled && effectiveCompanyOwnerId !== null,
  });
}

export function useMitraCrudResource(
  enabled: boolean,
  companyOwnerId: number | null = null,
  paymentType: string | null = null,
  search = '',
  sort = '-created_at,-id'
) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);
  const effectiveCompanyOwnerId = companyOwnerId ?? getActiveCompanyId();

  const pageQuery = useInfiniteQuery({
    queryKey: [
      ...cmoQueryKeys.mitras,
      'infinite',
      effectiveCompanyOwnerId,
      paymentType,
      search,
      sort,
    ],
    queryFn: ({ pageParam }) =>
      fetchMitras({
        page: pageParam,
        per_page: CMO_LIST_PAGE_SIZE,
        company_owner_id: effectiveCompanyOwnerId ?? undefined,
        payment_type: paymentType || undefined,
        search: search.trim() || undefined,
        sort,
        include:
          'companyOwner,paymentPacket,defaultPackage.packet,paymentPacketInvoice,paymentPacketContract.primaryDocument,provinsi,kabupatenKota,kecamatan,kelurahan',
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) => {
      const currentPage = lastPage.meta.page ?? lastPageParam;
      const last = lastPage.meta.last_page;
      if (last !== undefined) {
        return currentPage < last ? currentPage + 1 : undefined;
      }
      return lastPage.data.length >= CMO_LIST_PAGE_SIZE
        ? currentPage + 1
        : undefined;
    },
    enabled,
  });

  const mitras = useMemo(
    () => pageQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [pageQuery.data]
  );

  const runMutation = useCallback(
    async <T>(operation: () => Promise<T>, fallback: string): Promise<T | null> => {
      setMutationError(null);
      try {
        return await operation();
      } catch (error) {
        setMutationError(getErrorMessage(error, fallback));
        return null;
      }
    },
    []
  );

  const invalidateMitras = useCallback(() => {
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: cmoQueryKeys.mitras }),
      queryClient.invalidateQueries({ queryKey: cmoQueryKeys.mitraDetail }),
      queryClient.invalidateQueries({ queryKey: cmoQueryKeys.paymentPackets }),
      queryClient.invalidateQueries({ queryKey: cfoQueryKeys.modules }),
    ]);
  }, [queryClient]);

  const createMutation = useMutation({
    mutationFn: async (payload: MitraPayload) => {
      const res = await createMitra(payload);
      return res.data;
    },
    onSuccess: invalidateMitras,
  });

  const updateMutation = useMutation({
    mutationFn: async (input: { id: number; payload: MitraPayload }) => {
      const res = await updateMitra(input.id, input.payload);
      return res.data;
    },
    onSuccess: invalidateMitras,
  });

  const patchMutation = useMutation({
    mutationFn: async (input: { id: number; payload: Partial<MitraPayload> }) => {
      const res = await patchMitra(input.id, input.payload);
      return res.data;
    },
    onSuccess: invalidateMitras,
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteMitra(id);
      return id;
    },
    onSuccess: invalidateMitras,
  });

  const isMutating =
    createMutation.isPending ||
    updateMutation.isPending ||
    patchMutation.isPending ||
    deleteMutation.isPending;

  return {
    effectiveCompanyOwnerId,
    mitras,
    pageQuery,
    loading: (pageQuery.isLoading && mitras.length === 0) || isMutating,
    mutating: isMutating,
    error:
      mutationError ??
      getErrorMessage(pageQuery.error, 'Gagal memuat data mitra.'),
    clearError: useCallback(() => setMutationError(null), []),
    createMitra: useCallback(
      (payload: MitraPayload) =>
        runMutation(() => createMutation.mutateAsync(payload), 'Gagal menambahkan mitra.'),
      [createMutation, runMutation]
    ),
    updateMitra: useCallback(
      (id: number, payload: MitraPayload) =>
        runMutation(
          () => updateMutation.mutateAsync({ id, payload }),
          'Gagal memperbarui data mitra.'
        ),
      [runMutation, updateMutation]
    ),
    patchMitra: useCallback(
      (id: number, payload: Partial<MitraPayload>) =>
        runMutation(
          () => patchMutation.mutateAsync({ id, payload }),
          'Gagal memperbarui data mitra.'
        ),
      [patchMutation, runMutation]
    ),
    removeMitra: useCallback(
      async (id: number) =>
        (await runMutation(
          () => deleteMutation.mutateAsync(id),
          'Gagal menghapus mitra.'
        )) !== null,
      [deleteMutation, runMutation]
    ),
  };
}
