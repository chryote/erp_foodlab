import { useCallback, useMemo, useState } from 'react';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  ApiRequestError,
  type Expedition,
  type ExpeditionPayload,
  createExpedition,
  deleteExpedition,
  fetchExpeditions,
  updateExpedition,
} from '@/api/client';
import { getActiveCompanyId } from '@/lib/activeCompanyStorage';
import { cfoQueryKeys } from '@/lib/cfoResources';

export const cmoQueryKeys = {
  expeditions: ['cmo', 'expeditions'] as const,
};

export const CMO_LIST_PAGE_SIZE = 10;

function getNextCmoListPage<T>(
  response: { data: T[]; meta: { last_page?: number } },
  page: number
): number | undefined {
  if (response.meta.last_page !== undefined) {
    return page < response.meta.last_page ? page + 1 : undefined;
  }
  return response.data.length === CMO_LIST_PAGE_SIZE ? page + 1 : undefined;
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
