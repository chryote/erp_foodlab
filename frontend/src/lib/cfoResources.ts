import { useCallback, useMemo, useState } from 'react';
import { getApiErrorMessage } from '@/lib/apiErrors';
import {
  QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  type CapitalCompany,
  type CapitalCompanyTransfer,
  type CapitalCompanyTransferPayload,
  type CapitalTransferMethod,
  type CfoEnums,
  type Company,
  type CompanyAsset,
  type CompanyAssetPayload,
  type CompanyBankAccount,
  type CompanyBankAccountPayload,
  type CompanyType,
  type ErpModuleCode,
  type ErpModuleOverview,
  type ExpenseCategory,
  type ExpenseItem,
  type ExpenseType,
  type Outlet,
  type OutletPayload,
  createCapitalCompany,
  createCapitalCompanyTransfer,
  createCompany,
  createCompanyAsset,
  createCompanyBankAccount,
  createExpenseCategory,
  createExpenseItem,
  createExpenseType,
  createOutlet,
  deleteCapitalCompany,
  deleteCapitalCompanyTransfer,
  deleteCompany,
  deleteCompanyAsset,
  deleteCompanyBankAccount,
  deleteExpenseCategory,
  deleteExpenseItem,
  deleteExpenseType,
  deleteOutlet,
  fetchCapitalCompanies,
  fetchCapitalCompanyTransfers,
  fetchCfoEnums,
  fetchCompanies,
  fetchCompanyAssets,
  fetchCompanyBankAccounts,
  fetchErpModules,
  fetchExpenseCategories,
  fetchExpenseItems,
  fetchExpenseTypes,
  fetchOutlets,
  updateCapitalCompany,
  updateCapitalCompanyTransfer,
  updateCompany,
  updateCompanyAsset,
  updateCompanyBankAccount,
  updateExpenseCategory,
  updateExpenseItem,
  updateExpenseType,
  updateOutlet,
} from '@/api/client';

export const DEFAULT_CFO_ENUMS: CfoEnums = {
  company_type: [
    { value: 'Utama', nama: 'Utama' },
    { value: 'Packing', nama: 'Packing' },
    { value: 'Kelengkapan', nama: 'Kelengkapan' },
    { value: 'Sarpras', nama: 'Sarpras' },
    { value: 'Bahan', nama: 'Bahan' },
  ],
  bank_provider: [
    { value: 'BCA', nama: 'BCA' },
    { value: 'Mandiri', nama: 'Mandiri' },
    { value: 'BNI', nama: 'BNI' },
    { value: 'BRI', nama: 'BRI' },
    { value: 'BSI', nama: 'BSI' },
    { value: 'CIMB Niaga', nama: 'CIMB Niaga' },
    { value: 'Permata', nama: 'Permata' },
    { value: 'Danamon', nama: 'Danamon' },
    { value: 'BTN', nama: 'BTN' },
    { value: 'OCBC NISP', nama: 'OCBC NISP' },
    { value: 'Bank Jago', nama: 'Bank Jago' },
    { value: 'SeaBank', nama: 'SeaBank' },
    { value: 'BJB', nama: 'BJB' },
    { value: 'Bank Mega', nama: 'Bank Mega' },
    { value: 'Panin', nama: 'Panin' },
    { value: 'Lainnya', nama: 'Lainnya' },
  ],
  capital_transfer_method: [
    { value: 'Transfer', nama: 'Transfer Bank' },
    { value: 'Tunai', nama: 'Tunai' },
  ],
};

export const cfoQueryKeys = {
  modules: ['erp', 'modules'] as const,
  enums: ['cfo', 'enums'] as const,
  companies: ['cfo', 'companies'] as const,
  outlets: ['cfo', 'outlets'] as const,
  capitalCompanies: ['cfo', 'capital-companies'] as const,
  companyBankAccounts: ['cfo', 'company-bank-accounts'] as const,
  capitalCompanyTransfers: ['cfo', 'capital-company-transfers'] as const,
  expenseCategories: ['cfo', 'expense-categories'] as const,
  expenseTypes: ['cfo', 'expense-types'] as const,
  expenseItems: ['cfo', 'expense-items'] as const,
  companyAssets: ['cfo', 'company-assets'] as const,
};

export const CFO_LIST_PAGE_SIZE = 10;

function getNextListPage<T>(
  response: { data: T[]; meta: { last_page?: number } },
  page: number
): number | undefined {
  if (response.meta.last_page !== undefined) {
    return page < response.meta.last_page ? page + 1 : undefined;
  }

  return response.data.length === CFO_LIST_PAGE_SIZE ? page + 1 : undefined;
}

export function useInfiniteCompaniesQuery(
  search: string,
  sort: string
) {
  const searchTerm = search.trim();
  const seriesFilter = /^\d+$/.test(searchTerm) ? Number(searchTerm) : undefined;
  const canSearchSeries =
    seriesFilter !== undefined && Number.isSafeInteger(seriesFilter);

  return useInfiniteQuery({
    queryKey: [
      ...cfoQueryKeys.companies,
      'infinite',
      search,
      sort,
    ],
    queryFn: async ({ pageParam }) => {
      const searchResults = await fetchCompanies({
        page: pageParam,
        per_page: CFO_LIST_PAGE_SIZE,
        search: searchTerm || undefined,
        sort,
      });

      if (!canSearchSeries) {
        return searchResults;
      }

      const seriesResults = await fetchCompanies({
        page: pageParam,
        per_page: CFO_LIST_PAGE_SIZE,
        series: seriesFilter,
        sort,
      });
      const companies = new Map(
        [...searchResults.data, ...seriesResults.data].map((company) => [
          company.id,
          company,
        ])
      );
      const lastPage = Math.max(
        ...[searchResults, seriesResults].map(
          (response) =>
            response.meta.last_page ??
            (response.data.length === CFO_LIST_PAGE_SIZE
              ? pageParam + 1
              : pageParam)
        )
      );

      return {
        ...searchResults,
        data: [...companies.values()],
        meta: { ...searchResults.meta, last_page: lastPage },
      };
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextListPage(lastPage, lastPageParam),
  });
}

export function useStakeholdersTotalCapitalQuery(companyId: number | null) {
  return useQuery({
    queryKey: [...cfoQueryKeys.capitalCompanies, 'total-capital', companyId],
    queryFn: async () => {
      const response = await fetchCapitalCompanies({
        page: 1,
        per_page: 1,
        company_id: companyId ?? undefined,
      });
      return (
        response.meta.total_capital ??
        Number(response.data[0]?.capital ?? 0)
      );
    },
    enabled: companyId !== null,
  });
}

export function useInfiniteStakeholdersQuery(
  companyId: number | null,
  search: string,
  sort: string
) {
  return useInfiniteQuery({
    queryKey: [
      ...cfoQueryKeys.capitalCompanies,
      'infinite',
      companyId,
      search,
      sort,
    ],
    queryFn: ({ pageParam }) =>
      fetchCapitalCompanies({
        page: pageParam,
        per_page: CFO_LIST_PAGE_SIZE,
        company_id: companyId ?? undefined,
        search,
        sort,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextListPage(lastPage, lastPageParam),
    enabled: companyId !== null,
  });
}

export function useInfiniteExpenseCategoriesQuery(
  companyId: number | null,
  search: string,
  sort: string
) {
  return useInfiniteQuery({
    queryKey: [
      ...cfoQueryKeys.expenseCategories,
      'infinite',
      companyId,
      search,
      sort,
    ],
    queryFn: ({ pageParam }) =>
      fetchExpenseCategories({
        page: pageParam,
        per_page: CFO_LIST_PAGE_SIZE,
        company_id: companyId ?? undefined,
        search: search.trim() || undefined,
        sort,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextListPage(lastPage, lastPageParam),
    enabled: companyId !== null,
  });
}

export function useInfiniteExpenseTypesQuery(
  companyId: number | null,
  search: string,
  sort: string
) {
  return useInfiniteQuery({
    queryKey: [
      ...cfoQueryKeys.expenseTypes,
      'infinite',
      companyId,
      search,
      sort,
    ],
    queryFn: ({ pageParam }) =>
      fetchExpenseTypes({
        page: pageParam,
        per_page: CFO_LIST_PAGE_SIZE,
        company_id: companyId ?? undefined,
        search: search.trim() || undefined,
        sort,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextListPage(lastPage, lastPageParam),
    enabled: companyId !== null,
  });
}

export function useInfiniteExpenseItemsQuery(
  companyId: number | null,
  search: string,
  sort: string
) {
  return useInfiniteQuery({
    queryKey: [
      ...cfoQueryKeys.expenseItems,
      'infinite',
      companyId,
      search,
      sort,
    ],
    queryFn: ({ pageParam }) =>
      fetchExpenseItems({
        page: pageParam,
        per_page: CFO_LIST_PAGE_SIZE,
        company_id: companyId ?? undefined,
        search: search.trim() || undefined,
        sort,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextListPage(lastPage, lastPageParam),
    enabled: companyId !== null,
  });
}

export function useInfiniteCompanyAssetsQuery(
  companyId: number | null,
  search: string,
  sort: string,
  enabled = true
) {
  return useInfiniteQuery({
    queryKey: [
      ...cfoQueryKeys.companyAssets,
      'infinite',
      companyId,
      search,
      sort,
    ],
    queryFn: ({ pageParam }) =>
      fetchCompanyAssets({
        page: pageParam,
        per_page: CFO_LIST_PAGE_SIZE,
        company_id: companyId ?? undefined,
        search: search.trim() || undefined,
        sort,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextListPage(lastPage, lastPageParam),
    enabled,
  });
}

export function useInfiniteCompanyBankAccountsQuery(
  companyId: number | null,
  search: string,
  sort: string,
  enabled = true
) {
  return useInfiniteQuery({
    queryKey: [
      ...cfoQueryKeys.companyBankAccounts,
      'infinite',
      companyId,
      search,
      sort,
    ],
    queryFn: ({ pageParam }) =>
      fetchCompanyBankAccounts({
        page: pageParam,
        per_page: CFO_LIST_PAGE_SIZE,
        company_id: companyId ?? undefined,
        search: search.trim() || undefined,
        sort,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextListPage(lastPage, lastPageParam),
    enabled,
  });
}

export function useInfiniteOutletsQuery(
  companyId: number | null,
  search: string,
  sort: string,
  enabled = true
) {
  return useInfiniteQuery({
    queryKey: [...cfoQueryKeys.outlets, 'infinite', companyId, search, sort],
    queryFn: ({ pageParam }) =>
      fetchOutlets({
        page: pageParam,
        per_page: CFO_LIST_PAGE_SIZE,
        company_id: companyId ?? undefined,
        search: search.trim() || undefined,
        sort,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextListPage(lastPage, lastPageParam),
    enabled,
  });
}

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: 30_000,
        refetchOnWindowFocus: false,
      },
    },
  });
}

function getErrorMessage(err: unknown, fallback: string): string | null {
  return getApiErrorMessage(err, fallback);
}

export function useErpModulesQuery(enabled = true) {
  const query = useQuery<ErpModuleOverview[]>({
    queryKey: cfoQueryKeys.modules,
    queryFn: async () => {
      const res = await fetchErpModules();
      return res?.data ?? [];
    },
    enabled,
  });

  const modulesMap = useMemo(() => {
    const map: Partial<Record<ErpModuleCode, ErpModuleOverview>> = {};
    for (const mod of query.data ?? []) {
      map[mod.code] = mod;
    }
    return map;
  }, [query.data]);

  return {
    modules: query.data ?? [],
    modulesMap,
    loading: query.isLoading,
    error: getErrorMessage(query.error, 'Gagal memuat daftar modul ERP.'),
  };
}

export function useCfoEnumsResource(enabled = true) {
  const enumsQuery = useQuery<CfoEnums>({
    queryKey: cfoQueryKeys.enums,
    queryFn: async () => {
      const res = await fetchCfoEnums();
      return res?.data ?? DEFAULT_CFO_ENUMS;
    },
    enabled,
    staleTime: 0,
  });

  return {
    enums: enumsQuery.data ?? DEFAULT_CFO_ENUMS,
    loading: enumsQuery.isLoading,
    refetch: enumsQuery.refetch,
  };
}

export function useCompaniesQuery(enabled = true) {
  const companiesQuery = useQuery<Company[]>({
    queryKey: cfoQueryKeys.companies,
    queryFn: async () => {
      const response = await fetchCompanies();
      return response.data;
    },
    enabled,
  });

  return {
    companies: companiesQuery.data ?? [],
    loading: companiesQuery.isLoading,
    error: getErrorMessage(companiesQuery.error, 'Gagal memuat data perusahaan.'),
  };
}

export function useCompanyCrudResource(enabled = true) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);
  const enumsResource = useCfoEnumsResource(enabled);

  const companiesQuery = useQuery<Company[]>({
    queryKey: cfoQueryKeys.companies,
    queryFn: async () => {
      const res = await fetchCompanies();
      return res?.data ?? [];
    },
    enabled,
  });

  const createMutation = useMutation({
    mutationFn: async (input: {
      name: string;
      series: number;
      type?: CompanyType;
    }) => {
      const res = await createCompany(input);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<Company[]>(cfoQueryKeys.companies, (prev = []) => [
        created,
        ...prev,
      ]);
      void queryClient.invalidateQueries({ queryKey: cfoQueryKeys.companies });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (input: {
      id: number;
      name: string;
      series: number;
      type?: CompanyType;
    }) => {
      const res = await updateCompany(input.id, {
        name: input.name,
        series: input.series,
        type: input.type,
      });
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<Company[]>(cfoQueryKeys.companies, (prev = []) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      void queryClient.invalidateQueries({ queryKey: cfoQueryKeys.companies });
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.capitalCompanies,
      });
      void queryClient.invalidateQueries({
        queryKey: ['cho', 'users'],
      });
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseCategories,
      });
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseTypes,
      });
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseItems,
      });
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.companyAssets,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteCompany(id);
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<Company[]>(cfoQueryKeys.companies, (prev = []) =>
        prev.filter((item) => item.id !== deletedId)
      );
      void queryClient.invalidateQueries({ queryKey: cfoQueryKeys.companies });
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.capitalCompanies,
      });
      void queryClient.invalidateQueries({
        queryKey: ['cho', 'users'],
      });
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseCategories,
      });
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseTypes,
      });
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseItems,
      });
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.companyAssets,
      });
    },
  });

  const create = useCallback(
    async (
      name: string,
      series = 1,
      type: CompanyType = 'Utama'
    ): Promise<Company | null> => {
      setMutationError(null);
      try {
        return await createMutation.mutateAsync({ name, series, type });
      } catch (err) {
        setMutationError(getErrorMessage(err, 'Gagal menambahkan perusahaan.'));
        return null;
      }
    },
    [createMutation]
  );

  const update = useCallback(
    async (
      id: number,
      name: string,
      series = 1,
      type: CompanyType = 'Utama'
    ): Promise<Company | null> => {
      setMutationError(null);
      try {
        return await updateMutation.mutateAsync({ id, name, series, type });
      } catch (err) {
        setMutationError(getErrorMessage(err, 'Gagal memperbarui perusahaan.'));
        return null;
      }
    },
    [updateMutation]
  );

  const remove = useCallback(
    async (id: number): Promise<boolean> => {
      setMutationError(null);
      try {
        await deleteMutation.mutateAsync(id);
        return true;
      } catch (err) {
        setMutationError(getErrorMessage(err, 'Gagal menghapus perusahaan.'));
        return false;
      }
    },
    [deleteMutation]
  );

  return {
    enums: enumsResource.enums,
    refetchEnums: enumsResource.refetch,
    companies: companiesQuery.data ?? [],
    loading:
      companiesQuery.isLoading ||
      createMutation.isPending ||
      updateMutation.isPending ||
      deleteMutation.isPending,
    error:
      mutationError ??
      getErrorMessage(companiesQuery.error, 'Gagal memuat data perusahaan.'),
    create,
    update,
    remove,
  };
}

export type CompanyCrudResource = ReturnType<typeof useCompanyCrudResource>;

export function useCapitalOverviewResource(enabled: boolean) {
  const companiesQuery = useQuery<Company[]>({
    queryKey: cfoQueryKeys.companies,
    queryFn: async () => {
      const res = await fetchCompanies();
      return res?.data ?? [];
    },
    enabled,
  });

  const capitalQuery = useQuery<CapitalCompany[]>({
    queryKey: cfoQueryKeys.capitalCompanies,
    queryFn: async () => {
      const res = await fetchCapitalCompanies();
      return res?.data ?? [];
    },
    enabled,
  });

  return {
    capitalCompanies: capitalQuery.data ?? [],
    companies: companiesQuery.data ?? [],
    loading: companiesQuery.isLoading || capitalQuery.isLoading,
    error:
      getErrorMessage(
        capitalQuery.error ?? companiesQuery.error,
        'Gagal memuat daftar kapital perusahaan.'
      ),
  };
}

export function useStakeholderCrudResource(
  enabled: boolean,
  company: Company | null
) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);

  const capitalQuery = useQuery<CapitalCompany[]>({
    queryKey: cfoQueryKeys.capitalCompanies,
    queryFn: async () => {
      const res = await fetchCapitalCompanies();
      return res?.data ?? [];
    },
    enabled: enabled && company !== null,
  });

  const stakeholders = useMemo<CapitalCompany[]>(() => {
    if (!company) {
      return [];
    }
    return (capitalQuery.data ?? []).filter(
      (item) => Number(item.company_id) === company.id
    );
  }, [capitalQuery.data, company]);

  const createMutation = useMutation({
    mutationFn: async (input: {
      company_id: number;
      stakeholder_name: string;
      bank_name?: string | null;
      bank_account_number?: string | null;
      capital: number;
    }) => {
      const res = await createCapitalCompany(input);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<CapitalCompany[]>(
        cfoQueryKeys.capitalCompanies,
        (prev = []) => [created, ...prev]
      );
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.capitalCompanies,
      });
      void queryClient.invalidateQueries({
        queryKey: ['cho', 'users'],
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (input: {
      id: number;
      company_id: number;
      stakeholder_name: string;
      bank_name?: string | null;
      bank_account_number?: string | null;
      capital: number;
    }) => {
      const res = await updateCapitalCompany(input.id, {
        company_id: input.company_id,
        stakeholder_name: input.stakeholder_name,
        ...(input.bank_name !== undefined
          ? { bank_name: input.bank_name }
          : {}),
        ...(input.bank_account_number !== undefined
          ? { bank_account_number: input.bank_account_number }
          : {}),
        capital: input.capital,
      });
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<CapitalCompany[]>(
        cfoQueryKeys.capitalCompanies,
        (prev = []) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
      );
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.capitalCompanies,
      });
      void queryClient.invalidateQueries({
        queryKey: ['cho', 'users'],
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteCapitalCompany(id);
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<CapitalCompany[]>(
        cfoQueryKeys.capitalCompanies,
        (prev = []) => prev.filter((item) => item.id !== deletedId)
      );
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.capitalCompanies,
      });
      void queryClient.invalidateQueries({
        queryKey: ['cho', 'users'],
      });
    },
  });

  const create = useCallback(
    async (
      stakeholderName: string,
      capital: number,
      bankAccountNumber?: string | null,
      bankName?: string | null
    ): Promise<CapitalCompany | null> => {
      if (!company) {
        return null;
      }
      setMutationError(null);
      try {
        const normalizedBankName =
          bankName === undefined ? undefined : bankName?.trim() || null;
        const normalizedBankAccountNumber =
          bankAccountNumber === undefined
            ? undefined
            : bankAccountNumber?.trim() || null;
        return await createMutation.mutateAsync({
          company_id: company.id,
          stakeholder_name: stakeholderName,
          ...(normalizedBankName !== undefined
            ? { bank_name: normalizedBankName }
            : {}),
          ...(normalizedBankAccountNumber !== undefined
            ? { bank_account_number: normalizedBankAccountNumber }
            : {}),
          capital,
        });
      } catch (err) {
        setMutationError(
          getErrorMessage(err, 'Gagal menambahkan pemegang saham.')
        );
        return null;
      }
    },
    [company, createMutation]
  );

  const update = useCallback(
    async (
      id: number,
      stakeholderName: string,
      capital: number,
      bankAccountNumber?: string | null,
      bankName?: string | null
    ): Promise<CapitalCompany | null> => {
      if (!company) {
        return null;
      }
      setMutationError(null);
      try {
        const normalizedBankName =
          bankName === undefined ? undefined : bankName?.trim() || null;
        const normalizedBankAccountNumber =
          bankAccountNumber === undefined
            ? undefined
            : bankAccountNumber?.trim() || null;
        return await updateMutation.mutateAsync({
          id,
          company_id: company.id,
          stakeholder_name: stakeholderName,
          ...(normalizedBankName !== undefined
            ? { bank_name: normalizedBankName }
            : {}),
          ...(normalizedBankAccountNumber !== undefined
            ? { bank_account_number: normalizedBankAccountNumber }
            : {}),
          capital,
        });
      } catch (err) {
        setMutationError(
          getErrorMessage(err, 'Gagal memperbarui pemegang saham.')
        );
        return null;
      }
    },
    [company, updateMutation]
  );

  const remove = useCallback(
    async (id: number): Promise<boolean> => {
      setMutationError(null);
      try {
        await deleteMutation.mutateAsync(id);
        return true;
      } catch (err) {
        setMutationError(
          getErrorMessage(err, 'Gagal menghapus pemegang saham.')
        );
        return false;
      }
    },
    [deleteMutation]
  );

  return {
    stakeholders,
    loading:
      capitalQuery.isLoading ||
      createMutation.isPending ||
      updateMutation.isPending ||
      deleteMutation.isPending,
    error:
      mutationError ??
      getErrorMessage(capitalQuery.error, 'Gagal memuat data pemegang saham.'),
    create,
    update,
    remove,
  };
}

export interface ExpenseItemMutationInput {
  companyId?: number;
  expenseCategoryId?: number;
  expenseTypeId: number;
  name: string;
  amount: number;
  purchasedOn: string;
  closingDate?: string | null;
  employeeId?: number | null;
  detail?: string | null;
}

export function useMasterOperasionalCrudResource(
  enabled: boolean,
  company: Company | null,
  options: {
    includeTypes?: boolean;
    includeItems?: boolean;
    itemDateRange?: { from: string; to: string };
  } = {}
) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);
  const {
    includeTypes = true,
    includeItems = true,
    itemDateRange,
  } = options;

  const categoriesQuery = useQuery<ExpenseCategory[]>({
    queryKey: cfoQueryKeys.expenseCategories,
    queryFn: async () => {
      const res = await fetchExpenseCategories();
      return res?.data ?? [];
    },
    enabled,
  });

  const typesQuery = useQuery<ExpenseType[]>({
    queryKey: cfoQueryKeys.expenseTypes,
    queryFn: async () => {
      const res = await fetchExpenseTypes();
      return res?.data ?? [];
    },
    enabled: enabled && includeTypes,
  });

  const itemsQuery = useQuery<ExpenseItem[]>({
    queryKey: itemDateRange
      ? [...cfoQueryKeys.expenseItems, itemDateRange]
      : cfoQueryKeys.expenseItems,
    queryFn: async () => {
      const res = await fetchExpenseItems(
        itemDateRange
          ? {
              date_from: itemDateRange.from,
              date_to: itemDateRange.to,
            }
          : undefined
      );
      return res?.data ?? [];
    },
    enabled: enabled && includeItems,
  });

  const allCategories = categoriesQuery.data ?? [];
  const allTypes = typesQuery.data ?? [];
  const allItems = itemsQuery.data ?? [];

  const categories = useMemo<ExpenseCategory[]>(() => {
    if (!company) {
      return allCategories;
    }
    return allCategories.filter(
      (category) => Number(category.company_id) === company.id
    );
  }, [allCategories, company]);

  const types = useMemo<ExpenseType[]>(() => {
    if (!company) {
      return allTypes;
    }
    return allTypes.filter((type) => Number(type.company_id) === company.id);
  }, [allTypes, company]);

  const items = useMemo<ExpenseItem[]>(() => {
    if (!company) {
      return allItems;
    }
    return allItems.filter((item) => Number(item.company_id) === company.id);
  }, [allItems, company]);

  const createCategoryMutation = useMutation({
    mutationFn: async (payload: { company_id: number; name: string }) => {
      const res = await createExpenseCategory(payload);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<ExpenseCategory[]>(
        cfoQueryKeys.expenseCategories,
        (prev = []) => [created, ...prev]
      );
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseCategories,
      });
    },
  });

  const updateCategoryMutation = useMutation({
    mutationFn: async (input: {
      id: number;
      company_id: number;
      name: string;
    }) => {
      const res = await updateExpenseCategory(input.id, {
        company_id: input.company_id,
        name: input.name,
      });
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<ExpenseCategory[]>(
        cfoQueryKeys.expenseCategories,
        (prev = []) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
      );
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseCategories,
      });
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseTypes,
      });
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseItems,
      });
    },
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteExpenseCategory(id);
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<ExpenseCategory[]>(
        cfoQueryKeys.expenseCategories,
        (prev = []) => prev.filter((item) => item.id !== deletedId)
      );
      queryClient.setQueryData<ExpenseType[]>(
        cfoQueryKeys.expenseTypes,
        (prev = []) =>
          prev.filter((item) => Number(item.expense_category_id) !== deletedId)
      );
      queryClient.setQueryData<ExpenseItem[]>(
        cfoQueryKeys.expenseItems,
        (prev = []) =>
          prev.filter((item) => Number(item.expense_category_id) !== deletedId)
      );
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseCategories,
      });
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseTypes,
      });
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseItems,
      });
    },
  });

  const createTypeMutation = useMutation({
    mutationFn: async (payload: {
      company_id: number;
      expense_category_id: number;
      name: string;
    }) => {
      const res = await createExpenseType(payload);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<ExpenseType[]>(
        cfoQueryKeys.expenseTypes,
        (prev = []) => [created, ...prev]
      );
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseTypes,
      });
    },
  });

  const updateTypeMutation = useMutation({
    mutationFn: async (input: {
      id: number;
      company_id: number;
      expense_category_id: number;
      name: string;
    }) => {
      const res = await updateExpenseType(input.id, {
        company_id: input.company_id,
        expense_category_id: input.expense_category_id,
        name: input.name,
      });
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<ExpenseType[]>(
        cfoQueryKeys.expenseTypes,
        (prev = []) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
      );
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseTypes,
      });
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseItems,
      });
    },
  });

  const deleteTypeMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteExpenseType(id);
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<ExpenseType[]>(
        cfoQueryKeys.expenseTypes,
        (prev = []) => prev.filter((item) => item.id !== deletedId)
      );
      queryClient.setQueryData<ExpenseItem[]>(
        cfoQueryKeys.expenseItems,
        (prev = []) =>
          prev.filter((item) => Number(item.expense_type_id) !== deletedId)
      );
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseTypes,
      });
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseItems,
      });
    },
  });

  const buildExpenseItemPayload = useCallback(
    (input: ExpenseItemMutationInput) => {
      const resolvedCompanyId = input.companyId ?? company?.id;
      if (!resolvedCompanyId) {
        return null;
      }
      const matchedType = allTypes.find((t) => t.id === input.expenseTypeId);
      const resolvedCategoryId =
        input.expenseCategoryId ?? matchedType?.expense_category_id;
      return {
        ...(resolvedCategoryId
          ? { expense_category_id: resolvedCategoryId }
          : {}),
        expense_type_id: input.expenseTypeId,
        company_id: resolvedCompanyId,
        name: input.name,
        amount: input.amount,
        purchased_on: input.purchasedOn,
        ...(input.closingDate !== undefined
          ? { closing_date: input.closingDate }
          : {}),
        ...(input.employeeId !== undefined
          ? { employee_id: input.employeeId }
          : {}),
        ...(input.detail !== undefined
          ? { detail: input.detail || null }
          : {}),
      };
    },
    [company, allTypes]
  );

  const createItemMutation = useMutation({
    mutationFn: async (
      payload: NonNullable<ReturnType<typeof buildExpenseItemPayload>>
    ) => {
      const res = await createExpenseItem(payload);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<ExpenseItem[]>(
        cfoQueryKeys.expenseItems,
        (prev = []) => [created, ...prev]
      );
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseItems,
      });
    },
  });

  const updateItemMutation = useMutation({
    mutationFn: async (input: {
      id: number;
      payload: NonNullable<ReturnType<typeof buildExpenseItemPayload>>;
    }) => {
      const res = await updateExpenseItem(input.id, input.payload);
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<ExpenseItem[]>(
        cfoQueryKeys.expenseItems,
        (prev = []) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
      );
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseItems,
      });
    },
  });

  const deleteItemMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteExpenseItem(id);
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<ExpenseItem[]>(
        cfoQueryKeys.expenseItems,
        (prev = []) => prev.filter((item) => item.id !== deletedId)
      );
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.expenseItems,
      });
    },
  });

  const createCategory = useCallback(
    async (name: string, companyId?: number) => {
      const resolvedCompanyId = companyId ?? company?.id;
      if (!resolvedCompanyId) return null;
      setMutationError(null);
      try {
        return await createCategoryMutation.mutateAsync({
          company_id: resolvedCompanyId,
          name,
        });
      } catch (err) {
        setMutationError(
          getErrorMessage(err, 'Gagal menambahkan kategori.')
        );
        return null;
      }
    },
    [company, createCategoryMutation]
  );

  const updateCategory = useCallback(
    async (id: number, name: string, companyId?: number) => {
      const resolvedCompanyId = companyId ?? company?.id;
      if (!resolvedCompanyId) return null;
      setMutationError(null);
      try {
        return await updateCategoryMutation.mutateAsync({
          id,
          company_id: resolvedCompanyId,
          name,
        });
      } catch (err) {
        setMutationError(getErrorMessage(err, 'Gagal memperbarui kategori.'));
        return null;
      }
    },
    [company, updateCategoryMutation]
  );

  const removeCategory = useCallback(
    async (id: number) => {
      setMutationError(null);
      try {
        await deleteCategoryMutation.mutateAsync(id);
        return true;
      } catch (err) {
        setMutationError(getErrorMessage(err, 'Gagal menghapus kategori.'));
        return false;
      }
    },
    [deleteCategoryMutation]
  );

  const createType = useCallback(
    async (expenseCategoryId: number, name: string, companyId?: number) => {
      const resolvedCompanyId = companyId ?? company?.id;
      if (!resolvedCompanyId) return null;
      setMutationError(null);
      try {
        return await createTypeMutation.mutateAsync({
          company_id: resolvedCompanyId,
          expense_category_id: expenseCategoryId,
          name,
        });
      } catch (err) {
        setMutationError(getErrorMessage(err, 'Gagal menambahkan tipe.'));
        return null;
      }
    },
    [company, createTypeMutation]
  );

  const updateType = useCallback(
    async (
      id: number,
      expenseCategoryId: number,
      name: string,
      companyId?: number
    ) => {
      const resolvedCompanyId = companyId ?? company?.id;
      if (!resolvedCompanyId) return null;
      setMutationError(null);
      try {
        return await updateTypeMutation.mutateAsync({
          id,
          company_id: resolvedCompanyId,
          expense_category_id: expenseCategoryId,
          name,
        });
      } catch (err) {
        setMutationError(getErrorMessage(err, 'Gagal memperbarui tipe.'));
        return null;
      }
    },
    [company, updateTypeMutation]
  );

  const removeType = useCallback(
    async (id: number) => {
      setMutationError(null);
      try {
        await deleteTypeMutation.mutateAsync(id);
        return true;
      } catch (err) {
        setMutationError(getErrorMessage(err, 'Gagal menghapus tipe.'));
        return false;
      }
    },
    [deleteTypeMutation]
  );

  const createItem = useCallback(
    async (input: ExpenseItemMutationInput) => {
      const payload = buildExpenseItemPayload(input);
      if (!payload) return null;
      setMutationError(null);
      try {
        return await createItemMutation.mutateAsync(payload);
      } catch (err) {
        setMutationError(getErrorMessage(err, 'Gagal menambahkan item.'));
        return null;
      }
    },
    [buildExpenseItemPayload, createItemMutation]
  );

  const updateItem = useCallback(
    async (id: number, input: ExpenseItemMutationInput) => {
      const payload = buildExpenseItemPayload(input);
      if (!payload) return null;
      setMutationError(null);
      try {
        return await updateItemMutation.mutateAsync({ id, payload });
      } catch (err) {
        setMutationError(getErrorMessage(err, 'Gagal memperbarui item.'));
        return null;
      }
    },
    [buildExpenseItemPayload, updateItemMutation]
  );

  const removeItem = useCallback(
    async (id: number) => {
      setMutationError(null);
      try {
        await deleteItemMutation.mutateAsync(id);
        return true;
      } catch (err) {
        setMutationError(getErrorMessage(err, 'Gagal menghapus item.'));
        return false;
      }
    },
    [deleteItemMutation]
  );

  const loading =
    categoriesQuery.isLoading ||
    typesQuery.isLoading ||
    itemsQuery.isLoading ||
    createCategoryMutation.isPending ||
    updateCategoryMutation.isPending ||
    deleteCategoryMutation.isPending ||
    createTypeMutation.isPending ||
    updateTypeMutation.isPending ||
    deleteTypeMutation.isPending ||
    createItemMutation.isPending ||
    updateItemMutation.isPending ||
    deleteItemMutation.isPending;

  const queryError =
    categoriesQuery.error ?? typesQuery.error ?? itemsQuery.error;

  return {
    allCategories,
    allTypes,
    allItems,
    categories,
    types,
    items,
    loading,
    error:
      mutationError ??
      getErrorMessage(queryError, 'Gagal memuat data master operasional.'),
    createCategory,
    updateCategory,
    removeCategory,
    createType,
    updateType,
    removeType,
    createItem,
    updateItem,
    removeItem,
  };
}

export interface CompanyAssetMutationInput {
  companyId?: number;
  assetDate: string;
  name: string;
  amount: number;
  pricePerUnit: number;
}

export function useCompanyAssetMutationResource(company: Company | null) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: async (payload: CompanyAssetPayload) => {
      const res = await createCompanyAsset(payload);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<CompanyAsset[]>(
        cfoQueryKeys.companyAssets,
        (prev = []) => [created, ...prev]
      );
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.companyAssets,
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (input: {
      id: number;
      payload: CompanyAssetPayload;
    }) => {
      const res = await updateCompanyAsset(input.id, input.payload);
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<CompanyAsset[]>(
        cfoQueryKeys.companyAssets,
        (prev = []) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
      );
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.companyAssets,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteCompanyAsset(id);
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<CompanyAsset[]>(
        cfoQueryKeys.companyAssets,
        (prev = []) => prev.filter((item) => item.id !== deletedId)
      );
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.companyAssets,
      });
    },
  });

  const buildPayload = useCallback(
    (input: CompanyAssetMutationInput): CompanyAssetPayload | null => {
      const resolvedCompanyId = input.companyId ?? company?.id;
      if (!resolvedCompanyId) {
        return null;
      }
      return {
        company_id: resolvedCompanyId,
        asset_date: input.assetDate,
        name: input.name,
        amount: input.amount,
        price_per_unit: input.pricePerUnit,
      };
    },
    [company]
  );

  const createAsset = useCallback(
    async (input: CompanyAssetMutationInput) => {
      const payload = buildPayload(input);
      if (!payload) return null;
      setMutationError(null);
      try {
        return await createMutation.mutateAsync(payload);
      } catch (err) {
        setMutationError(getErrorMessage(err, 'Gagal menambahkan aset.'));
        return null;
      }
    },
    [buildPayload, createMutation]
  );

  const updateAsset = useCallback(
    async (id: number, input: CompanyAssetMutationInput) => {
      const payload = buildPayload(input);
      if (!payload) return null;
      setMutationError(null);
      try {
        return await updateMutation.mutateAsync({ id, payload });
      } catch (err) {
        setMutationError(getErrorMessage(err, 'Gagal memperbarui aset.'));
        return null;
      }
    },
    [buildPayload, updateMutation]
  );

  const removeAsset = useCallback(
    async (id: number) => {
      setMutationError(null);
      try {
        await deleteMutation.mutateAsync(id);
        return true;
      } catch (err) {
        setMutationError(getErrorMessage(err, 'Gagal menghapus aset.'));
        return false;
      }
    },
    [deleteMutation]
  );

  return {
    mutationLoading:
      createMutation.isPending ||
      updateMutation.isPending ||
      deleteMutation.isPending,
    error: mutationError,
    createAsset,
    updateAsset,
    removeAsset,
  };
}

export function useCompanyAssetCrudResource(
  enabled: boolean,
  company: Company | null
) {
  const assetsQuery = useQuery<CompanyAsset[]>({
    queryKey: cfoQueryKeys.companyAssets,
    queryFn: async () => {
      const res = await fetchCompanyAssets();
      return res?.data ?? [];
    },
    enabled,
  });
  const mutations = useCompanyAssetMutationResource(company);
  const allAssets = assetsQuery.data ?? [];

  const assets = useMemo<CompanyAsset[]>(() => {
    if (!company) {
      return allAssets;
    }
    return allAssets.filter(
      (asset) => Number(asset.company_id) === company.id
    );
  }, [allAssets, company]);

  return {
    allAssets,
    assets,
    loading:
      assetsQuery.isLoading || mutations.mutationLoading,
    error:
      mutations.error ??
      getErrorMessage(assetsQuery.error, 'Gagal memuat data aset perusahaan.'),
    createAsset: mutations.createAsset,
    updateAsset: mutations.updateAsset,
    removeAsset: mutations.removeAsset,
  };
}

export interface CompanyBankAccountMutationInput {
  companyId?: number;
  bankProvider: string;
  accountNumber: string;
}

export function useCompanyBankAccountMutationResource(company: Company | null) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: async (payload: CompanyBankAccountPayload) => {
      const res = await createCompanyBankAccount(payload);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<CompanyBankAccount[]>(
        cfoQueryKeys.companyBankAccounts,
        (prev = []) => [created, ...prev]
      );
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.companyBankAccounts,
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (input: {
      id: number;
      payload: CompanyBankAccountPayload;
    }) => {
      const res = await updateCompanyBankAccount(input.id, input.payload);
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<CompanyBankAccount[]>(
        cfoQueryKeys.companyBankAccounts,
        (prev = []) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
      );
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.companyBankAccounts,
      });
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.capitalCompanyTransfers,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteCompanyBankAccount(id);
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<CompanyBankAccount[]>(
        cfoQueryKeys.companyBankAccounts,
        (prev = []) => prev.filter((item) => item.id !== deletedId)
      );
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.companyBankAccounts,
      });
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.capitalCompanyTransfers,
      });
    },
  });

  const buildPayload = useCallback(
    (input: CompanyBankAccountMutationInput): CompanyBankAccountPayload | null => {
      const resolvedCompanyId = input.companyId ?? company?.id;
      if (!resolvedCompanyId) {
        return null;
      }
      return {
        company_id: resolvedCompanyId,
        bank_provider: input.bankProvider,
        account_number: input.accountNumber,
      };
    },
    [company]
  );

  const createBankAccount = useCallback(
    async (input: CompanyBankAccountMutationInput) => {
      const payload = buildPayload(input);
      if (!payload) return null;
      setMutationError(null);
      try {
        return await createMutation.mutateAsync(payload);
      } catch (err) {
        setMutationError(
          getErrorMessage(err, 'Gagal menambahkan rekening perusahaan.')
        );
        return null;
      }
    },
    [buildPayload, createMutation]
  );

  const updateBankAccount = useCallback(
    async (id: number, input: CompanyBankAccountMutationInput) => {
      const payload = buildPayload(input);
      if (!payload) return null;
      setMutationError(null);
      try {
        return await updateMutation.mutateAsync({ id, payload });
      } catch (err) {
        setMutationError(
          getErrorMessage(err, 'Gagal memperbarui rekening perusahaan.')
        );
        return null;
      }
    },
    [buildPayload, updateMutation]
  );

  const removeBankAccount = useCallback(
    async (id: number) => {
      setMutationError(null);
      try {
        await deleteMutation.mutateAsync(id);
        return true;
      } catch (err) {
        setMutationError(
          getErrorMessage(err, 'Gagal menghapus rekening perusahaan.')
        );
        return false;
      }
    },
    [deleteMutation]
  );

  return {
    mutationLoading:
      createMutation.isPending ||
      updateMutation.isPending ||
      deleteMutation.isPending,
    error: mutationError,
    clearError: () => setMutationError(null),
    createBankAccount,
    updateBankAccount,
    removeBankAccount,
  };
}

export function useCompanyBankAccountCrudResource(
  enabled: boolean,
  company: Company | null
) {
  const enumsResource = useCfoEnumsResource(enabled);
  const accountsQuery = useQuery<CompanyBankAccount[]>({
    queryKey: cfoQueryKeys.companyBankAccounts,
    queryFn: async () => {
      const res = await fetchCompanyBankAccounts();
      return res?.data ?? [];
    },
    enabled,
  });
  const mutations = useCompanyBankAccountMutationResource(company);
  const allBankAccounts = accountsQuery.data ?? [];

  const bankAccounts = useMemo<CompanyBankAccount[]>(() => {
    if (!company) {
      return allBankAccounts;
    }
    return allBankAccounts.filter(
      (account) => Number(account.company_id) === company.id
    );
  }, [allBankAccounts, company]);

  return {
    enums: enumsResource.enums,
    refetchEnums: enumsResource.refetch,
    allBankAccounts,
    bankAccounts,
    loading: accountsQuery.isLoading || mutations.mutationLoading,
    error:
      mutations.error ??
      getErrorMessage(
        accountsQuery.error,
        'Gagal memuat data rekening perusahaan.'
      ),
    clearError: mutations.clearError,
    createBankAccount: mutations.createBankAccount,
    updateBankAccount: mutations.updateBankAccount,
    removeBankAccount: mutations.removeBankAccount,
  };
}

export interface OutletMutationInput {
  companyId?: number;
  brandId?: number | null;
  code?: string | null;
  name: string;
  address?: string | null;
  area?: string | null;
  cityId?: number | null;
  isActive?: boolean;
}

export function useOutletMutationResource(company: Company | null) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: (payload: OutletPayload) => createOutlet(payload),
    onSuccess: (created) => {
      queryClient.setQueryData<Outlet[]>(
        cfoQueryKeys.outlets,
        (prev = []) => [created.data, ...prev]
      );
      void queryClient.invalidateQueries({ queryKey: cfoQueryKeys.outlets });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: OutletPayload }) =>
      updateOutlet(id, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData<Outlet[]>(cfoQueryKeys.outlets, (prev = []) =>
        prev.map((item) => (item.id === updated.data.id ? updated.data : item))
      );
      void queryClient.invalidateQueries({ queryKey: cfoQueryKeys.outlets });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteOutlet(id);
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<Outlet[]>(cfoQueryKeys.outlets, (prev = []) =>
        prev.filter((item) => item.id !== deletedId)
      );
      void queryClient.invalidateQueries({ queryKey: cfoQueryKeys.outlets });
    },
  });

  const buildPayload = useCallback(
    (input: OutletMutationInput): OutletPayload | null => {
      const resolvedCompanyId = input.companyId ?? company?.id;
      if (!resolvedCompanyId) {
        return null;
      }

      return {
        company_id: resolvedCompanyId,
        brand_id: input.brandId ?? null,
        code: input.code?.trim() ? input.code.trim().toUpperCase() : null,
        name: input.name.trim(),
        address: input.address?.trim() ? input.address.trim() : null,
        area: input.area?.trim() ? input.area.trim() : null,
        city_id: input.cityId ?? null,
        is_active: input.isActive ?? true,
      };
    },
    [company]
  );

  const createOutletRecord = useCallback(
    async (input: OutletMutationInput) => {
      const payload = buildPayload(input);
      if (!payload) return null;
      setMutationError(null);
      try {
        return await createMutation.mutateAsync(payload);
      } catch (err) {
        setMutationError(getErrorMessage(err, 'Gagal menambah outlet.'));
        throw err;
      }
    },
    [buildPayload, createMutation]
  );

  const updateOutletRecord = useCallback(
    async (id: number, input: OutletMutationInput) => {
      const payload = buildPayload(input);
      if (!payload) return null;
      setMutationError(null);
      try {
        return await updateMutation.mutateAsync({ id, payload });
      } catch (err) {
        setMutationError(getErrorMessage(err, 'Gagal memperbarui outlet.'));
        throw err;
      }
    },
    [buildPayload, updateMutation]
  );

  const removeOutletRecord = useCallback(
    async (id: number) => {
      setMutationError(null);
      try {
        await deleteMutation.mutateAsync(id);
      } catch (err) {
        setMutationError(getErrorMessage(err, 'Gagal menghapus outlet.'));
        throw err;
      }
    },
    [deleteMutation]
  );

  return {
    mutationLoading:
      createMutation.isPending ||
      updateMutation.isPending ||
      deleteMutation.isPending,
    error: mutationError,
    clearError: () => setMutationError(null),
    createOutlet: createOutletRecord,
    updateOutlet: updateOutletRecord,
    removeOutlet: removeOutletRecord,
  };
}

export interface CapitalCompanyTransferMutationInput {
  paymentMethod: CapitalTransferMethod;
  companyBankAccountId?: number | null;
  amount: number;
  notes?: string | null;
}

export function useCapitalCompanyTransferCrudResource(
  enabled: boolean,
  stakeholder: CapitalCompany | null
) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);
  const stakeholderId = stakeholder?.id ?? null;

  const transfersQuery = useQuery<CapitalCompanyTransfer[]>({
    queryKey: [...cfoQueryKeys.capitalCompanyTransfers, stakeholderId],
    queryFn: async () => {
      if (!stakeholderId) {
        return [];
      }
      const res = await fetchCapitalCompanyTransfers({
        capital_company_id: stakeholderId,
      });
      return res?.data ?? [];
    },
    enabled: enabled && stakeholderId !== null,
  });

  const createMutation = useMutation({
    mutationFn: async (payload: CapitalCompanyTransferPayload) => {
      const res = await createCapitalCompanyTransfer(payload);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<CapitalCompanyTransfer[]>(
        [...cfoQueryKeys.capitalCompanyTransfers, created.capital_company_id],
        (prev = []) => [created, ...prev]
      );
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.capitalCompanyTransfers,
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (input: {
      id: number;
      payload: CapitalCompanyTransferPayload;
    }) => {
      const res = await updateCapitalCompanyTransfer(input.id, input.payload);
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<CapitalCompanyTransfer[]>(
        [...cfoQueryKeys.capitalCompanyTransfers, updated.capital_company_id],
        (prev = []) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
      );
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.capitalCompanyTransfers,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteCapitalCompanyTransfer(id);
      return id;
    },
    onSuccess: (deletedId) => {
      if (stakeholderId !== null) {
        queryClient.setQueryData<CapitalCompanyTransfer[]>(
          [...cfoQueryKeys.capitalCompanyTransfers, stakeholderId],
          (prev = []) => prev.filter((item) => item.id !== deletedId)
        );
      }
      void queryClient.invalidateQueries({
        queryKey: cfoQueryKeys.capitalCompanyTransfers,
      });
    },
  });

  const createTransfer = useCallback(
    async (input: CapitalCompanyTransferMutationInput) => {
      if (!stakeholderId) return null;
      setMutationError(null);
      try {
        return await createMutation.mutateAsync({
          capital_company_id: stakeholderId,
          payment_method: input.paymentMethod,
          company_bank_account_id:
            input.paymentMethod === 'Transfer'
              ? (input.companyBankAccountId ?? null)
              : null,
          amount: input.amount,
          notes: input.notes?.trim() || null,
        });
      } catch (err) {
        setMutationError(
          getErrorMessage(err, 'Gagal menambahkan catatan pembagian kapital.')
        );
        return null;
      }
    },
    [createMutation, stakeholderId]
  );

  const updateTransfer = useCallback(
    async (id: number, input: CapitalCompanyTransferMutationInput) => {
      if (!stakeholderId) return null;
      setMutationError(null);
      try {
        return await updateMutation.mutateAsync({
          id,
          payload: {
            capital_company_id: stakeholderId,
            payment_method: input.paymentMethod,
            company_bank_account_id:
              input.paymentMethod === 'Transfer'
                ? (input.companyBankAccountId ?? null)
                : null,
            amount: input.amount,
            notes: input.notes?.trim() || null,
          },
        });
      } catch (err) {
        setMutationError(
          getErrorMessage(err, 'Gagal memperbarui catatan pembagian kapital.')
        );
        return null;
      }
    },
    [stakeholderId, updateMutation]
  );

  const removeTransfer = useCallback(
    async (id: number) => {
      setMutationError(null);
      try {
        await deleteMutation.mutateAsync(id);
        return true;
      } catch (err) {
        setMutationError(
          getErrorMessage(err, 'Gagal menghapus catatan pembagian kapital.')
        );
        return false;
      }
    },
    [deleteMutation]
  );

  return {
    transfers: transfersQuery.data ?? [],
    loading:
      transfersQuery.isLoading ||
      createMutation.isPending ||
      updateMutation.isPending ||
      deleteMutation.isPending,
    error:
      mutationError ??
      getErrorMessage(
        transfersQuery.error,
        'Gagal memuat catatan pembagian kapital.'
      ),
    clearError: () => setMutationError(null),
    createTransfer,
    updateTransfer,
    removeTransfer,
  };
}
