import React, { useEffect, useMemo, useState } from 'react';
import { KeyRound, Pencil, Trash2 } from 'lucide-react';
import type { AuthUser } from '@/api/client';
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
import { useChoUserManagementResource } from '@/lib/choUserResources';
import { useDebouncedSearch } from '@/lib/useDebouncedValue';
import {
  DEFAULT_EMPLOYEE_PASSWORD,
  SUPERADMIN_ROLE,
  isSuperAdminUser,
} from '@/lib/permissions';

function deriveUsernameFromName(rawName: string): string {
  const normalized = rawName.trim().replace(/\s+/g, ' ');
  if (!normalized) {
    return '';
  }
  return (normalized.split(' ')[0] ?? '').toLowerCase();
}

export interface ManajemenUserCrudModalProps {
  isOpen: boolean;
  currentUser?: AuthUser | null;
  onClose: () => void;
  pageMode?: boolean;
  isMobile?: boolean;
}

type PendingAction =
  | {
      type: 'create';
      payload: {
        name: string;
        username?: string;
        email?: string | null;
        roles: string[];
        password?: string;
      };
    }
  | {
      type: 'update';
      id: number;
      payload: {
        name: string;
        username: string;
        email?: string | null;
        roles: string[];
      };
    }
  | { type: 'password'; id: number; userName: string; password: string }
  | { type: 'delete'; id: number; userName: string };

export const ManajemenUserCrudModal: React.FC<ManajemenUserCrudModalProps> = ({
  isOpen,
  currentUser,
  onClose,
  pageMode = false,
  isMobile = false,
}) => {
  const actorIsSuperAdmin = isSuperAdminUser(currentUser);

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [isUsernameManuallyEdited, setIsUsernameManuallyEdited] =
    useState(false);
  const [email, setEmail] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [passwordInput, setPasswordInput] = useState('');
  const [editingUser, setEditingUser] = useState<AuthUser | null>(null);
  const [passwordTargetUser, setPasswordTargetUser] = useState<AuthUser | null>(
    null
  );
  const [newPassword, setNewPassword] = useState('');
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(
    null
  );
  const [mobileFormOpen, setMobileFormOpen] = useState(false);
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search);
  const {
    users,
    roles,
    usersInfiniteQuery,
    loading,
    error,
    clearError,
    createUser,
    updateUser,
    updatePassword,
    removeUser,
  } = useChoUserManagementResource(isOpen, {
    pageMode,
    search: debouncedSearch,
  });

  const pageSize = 10;

  const resetForm = () => {
    setName('');
    setUsername('');
    setIsUsernameManuallyEdited(false);
    setEmail('');
    setSelectedRoles([]);
    setPasswordInput('');
    setEditingUser(null);
    setFormError(null);
  };

  const handleCancelForm = () => {
    resetForm();
    setMobileFormOpen(false);
  };

  useEffect(() => {
    if (isOpen) {
      resetForm();
      setPasswordTargetUser(null);
      setNewPassword('');
      setSearch('');
      setCurrentPage(1);
      setPendingAction(null);
      clearError();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const filteredUsers = useMemo(() => {
    if (pageMode) {
      return users;
    }
    const q = search.trim().toLowerCase();
    if (!q) {
      return users;
    }
    return users.filter((user) => {
      const roleMatch = (user.roles ?? []).some((r) =>
        r.toLowerCase().includes(q)
      );
      const empMatch = user.employee?.name?.toLowerCase().includes(q);
      const stakeholderMatch = (user.capital_companies ?? []).some(
        (cap) =>
          cap.stakeholder_name.toLowerCase().includes(q) ||
          Boolean(cap.company?.name?.toLowerCase().includes(q))
      );
      return (
        user.name.toLowerCase().includes(q) ||
        (user.username ?? '').toLowerCase().includes(q) ||
        (user.email ?? '').toLowerCase().includes(q) ||
        roleMatch ||
        Boolean(empMatch) ||
        stakeholderMatch
      );
    });
  }, [pageMode, users, search]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedUsers = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredUsers.slice(start, start + pageSize);
  }, [filteredUsers, safePage]);

  const handleToggleRole = (roleName: string) => {
    setSelectedRoles((prev) =>
      prev.includes(roleName)
        ? prev.filter((r) => r !== roleName)
        : [...prev, roleName]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedName = name.trim();
    const trimmedUsername = username.trim().toLowerCase();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedName) {
      setFormError('Nama pengguna wajib diisi.');
      return;
    }

    if (trimmedUsername && /\s/.test(trimmedUsername)) {
      setFormError('Username tidak boleh mengandung spasi.');
      return;
    }

    if (editingUser) {
      if (!trimmedUsername) {
        setFormError('Username wajib diisi.');
        return;
      }
      setPendingAction({
        type: 'update',
        id: editingUser.id,
        payload: {
          name: trimmedName,
          username: trimmedUsername,
          email: trimmedEmail || null,
          roles: selectedRoles,
        },
      });
      return;
    }

    const trimmedPassword = passwordInput.trim();
    if (trimmedPassword && trimmedPassword.length < 6) {
      setFormError('Kata sandi minimal 6 karakter.');
      return;
    }

    setPendingAction({
      type: 'create',
      payload: {
        name: trimmedName,
        ...(trimmedUsername ? { username: trimmedUsername } : {}),
        email: trimmedEmail || null,
        roles: selectedRoles,
        ...(actorIsSuperAdmin && trimmedPassword
          ? { password: trimmedPassword }
          : {}),
      },
    });
  };

  const handleSubmitPasswordChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTargetUser || !actorIsSuperAdmin) {
      return;
    }
    const trimmed = newPassword.trim();
    if (trimmed.length < 6) {
      setFormError('Kata sandi baru minimal 6 karakter.');
      return;
    }
    setPendingAction({
      type: 'password',
      id: passwordTargetUser.id,
      userName: passwordTargetUser.name,
      password: trimmed,
    });
  };

  const handleConfirm = async () => {
    if (!pendingAction) {
      return;
    }
    const action = pendingAction;
    setPendingAction(null);

    if (action.type === 'create') {
      const created = await createUser(action.payload);
      if (created) {
        resetForm();
        setCurrentPage(1);
        setMobileFormOpen(false);
      }
    } else if (action.type === 'update') {
      const updated = await updateUser(action.id, action.payload);
      if (updated) {
        resetForm();
        setMobileFormOpen(false);
      }
    } else if (action.type === 'password') {
      const updated = await updatePassword(action.id, action.password);
      if (updated) {
        setPasswordTargetUser(null);
        setNewPassword('');
      }
    } else if (action.type === 'delete') {
      const removed = await removeUser(action.id);
      if (removed && editingUser?.id === action.id) {
        resetForm();
      }
    }
  };

  const handleStartEdit = (user: AuthUser) => {
    clearError();
    setFormError(null);
    setEditingUser(user);
    setName(user.name);
    setUsername(user.username ?? deriveUsernameFromName(user.name));
    setIsUsernameManuallyEdited(true);
    setEmail(user.email ?? '');
    setSelectedRoles(user.roles ?? []);
    setPasswordInput('');
    if (pageMode && isMobile) {
      setMobileFormOpen(true);
    }
  };

  const columns: DataTableColumn<AuthUser>[] = [
    {
      key: 'no',
      header: 'No',
      render: (_row, index) => (
        <code>{(safePage - 1) * pageSize + index + 1}</code>
      ),
    },
    {
      key: 'name',
      header: 'Pengguna',
      render: (row) => (
        <div>
          <span className="block font-medium text-foreground">{row.name}</span>
          {row.username && (
            <span className="block font-mono text-xs text-primary">
              @{row.username}
            </span>
          )}
          <span className="block text-xs text-muted-foreground">
            {row.email ?? 'Belum ada email'}
          </span>
        </div>
      ),
    },
    {
      key: 'employee',
      header: 'Relasi Akun',
      render: (row) => {
        if (row.employee) {
          return (
            <div className="text-xs">
              <Badge variant="ok">Karyawan</Badge>
              <span className="mt-1 block font-medium text-foreground">
                {row.employee.name}
              </span>
              {row.employee.employee_position?.name && (
                <span className="block text-muted-foreground">
                  {row.employee.employee_position.name}
                </span>
              )}
            </div>
          );
        }

        if ((row.capital_companies ?? []).length > 0) {
          return (
            <div className="text-xs">
              <Badge variant="ok">Pemegang Saham</Badge>
              {(row.capital_companies ?? []).map((cap) => (
                <span
                  key={cap.id}
                  className="mt-1 block text-muted-foreground"
                >
                  {cap.company?.name ?? `Perusahaan #${cap.company_id}`}
                </span>
              ))}
            </div>
          );
        }

        return <Badge variant="neutral">Akun Sistem</Badge>;
      },
    },
    {
      key: 'roles',
      header: 'Role',
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {(row.roles ?? []).length === 0 ? (
            <Badge variant="neutral">Belum ada role</Badge>
          ) : (
            (row.roles ?? []).map((roleName) => (
              <Badge
                key={roleName}
                variant={roleName === SUPERADMIN_ROLE ? 'ok' : 'neutral'}
              >
                {roleName}
              </Badge>
            ))
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      sticky: true,
      render: (row) => {
        const targetIsSuperAdmin = (row.roles ?? []).includes(SUPERADMIN_ROLE);
        const canEditTarget = !targetIsSuperAdmin || actorIsSuperAdmin;
        return (
          <div
            className="flex flex-nowrap items-center gap-1.5 whitespace-nowrap"
            data-testid={`user-actions-row-${row.id}`}
          >
            {canEditTarget && (
              <Button
                variant="secondary"
                className="h-7 px-2.5 py-1 text-xs"
                data-testid={`edit-user-row-${row.id}`}
                aria-label={pageMode ? `Edit pengguna ${row.name}` : undefined}
                title={pageMode ? `Edit pengguna ${row.name}` : undefined}
                onClick={() => handleStartEdit(row)}
              >
                {pageMode ? (
                  <Pencil aria-hidden="true" className="size-3.5" />
                ) : (
                  'Edit'
                )}
              </Button>
            )}
            {actorIsSuperAdmin && (
              <Button
                variant="secondary"
                className="h-7 px-2.5 py-1 text-xs"
                data-testid={`password-user-row-${row.id}`}
                aria-label={
                  pageMode ? `Ubah kata sandi ${row.name}` : undefined
                }
                title={pageMode ? `Ubah kata sandi ${row.name}` : undefined}
                onClick={() => {
                  clearError();
                  setFormError(null);
                  setPasswordTargetUser(row);
                  setNewPassword('');
                }}
              >
                {pageMode ? (
                  <KeyRound aria-hidden="true" className="size-3.5" />
                ) : (
                  'Ubah Password'
                )}
              </Button>
            )}
            {canEditTarget &&
              currentUser?.id !== row.id &&
              !row.employee &&
              (row.capital_companies ?? []).length === 0 && (
              <Button
                variant={pageMode ? 'secondary' : 'ghost'}
                className="h-7 px-2.5 py-1 text-xs"
                data-testid={`delete-user-row-${row.id}`}
                aria-label={pageMode ? `Hapus pengguna ${row.name}` : undefined}
                title={pageMode ? `Hapus pengguna ${row.name}` : undefined}
                onClick={() =>
                  setPendingAction({
                    type: 'delete',
                    id: row.id,
                    userName: row.name,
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
        );
      },
    },
  ];

  const confirmConfig = useMemo(() => {
    if (!pendingAction) {
      return { title: '', message: '' };
    }
    if (pendingAction.type === 'create') {
      return {
        title: 'Konfirmasi Tambah Pengguna',
        message: `Apakah Anda yakin ingin menambahkan pengguna "${pendingAction.payload.name}"?`,
      };
    }
    if (pendingAction.type === 'update') {
      return {
        title: 'Konfirmasi Perbarui Pengguna',
        message: `Apakah Anda yakin ingin memperbarui data & role untuk "${pendingAction.payload.name}"?`,
      };
    }
    if (pendingAction.type === 'password') {
      return {
        title: 'Konfirmasi Ubah Kata Sandi',
        message: `Apakah Anda yakin ingin mengubah kata sandi untuk "${pendingAction.userName}"?`,
      };
    }
    return {
      title: 'Konfirmasi Hapus Pengguna',
      message: `Apakah Anda yakin ingin menghapus pengguna "${pendingAction.userName}"?`,
    };
  }, [pendingAction]);

  const userTableContent = pageMode ? (
    usersInfiniteQuery.isLoading ? (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Memuat data...
      </p>
    ) : (
      <DataTable
        columns={columns}
        data={users}
        rowKey={(row) => row.id}
        stickyHeader
        showSearch={false}
        scrollTestId="manajemen-user-table-scroll"
        hasMore={
          Boolean(usersInfiniteQuery.hasNextPage) &&
          !usersInfiniteQuery.isFetchNextPageError
        }
        onLoadMore={() => {
          if (
            usersInfiniteQuery.hasNextPage &&
            !usersInfiniteQuery.isFetchingNextPage
          ) {
            void usersInfiniteQuery.fetchNextPage();
          }
        }}
        isLoadingMore={usersInfiniteQuery.isFetchingNextPage}
        loadMoreError={
          usersInfiniteQuery.isFetchNextPageError
            ? usersInfiniteQuery.error instanceof Error
              ? usersInfiniteQuery.error.message
              : 'Gagal memuat data berikutnya.'
            : null
        }
        onRetryLoadMore={() => {
          void (usersInfiniteQuery.isFetchNextPageError
            ? usersInfiniteQuery.fetchNextPage()
            : usersInfiniteQuery.refetch());
        }}
        emptyMessage="Belum ada data pengguna."
        emptyTestId="manajemen-user-empty"
      />
    )
  ) : (
    <DataTable
      columns={columns}
      data={paginatedUsers}
      rowKey={(row) => row.id}
      emptyMessage="Belum ada data pengguna."
    />
  );

  return (
    <>
      <Modal
        isOpen={isOpen}
        title="Manajemen User (CHO)"
        subtitle="Kelola akun pengguna, penugasan role Spatie, dan kata sandi karyawan (default: 123456789)"
        testId="manajemen-user-crud-modal"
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
          data-testid="manajemen-user-split-layout"
          className={
            pageMode
              ? 'grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]'
              : 'grid min-h-0 flex-1 grid-cols-1 gap-6 lg:grid-cols-[440px_minmax(0,1fr)]'
          }
        >
          <div
            data-testid="manajemen-user-form-panel"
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
                  ? editingUser
                    ? 'Edit Pengguna & Role'
                    : 'Tambah Pengguna Baru'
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
                    {editingUser ? 'Edit Pengguna & Role' : 'Tambah Pengguna Baru'}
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
              data-testid="manajemen-user-form"
              className="flex flex-col gap-4"
            >
              <div className={pageMode ? 'space-y-1' : 'border-b border-border pb-2.5'}>
                <h3 className="text-sm font-semibold text-foreground">
                  {editingUser ? 'Edit Pengguna & Role' : 'Tambah Pengguna Baru'}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {editingUser
                    ? 'Perbarui identitas dan daftar role Spatie pengguna yang dipilih.'
                    : `Kata sandi default akun baru adalah ${DEFAULT_EMPLOYEE_PASSWORD}.`}
                </p>
              </div>

              <TextInput
                id="cho-user-name-input"
                label="Nama Pengguna"
                labelPlacement="left"
                placeholder="Contoh: Nadia Putri"
                value={name}
                onChange={(e) => {
                  const nextName = e.target.value;
                  setName(nextName);
                  if (!editingUser && !isUsernameManuallyEdited) {
                    setUsername(deriveUsernameFromName(nextName));
                  }
                }}
                required
              />

              <TextInput
                id="cho-user-username-input"
                label="Username"
                labelPlacement="left"
                placeholder="Otomatis dari kata pertama nama"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  setIsUsernameManuallyEdited(true);
                }}
                required={Boolean(editingUser)}
              />

              <TextInput
                id="cho-user-email-input"
                label="Email (Opsional)"
                labelPlacement="left"
                type="email"
                placeholder="Contoh: nadia@foodlab.test"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />

              {!editingUser && (
                <div className="rounded-lg border border-border bg-card p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">
                      Kata Sandi Awal
                    </span>
                    <Badge variant="neutral">
                      Default: {DEFAULT_EMPLOYEE_PASSWORD}
                    </Badge>
                  </div>
                  {actorIsSuperAdmin ? (
                    <div className="mt-2">
                      <TextInput
                        id="cho-user-password-input"
                        label="Kata Sandi (Opsional)"
                        type="password"
                        placeholder={`Kosongkan untuk default (${DEFAULT_EMPLOYEE_PASSWORD})`}
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                      />
                    </div>
                  ) : (
                    <p className="mt-1.5 text-muted-foreground">
                      Kata sandi otomatis disetel ke{' '}
                      <code>{DEFAULT_EMPLOYEE_PASSWORD}</code>. Hanya role{' '}
                      <code>superadmin</code> yang dapat mengubah kata sandi.
                    </p>
                  )}
                </div>
              )}

              <div className="rounded-xl border border-border bg-card p-3">
                <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Role Pengguna
                </span>
                {roles.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Belum ada role tersedia.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {roles.map((role) => {
                      const disabled =
                        role.name === SUPERADMIN_ROLE && !actorIsSuperAdmin;
                      const checked = selectedRoles.includes(role.name);
                      return (
                        <label
                          key={role.id}
                          className={`flex items-center gap-2 rounded-lg border border-border px-2.5 py-2 text-xs ${
                            disabled
                              ? 'cursor-not-allowed opacity-60'
                              : 'cursor-pointer hover:bg-muted/50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            data-testid={`user-role-checkbox-${role.name}`}
                            checked={checked}
                            disabled={disabled}
                            onChange={() => handleToggleRole(role.name)}
                          />
                          <span className="font-medium text-foreground">
                            {role.name}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                <Button type="submit" variant="primary" disabled={loading}>
                  {editingUser ? 'Perbarui' : 'Tambah'}
                </Button>
                {editingUser && (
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
                <CardHeader title="Daftar Pengguna" />
              ) : (
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Daftar Pengguna
                  </h3>
                  <Badge variant="neutral">
                    {filteredUsers.length} pengguna
                  </Badge>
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
                  searchPlaceholder="Cari nama, username, email, atau role..."
                  onSearchChange={(value) => {
                    setSearch(value);
                    setCurrentPage(1);
                  }}
                  onSearchSubmit={pageMode ? submitSearch : undefined}
                  searchTestId={pageMode ? 'manajemen-user-search' : undefined}
                />
                {pageMode && isMobile && (
                  <Button
                    className="shrink-0 lg:hidden"
                    variant="primary"
                    data-testid="manajemen-user-open-form-mobile"
                    onClick={() => {
                      resetForm();
                      setMobileFormOpen(true);
                    }}
                  >
                    Tambah
                  </Button>
                )}
              </div>

              {!actorIsSuperAdmin && (
                <div
                  data-testid="non-superadmin-password-notice"
                  className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground"
                >
                  Pengubahan kata sandi hanya tersedia untuk akun dengan role{' '}
                  <strong className="text-foreground">superadmin</strong>.
                </div>
              )}

              {userTableContent}
            </div>

            {!pageMode && (
              <div className="shrink-0 border-t border-border pt-3">
                <Pagination
                  currentPage={safePage}
                  totalPages={totalPages}
                  totalItems={filteredUsers.length}
                  testId="manajemen-user-pagination"
                  onPageChange={setCurrentPage}
                />
              </div>
            )}
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={isOpen && passwordTargetUser !== null}
        title={`Ubah Kata Sandi: ${passwordTargetUser?.name ?? ''}`}
        subtitle="Fitur khusus role superadmin"
        testId="ubah-password-user-modal"
        maxWidthClass="max-w-md"
        onClose={() => {
          setPasswordTargetUser(null);
          setNewPassword('');
        }}
      >
        {passwordTargetUser && (
          <form
            onSubmit={handleSubmitPasswordChange}
            className="flex flex-col gap-4"
            data-testid="ubah-password-user-form"
          >
            <TextInput
              id="cho-user-new-password-input"
              label="Kata Sandi Baru"
              type="password"
              placeholder="Minimal 6 karakter"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="secondary"
                data-testid="reset-default-password-btn"
                onClick={() =>
                  setPendingAction({
                    type: 'password',
                    id: passwordTargetUser.id,
                    userName: passwordTargetUser.name,
                    password: DEFAULT_EMPLOYEE_PASSWORD,
                  })
                }
              >
                Reset ke Default ({DEFAULT_EMPLOYEE_PASSWORD})
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setPasswordTargetUser(null);
                    setNewPassword('');
                  }}
                >
                  Batal
                </Button>
                <Button type="submit" variant="primary" disabled={loading}>
                  Simpan Password
                </Button>
              </div>
            </div>
          </form>
        )}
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
