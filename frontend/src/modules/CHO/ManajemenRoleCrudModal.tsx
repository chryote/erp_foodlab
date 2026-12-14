import React, { useEffect, useMemo, useState } from 'react';
import { ListChecks, Pencil, Trash2, X } from 'lucide-react';
import type { PermissionOption, RoleRecord } from '@/api/client';
import {
  Badge,
  Button,
  CardHeader,
  ConfirmDialog,
  DataTable,
  DataTableSearch,
  type DataTableColumn,
  Modal,
  Pagination,
  TextInput,
} from '@/components/ui';
import { useChoRoleManagementResource } from '@/lib/choUserResources';
import { SUPERADMIN_ROLE } from '@/lib/permissions';
import { useDebouncedSearch } from '@/lib/useDebouncedValue';

export interface ManajemenRoleCrudModalProps {
  isOpen: boolean;
  onClose: () => void;
  pageMode?: boolean;
  isMobile?: boolean;
}

type PendingRoleAction =
  | {
      type: 'create';
      payload: { name: string; permissions: string[]; company_ids: number[] };
    }
  | {
      type: 'update';
      id: number;
      payload: { name: string; permissions: string[]; company_ids: number[] };
    }
  | { type: 'delete'; id: number; roleName: string };

export const ManajemenRoleCrudModal: React.FC<ManajemenRoleCrudModalProps> = ({
  isOpen,
  onClose,
  pageMode = false,
  isMobile = false,
}) => {
  const [roleName, setRoleName] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [selectedCompanyIds, setSelectedCompanyIds] = useState<number[]>([]);
  const [editingRole, setEditingRole] = useState<RoleRecord | null>(null);
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingRoleAction | null>(
    null
  );
  const [mobileFormOpen, setMobileFormOpen] = useState(false);
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search);
  const {
    permissions,
    companies,
    roles,
    rolesInfiniteQuery,
    loading,
    error,
    clearError,
    createRole,
    updateRole,
    removeRole,
  } = useChoRoleManagementResource(isOpen, {
    pageMode,
    search: debouncedSearch,
  });
  const pageSize = 10;

  const resetForm = () => {
    setRoleName('');
    setSelectedPermissions([]);
    setSelectedCompanyIds([]);
    setEditingRole(null);
    setFormError(null);
  };

  const handleCancelForm = () => {
    resetForm();
    setMobileFormOpen(false);
  };

  useEffect(() => {
    if (isOpen) {
      resetForm();
      setSearch('');
      setCurrentPage(1);
      setPendingAction(null);
      clearError();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const groupedPermissions = useMemo(() => {
    const groups = new Map<string, PermissionOption[]>();
    for (const perm of permissions) {
      const list = groups.get(perm.module_code) ?? [];
      list.push(perm);
      groups.set(perm.module_code, list);
    }
    return Array.from(groups.entries());
  }, [permissions]);

  const filteredRoles = useMemo(() => {
    if (pageMode) {
      return roles;
    }
    const q = search.trim().toLowerCase();
    if (!q) {
      return roles;
    }
    return roles.filter(
      (role) =>
        role.name.toLowerCase().includes(q) ||
        (role.permissions ?? []).some((p) => p.toLowerCase().includes(q))
    );
  }, [pageMode, roles, search]);

  const totalPages = Math.max(1, Math.ceil(filteredRoles.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRoles = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRoles.slice(start, start + pageSize);
  }, [filteredRoles, safePage]);

  const handleTogglePermission = (permName: string) => {
    setSelectedPermissions((prev) =>
      prev.includes(permName)
        ? prev.filter((p) => p !== permName)
        : [...prev, permName]
    );
  };

  const handleToggleModuleGroup = (groupPerms: PermissionOption[]) => {
    const names = groupPerms.map((p) => p.name);
    const allSelected = names.every((n) => selectedPermissions.includes(n));
    setSelectedPermissions((prev) => {
      if (allSelected) {
        return prev.filter((p) => !names.includes(p));
      }
      const next = new Set([...prev, ...names]);
      return Array.from(next);
    });
  };

  const handleToggleCompany = (companyId: number) => {
    setSelectedCompanyIds((prev) =>
      prev.includes(companyId)
        ? prev.filter((id) => id !== companyId)
        : [...prev, companyId]
    );
  };

  const handleToggleAllCompanies = () => {
    const allIds = companies.map((c) => c.id);
    const allSelected =
      allIds.length > 0 && allIds.every((id) => selectedCompanyIds.includes(id));
    setSelectedCompanyIds(allSelected ? [] : allIds);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const normalized = roleName.trim().toLowerCase();
    if (!normalized) {
      setFormError('Nama role wajib diisi.');
      return;
    }
    if (!/^[a-z0-9._-]+$/.test(normalized)) {
      setFormError(
        'Nama role hanya boleh berisi huruf kecil, angka, titik, garis bawah, atau tanda hubung.'
      );
      return;
    }

    if (editingRole) {
      setPendingAction({
        type: 'update',
        id: editingRole.id,
        payload: {
          name: normalized,
          permissions: selectedPermissions,
          company_ids: selectedCompanyIds,
        },
      });
      return;
    }

    setPendingAction({
      type: 'create',
      payload: {
        name: normalized,
        permissions: selectedPermissions,
        company_ids: selectedCompanyIds,
      },
    });
  };

  const handleConfirm = async () => {
    if (!pendingAction) {
      return;
    }
    const action = pendingAction;
    setPendingAction(null);

    if (action.type === 'create') {
      const created = await createRole(action.payload);
      if (created) {
        resetForm();
        setCurrentPage(1);
        setMobileFormOpen(false);
      }
    } else if (action.type === 'update') {
      const updated = await updateRole(action.id, action.payload);
      if (updated) {
        resetForm();
        setMobileFormOpen(false);
      }
    } else if (action.type === 'delete') {
      const removed = await removeRole(action.id);
      if (removed && editingRole?.id === action.id) {
        resetForm();
      }
    }
  };

  const handleStartEdit = (role: RoleRecord) => {
    clearError();
    setFormError(null);
    setEditingRole(role);
    setRoleName(role.name);
    setSelectedPermissions(role.permissions ?? []);
    if (pageMode && isMobile) {
      setMobileFormOpen(true);
    }
    setSelectedCompanyIds(role.company_ids ?? []);
  };

  const columns: DataTableColumn<RoleRecord>[] = [
    {
      key: 'no',
      header: 'No',
      render: (_row, index) => (
        <code>{(safePage - 1) * pageSize + index + 1}</code>
      ),
    },
    {
      key: 'name',
      header: 'Nama Role',
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-semibold text-foreground">{row.name}</span>
          {row.name === SUPERADMIN_ROLE && (
            <Badge variant="ok">System</Badge>
          )}
        </div>
      ),
    },
    {
      key: 'permissions',
      header: 'Akses Menu / Route',
      render: (row) => (
        <Badge variant={(row.permissions?.length ?? 0) > 0 ? 'ok' : 'neutral'}>
          {row.permissions?.length ?? 0} permission
        </Badge>
      ),
    },
    {
      key: 'companies',
      header: 'Akses Perusahaan',
      render: (row) =>
        row.name === SUPERADMIN_ROLE || row.all_companies ? (
          <Badge variant="ok">Semua Perusahaan</Badge>
        ) : (
          <Badge variant={(row.company_ids?.length ?? 0) > 0 ? 'ok' : 'neutral'}>
            {row.company_ids?.length ?? 0} perusahaan
          </Badge>
        ),
    },
    {
      key: 'users_count',
      header: 'Pengguna',
      render: (row) => (
        <Badge variant="neutral">{row.users_count ?? 0} user</Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      sticky: true,
      render: (row) => (
        <div
          className="flex flex-nowrap items-center gap-1.5 whitespace-nowrap"
          data-testid={`role-actions-row-${row.id}`}
        >
          <Button
            variant="secondary"
            className="h-7 px-2.5 py-1 text-xs"
            data-testid={`edit-role-row-${row.id}`}
            aria-label={pageMode ? `Edit role ${row.name}` : undefined}
            title={pageMode ? `Edit role ${row.name}` : undefined}
            onClick={() => handleStartEdit(row)}
          >
            {pageMode ? (
              <Pencil aria-hidden="true" className="size-3.5" />
            ) : (
              'Edit'
            )}
          </Button>
          {row.name !== SUPERADMIN_ROLE && (
            <Button
              variant={pageMode ? 'secondary' : 'ghost'}
              className="h-7 px-2.5 py-1 text-xs"
              data-testid={`delete-role-row-${row.id}`}
              aria-label={pageMode ? `Hapus role ${row.name}` : undefined}
              title={pageMode ? `Hapus role ${row.name}` : undefined}
              onClick={() =>
                setPendingAction({
                  type: 'delete',
                  id: row.id,
                  roleName: row.name,
                })
              }
            >
              {pageMode ? (
                <Trash2 aria-hidden="true" className="size-3.5" />
              ) : (
                'Hapus'
              )}
            </Button>
          )}
        </div>
      ),
    },
  ];

  const confirmConfig = useMemo(() => {
    if (!pendingAction) {
      return { title: '', message: '' };
    }
    if (pendingAction.type === 'create') {
      return {
        title: 'Konfirmasi Tambah Role',
        message: `Apakah Anda yakin ingin menambahkan role "${pendingAction.payload.name}"?`,
      };
    }
    if (pendingAction.type === 'update') {
      return {
        title: 'Konfirmasi Perbarui Role',
        message: `Apakah Anda yakin ingin memperbarui permission role "${pendingAction.payload.name}"?`,
      };
    }
    return {
      title: 'Konfirmasi Hapus Role',
      message: `Apakah Anda yakin ingin menghapus role "${pendingAction.roleName}"?`,
    };
  }, [pendingAction]);

  const editingSuperAdmin = editingRole?.name === SUPERADMIN_ROLE;
  const roleTableContent = pageMode ? (
    rolesInfiniteQuery.isLoading ? (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Memuat data...
      </p>
    ) : (
      <DataTable
        columns={columns}
        data={roles}
        rowKey={(row) => row.id}
        stickyHeader
        showSearch={false}
        scrollTestId="manajemen-role-table-scroll"
        hasMore={
          Boolean(rolesInfiniteQuery.hasNextPage) &&
          !rolesInfiniteQuery.isFetchNextPageError
        }
        onLoadMore={() => {
          if (
            rolesInfiniteQuery.hasNextPage &&
            !rolesInfiniteQuery.isFetchingNextPage
          ) {
            void rolesInfiniteQuery.fetchNextPage();
          }
        }}
        isLoadingMore={rolesInfiniteQuery.isFetchingNextPage}
        loadMoreError={
          rolesInfiniteQuery.isFetchNextPageError
            ? rolesInfiniteQuery.error instanceof Error
              ? rolesInfiniteQuery.error.message
              : 'Gagal memuat data berikutnya.'
            : null
        }
        onRetryLoadMore={() => {
          void (rolesInfiniteQuery.isFetchNextPageError
            ? rolesInfiniteQuery.fetchNextPage()
            : rolesInfiniteQuery.refetch());
        }}
        emptyMessage="Belum ada data role."
        emptyTestId="manajemen-role-empty"
      />
    )
  ) : (
    <DataTable
      columns={columns}
      data={paginatedRoles}
      rowKey={(row) => row.id}
      emptyMessage="Belum ada data role."
    />
  );

  return (
    <>
      <Modal
        isOpen={isOpen}
        title="Role & Permission (Spatie)"
        subtitle="Atur role dan batasi akses menu / route tiap role"
        testId="manajemen-role-crud-modal"
        pageMode={pageMode}
        hideHeaderText={pageMode}
        maxWidthClass="max-w-[95vw]"
        dialogClassName="h-[92vh] max-h-[92vh]"
        bodyClassName="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden"
        onClose={onClose}
      >
        {(error || formError) && (
          <div
            role="alert"
            className="shrink-0 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {formError ?? error}
          </div>
        )}

        <div
          data-testid="manajemen-role-split-layout"
          className={
            pageMode
              ? 'grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]'
              : 'grid min-h-0 flex-1 grid-cols-1 gap-6 lg:grid-cols-[520px_minmax(0,1fr)]'
          }
        >
          <div
            data-testid="manajemen-role-form-panel"
            className={
              pageMode && isMobile
                ? mobileFormOpen
                  ? 'fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs'
                  : 'hidden'
                : pageMode
                  ? 'hidden min-w-0 flex-col lg:flex lg:h-[calc(100dvh-16rem)] lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:px-1'
                  : 'flex min-h-0 flex-col rounded-xl border border-border bg-muted/25 p-4 lg:overflow-y-auto'
            }
            onClick={() => {
                if (pageMode && isMobile && mobileFormOpen) {
                  handleCancelForm();
                }
            }}
          >
            <div
              role={pageMode && isMobile && mobileFormOpen ? 'dialog' : undefined}
              aria-modal={
                pageMode && isMobile && mobileFormOpen ? true : undefined
              }
              aria-label={
                pageMode && isMobile && mobileFormOpen
                  ? editingRole
                    ? 'Edit Role & Permission'
                    : 'Tambah Role Baru'
                  : undefined
              }
              className={
                pageMode && isMobile
                  ? 'max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-2xl'
                  : 'flex min-h-0 flex-col'
              }
              onClick={(event) => event.stopPropagation()}
            >
              {pageMode && isMobile && (
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold text-foreground">
                    {editingRole ? 'Edit Role & Permission' : 'Tambah Role Baru'}
                  </h2>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={handleCancelForm}
                  >
                    Tutup
                  </Button>
                </div>
              )}
            <form
              onSubmit={handleSubmit}
              data-testid="manajemen-role-form"
              className="flex flex-col gap-4"
            >
              <div className={pageMode ? 'space-y-1' : 'border-b border-border pb-2.5'}>
                <h3 className="text-sm font-semibold text-foreground">
                  {editingRole ? 'Edit Role & Permission' : 'Tambah Role Baru'}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Centang menu/route yang dapat diakses oleh pengguna dengan role ini.
                </p>
              </div>

              <TextInput
                id="cho-role-name-input"
                label="Nama Role"
                labelPlacement="left"
                placeholder="Contoh: finance_staff"
                value={roleName}
                disabled={editingSuperAdmin}
                onChange={(e) => setRoleName(e.target.value)}
                required
              />

              <div className="rounded-xl border border-border bg-card p-3">
                <div className="mb-2 flex items-center justify-between border-b border-border/60 pb-1.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Akses Perusahaan (Dashboard)
                    </span>
                    <Badge variant="neutral">
                      {editingSuperAdmin
                        ? 'Semua'
                        : `${selectedCompanyIds.length} dipilih`}
                    </Badge>
                  </div>
                  {!editingSuperAdmin && companies.length > 0 && (
                    <button
                      type="button"
                      className="cursor-pointer text-xs font-medium text-primary hover:underline"
                      onClick={handleToggleAllCompanies}
                    >
                      {companies.every((c) => selectedCompanyIds.includes(c.id))
                        ? 'Batal Semua'
                        : 'Pilih Semua'}
                    </button>
                  )}
                </div>
                {companies.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Belum ada data perusahaan aktif.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {companies.map((company) => {
                      const checked =
                        editingSuperAdmin ||
                        selectedCompanyIds.includes(company.id);
                      return (
                        <label
                          key={company.id}
                          className={`flex items-start gap-2 rounded-lg border border-border/70 px-2.5 py-2 text-xs ${
                            editingSuperAdmin
                              ? 'cursor-not-allowed opacity-70'
                              : 'cursor-pointer hover:bg-muted/50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="mt-0.5"
                            data-testid={`role-company-checkbox-${company.id}`}
                            checked={checked}
                            disabled={editingSuperAdmin}
                            onChange={() => handleToggleCompany(company.id)}
                          />
                          <span className="min-w-0">
                            <span className="block font-medium text-foreground">
                              {company.name}
                            </span>
                            <span className="block text-[11px] text-muted-foreground">
                              Seri {company.series ?? 1}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Permission Menu & Route
                  </span>
                  <Badge variant="neutral">
                    {selectedPermissions.length} dipilih
                  </Badge>
                </div>

                {groupedPermissions.map(([moduleCode, groupPerms]) => {
                  const allSelected = groupPerms.every((p) =>
                    selectedPermissions.includes(p.name)
                  );
                  return (
                    <div
                      key={moduleCode}
                      className="rounded-xl border border-border bg-card p-3"
                    >
                      <div className="mb-2 flex items-center justify-between border-b border-border/60 pb-1.5">
                        <span className="text-xs font-bold text-foreground">
                          Modul {moduleCode}
                        </span>
                        {!editingSuperAdmin &&
                          (pageMode ? (
                            <Button
                              type="button"
                              variant="secondary"
                              className="h-8 gap-1.5 px-2.5 text-xs"
                              onClick={() => handleToggleModuleGroup(groupPerms)}
                            >
                              {allSelected ? (
                                <X aria-hidden="true" className="size-3.5" />
                              ) : (
                                <ListChecks
                                  aria-hidden="true"
                                  className="size-3.5"
                                />
                              )}
                              {allSelected ? 'Batal Semua' : 'Pilih Semua'}
                            </Button>
                          ) : (
                            <button
                              type="button"
                              className="text-xs font-medium text-primary hover:underline cursor-pointer"
                              onClick={() => handleToggleModuleGroup(groupPerms)}
                            >
                              {allSelected ? 'Batal Semua' : 'Pilih Semua'}
                            </button>
                          ))}
                      </div>
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {groupPerms.map((perm) => {
                          const checked =
                            editingSuperAdmin ||
                            selectedPermissions.includes(perm.name);
                          return (
                            <label
                              key={perm.name}
                              className={`flex items-start gap-2 rounded-lg border border-border/70 px-2.5 py-2 text-xs ${
                                editingSuperAdmin
                                  ? 'cursor-not-allowed opacity-70'
                                  : 'cursor-pointer hover:bg-muted/50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                className="mt-0.5"
                                data-testid={`role-permission-checkbox-${perm.name}`}
                                checked={checked}
                                disabled={editingSuperAdmin}
                                onChange={() =>
                                  handleTogglePermission(perm.name)
                                }
                              />
                              <span className="min-w-0">
                                <span className="block font-medium text-foreground">
                                  {perm.label}
                                </span>
                                <span className="block truncate text-[11px] text-muted-foreground">
                                  {perm.name}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                <Button
                  type="submit"
                  variant="primary"
                  disabled={loading || editingSuperAdmin}
                >
                  {editingRole ? 'Perbarui' : 'Tambah'}
                </Button>
                {editingRole && (
                  <Button type="button" variant="ghost" onClick={handleCancelForm}>
                    Batal
                  </Button>
                )}
              </div>
            </form>
          </div>
          </div>

          <div
            className={
              pageMode
                ? 'flex min-w-0 flex-col lg:h-[calc(100dvh-16rem)] lg:min-h-0'
                : 'flex min-h-0 min-w-0 flex-col justify-between gap-4 rounded-xl border border-border bg-card p-4'
            }
          >
            <div
              className={
                pageMode
                  ? 'flex min-h-0 min-w-0 flex-1 flex-col gap-3'
                  : 'flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto'
              }
            >
              {pageMode ? (
                <CardHeader title="Daftar Role" />
              ) : (
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Daftar Role
                  </h3>
                  <Badge variant="neutral">{filteredRoles.length} role</Badge>
                </div>
              )}
              <div
                className={
                  pageMode
                    ? 'mb-2 flex items-center justify-between gap-3'
                    : 'flex flex-wrap items-center justify-between gap-2'
                }
              >
                <DataTableSearch
                  searchValue={search}
                  searchPlaceholder="Cari role atau permission..."
                  onSearchChange={(value) => {
                    setSearch(value);
                    setCurrentPage(1);
                  }}
                  onSearchSubmit={pageMode ? submitSearch : undefined}
                  searchTestId={pageMode ? 'manajemen-role-search' : undefined}
                />
                {pageMode && isMobile && (
                  <Button
                    className="shrink-0 lg:hidden"
                    variant="primary"
                    data-testid="manajemen-role-open-form-mobile"
                    onClick={() => {
                      resetForm();
                      setMobileFormOpen(true);
                    }}
                  >
                    Tambah
                  </Button>
                )}
              </div>

              {roleTableContent}
            </div>

            {!pageMode && (
              <div className="shrink-0 border-t border-border pt-3">
                <Pagination
                  currentPage={safePage}
                  totalPages={totalPages}
                  totalItems={filteredRoles.length}
                  testId="manajemen-role-pagination"
                  onPageChange={setCurrentPage}
                />
              </div>
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={isOpen && pendingAction !== null}
        title={confirmConfig.title}
        message={confirmConfig.message}
        loading={loading}
        onConfirm={handleConfirm}
        onCancel={() => setPendingAction(null)}
      />
    </>
  );
};
