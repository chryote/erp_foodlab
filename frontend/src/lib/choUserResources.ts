import { useCallback, useState } from 'react';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  type AuthUser,
  type ChoUserPayload,
  type Company,
  type PermissionOption,
  type RolePayload,
  type RoleRecord,
  createChoRole,
  createChoUser,
  deleteChoRole,
  deleteChoUser,
  fetchChoPermissions,
  fetchChoRoleCompanies,
  fetchChoRoles,
  fetchChoUsers,
  fetchCurrentUser,
  updateChoRole,
  updateChoUser,
  updateChoUserPassword,
} from '@/api/client';
import { getApiErrorMessage } from '@/lib/apiErrors';
import { getAuthToken, getAuthUser, setAuthUser } from '@/lib/authStorage';

export const choUserQueryKeys = {
  currentUser: ['auth', 'current-user'] as const,
  permissions: ['cho', 'permissions'] as const,
  roleCompanies: ['cho', 'role-companies'] as const,
  roles: ['cho', 'roles'] as const,
  users: ['cho', 'users'] as const,
  roleOptions: ['cho', 'roles', 'options'] as const,
};

export const CHO_USER_LIST_PAGE_SIZE = 10;
const CHO_ROLE_OPTIONS_PAGE_SIZE = 100;

interface ChoListResponse<T> {
  data: T[];
  meta: { last_page?: number };
}

interface ManagementListOptions {
  pageMode?: boolean;
  search?: string;
}

function getNextListPage<T>(
  response: ChoListResponse<T>,
  page: number
): number | undefined {
  if (response.meta.last_page !== undefined) {
    return page < response.meta.last_page ? page + 1 : undefined;
  }
  return response.data.length === CHO_USER_LIST_PAGE_SIZE
    ? page + 1
    : undefined;
}

export function useCurrentUserQuery(enabled = true) {
  const token = getAuthToken();
  const storedUser = getAuthUser();

  return useQuery<AuthUser | null>({
    queryKey: choUserQueryKeys.currentUser,
    queryFn: async () => {
      const response = await fetchCurrentUser();
      if (!response || !response.data) {
        // Unmocked Vitest fallback when apiClient.fetchCurrentUser returns undefined
        return storedUser ?? null;
      }
      setAuthUser(response.data);
      return response.data;
    },
    initialData: storedUser ?? undefined,
    enabled: enabled && Boolean(token),
    staleTime: 30_000,
    retry: false,
  });
}

export function useChoRoleManagementResource(
  enabled: boolean,
  listOptions: ManagementListOptions = {}
) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);
  const pageMode = listOptions.pageMode ?? false;
  const search = listOptions.search?.trim() ?? '';

  const permissionsQuery = useQuery<PermissionOption[]>({
    queryKey: choUserQueryKeys.permissions,
    queryFn: async () => {
      const res = await fetchChoPermissions();
      return res?.data ?? [];
    },
    enabled,
  });

  const rolesQuery = useQuery<RoleRecord[]>({
    queryKey: choUserQueryKeys.roles,
    queryFn: async () => {
      const res = await fetchChoRoles();
      return res?.data ?? [];
    },
    enabled: enabled && !pageMode,
  });

  const rolesInfiniteQuery = useInfiniteQuery({
    queryKey: [...choUserQueryKeys.roles, 'infinite', search],
    queryFn: ({ pageParam }) =>
      fetchChoRoles({
        page: pageParam,
        per_page: CHO_USER_LIST_PAGE_SIZE,
        search: search || undefined,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextListPage(lastPage, lastPageParam),
    enabled: enabled && pageMode,
  });
  const roles = pageMode
    ? rolesInfiniteQuery.data?.pages.flatMap((page) => page.data) ?? []
    : rolesQuery.data ?? [];

  const companiesQuery = useQuery<Company[]>({
    queryKey: choUserQueryKeys.roleCompanies,
    queryFn: async () => {
      const res = await fetchChoRoleCompanies();
      return res?.data ?? [];
    },
    enabled,
  });

  const invalidateAuthz = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: choUserQueryKeys.roles });
    void queryClient.invalidateQueries({ queryKey: choUserQueryKeys.users });
    void queryClient.invalidateQueries({ queryKey: choUserQueryKeys.currentUser });
    void queryClient.invalidateQueries({ queryKey: ['cfo', 'companies'] });
  }, [queryClient]);

  const createRoleMutation = useMutation({
    mutationFn: async (payload: RolePayload) => {
      const res = await createChoRole(payload);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<RoleRecord[]>(
        choUserQueryKeys.roles,
        (prev = []) => [created, ...prev]
      );
      invalidateAuthz();
    },
  });

  const updateRoleMutation = useMutation({
    mutationFn: async (input: { id: number; payload: RolePayload }) => {
      const res = await updateChoRole(input.id, input.payload);
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<RoleRecord[]>(
        choUserQueryKeys.roles,
        (prev = []) => prev.map((r) => (r.id === updated.id ? updated : r))
      );
      invalidateAuthz();
    },
  });

  const deleteRoleMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteChoRole(id);
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<RoleRecord[]>(
        choUserQueryKeys.roles,
        (prev = []) => prev.filter((r) => r.id !== deletedId)
      );
      invalidateAuthz();
    },
  });

  const runMutation = useCallback(
    async <T>(fn: () => Promise<T>, fallback: string): Promise<T | null> => {
      setMutationError(null);
      try {
        return await fn();
      } catch (err) {
        setMutationError(getApiErrorMessage(err, fallback));
        return null;
      }
    },
    []
  );

  const createRole = useCallback(
    (payload: RolePayload) =>
      runMutation(
        () => createRoleMutation.mutateAsync(payload),
        'Gagal menambahkan role.'
      ),
    [createRoleMutation, runMutation]
  );

  const updateRole = useCallback(
    (id: number, payload: RolePayload) =>
      runMutation(
        () => updateRoleMutation.mutateAsync({ id, payload }),
        'Gagal memperbarui role.'
      ),
    [updateRoleMutation, runMutation]
  );

  const removeRole = useCallback(
    async (id: number) =>
      (await runMutation(
        () => deleteRoleMutation.mutateAsync(id),
        'Gagal menghapus role.'
      )) !== null,
    [deleteRoleMutation, runMutation]
  );

  const roleListError = pageMode
    ? rolesInfiniteQuery.error
    : rolesQuery.error;
  const queryError =
    roleListError || permissionsQuery.error || companiesQuery.error
      ? getApiErrorMessage(
          roleListError ?? permissionsQuery.error ?? companiesQuery.error,
          'Gagal memuat data role, permission, atau perusahaan.'
        )
      : null;

  return {
    permissions: permissionsQuery.data ?? [],
    roles,
    rolesInfiniteQuery,
    companies: companiesQuery.data ?? [],
    loading:
      (pageMode ? rolesInfiniteQuery.isLoading : rolesQuery.isLoading) ||
      permissionsQuery.isLoading ||
      companiesQuery.isLoading ||
      createRoleMutation.isPending ||
      updateRoleMutation.isPending ||
      deleteRoleMutation.isPending,
    error: mutationError ?? queryError,
    clearError: () => setMutationError(null),
    createRole,
    updateRole,
    removeRole,
  };
}

export function useChoUserManagementResource(
  enabled: boolean,
  listOptions: ManagementListOptions = {}
) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);
  const pageMode = listOptions.pageMode ?? false;
  const search = listOptions.search?.trim() ?? '';

  const usersQuery = useQuery<AuthUser[]>({
    queryKey: choUserQueryKeys.users,
    queryFn: async () => {
      const res = await fetchChoUsers();
      return res?.data ?? [];
    },
    enabled: enabled && !pageMode,
  });

  const usersInfiniteQuery = useInfiniteQuery({
    queryKey: [...choUserQueryKeys.users, 'infinite', search],
    queryFn: ({ pageParam }) =>
      fetchChoUsers({
        page: pageParam,
        per_page: CHO_USER_LIST_PAGE_SIZE,
        search: search || undefined,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextListPage(lastPage, lastPageParam),
    enabled: enabled && pageMode,
  });

  const rolesQuery = useQuery<RoleRecord[]>({
    queryKey: pageMode ? choUserQueryKeys.roleOptions : choUserQueryKeys.roles,
    queryFn: async () => {
      const res = await fetchChoRoles(
        pageMode ? { per_page: CHO_ROLE_OPTIONS_PAGE_SIZE } : undefined
      );
      return res?.data ?? [];
    },
    enabled,
  });
  const users = pageMode
    ? usersInfiniteQuery.data?.pages.flatMap((page) => page.data) ?? []
    : usersQuery.data ?? [];

  const invalidateUsers = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: choUserQueryKeys.users });
    void queryClient.invalidateQueries({ queryKey: choUserQueryKeys.roles });
    void queryClient.invalidateQueries({ queryKey: choUserQueryKeys.currentUser });
  }, [queryClient]);

  const createUserMutation = useMutation({
    mutationFn: async (payload: ChoUserPayload) => {
      const res = await createChoUser(payload);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<AuthUser[]>(
        choUserQueryKeys.users,
        (prev = []) => [created, ...prev]
      );
      invalidateUsers();
    },
  });

  const updateUserMutation = useMutation({
    mutationFn: async (input: { id: number; payload: Partial<ChoUserPayload> }) => {
      const res = await updateChoUser(input.id, input.payload);
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<AuthUser[]>(
        choUserQueryKeys.users,
        (prev = []) => prev.map((u) => (u.id === updated.id ? updated : u))
      );
      invalidateUsers();
    },
  });

  const updatePasswordMutation = useMutation({
    mutationFn: async (input: { id: number; password: string }) => {
      const res = await updateChoUserPassword(input.id, input.password);
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<AuthUser[]>(
        choUserQueryKeys.users,
        (prev = []) => prev.map((u) => (u.id === updated.id ? updated : u))
      );
      invalidateUsers();
    },
  });

  const deleteUserMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteChoUser(id);
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<AuthUser[]>(
        choUserQueryKeys.users,
        (prev = []) => prev.filter((u) => u.id !== deletedId)
      );
      invalidateUsers();
    },
  });

  const runMutation = useCallback(
    async <T>(fn: () => Promise<T>, fallback: string): Promise<T | null> => {
      setMutationError(null);
      try {
        return await fn();
      } catch (err) {
        setMutationError(getApiErrorMessage(err, fallback));
        return null;
      }
    },
    []
  );

  const createUser = useCallback(
    (payload: ChoUserPayload) =>
      runMutation(
        () => createUserMutation.mutateAsync(payload),
        'Gagal menambahkan pengguna.'
      ),
    [createUserMutation, runMutation]
  );

  const updateUser = useCallback(
    (id: number, payload: Partial<ChoUserPayload>) =>
      runMutation(
        () => updateUserMutation.mutateAsync({ id, payload }),
        'Gagal memperbarui pengguna.'
      ),
    [updateUserMutation, runMutation]
  );

  const updatePassword = useCallback(
    (id: number, password: string) =>
      runMutation(
        () => updatePasswordMutation.mutateAsync({ id, password }),
        'Gagal memperbarui kata sandi.'
      ),
    [updatePasswordMutation, runMutation]
  );

  const removeUser = useCallback(
    async (id: number) =>
      (await runMutation(
        () => deleteUserMutation.mutateAsync(id),
        'Gagal menghapus pengguna.'
      )) !== null,
    [deleteUserMutation, runMutation]
  );

  const userListError = pageMode
    ? usersInfiniteQuery.error
    : usersQuery.error;
  const queryError =
    userListError || rolesQuery.error
      ? getApiErrorMessage(
          userListError ?? rolesQuery.error,
          'Gagal memuat data pengguna.'
        )
      : null;

  return {
    users,
    roles: rolesQuery.data ?? [],
    usersInfiniteQuery,
    loading:
      (pageMode ? usersInfiniteQuery.isLoading : usersQuery.isLoading) ||
      rolesQuery.isLoading ||
      createUserMutation.isPending ||
      updateUserMutation.isPending ||
      updatePasswordMutation.isPending ||
      deleteUserMutation.isPending,
    error: mutationError ?? queryError,
    clearError: () => setMutationError(null),
    createUser,
    updateUser,
    updatePassword,
    removeUser,
  };
}
