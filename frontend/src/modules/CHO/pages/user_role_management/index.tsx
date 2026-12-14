import { useState } from 'react';
import type { AuthUser } from '@/api/client';
import { CardHeader } from '@/components/ui';
import { ManajemenRoleCrudModal } from '@/modules/CHO/ManajemenRoleCrudModal';
import { ManajemenUserCrudModal } from '@/modules/CHO/ManajemenUserCrudModal';
import { hasSuperAdminPermission } from '@/lib/permissions';
import { useIsMobile } from '@/lib/useIsMobile';

const USER_MANAGEMENT_PERMISSION = 'menu.cho.kelola_user';
const ROLE_MANAGEMENT_PERMISSION = 'menu.cho.kelola_role';

interface UserRoleManagementPageProps {
  currentUser: AuthUser;
}

type ManagementTab = 'users' | 'roles';

export default function UserRoleManagementPage({
  currentUser,
}: UserRoleManagementPageProps) {
  const canManageRoles = hasSuperAdminPermission(
    currentUser,
    ROLE_MANAGEMENT_PERMISSION
  );
  // User assignment loads the role catalog, so it requires both permissions.
  const canManageUsers =
    canManageRoles &&
    hasSuperAdminPermission(currentUser, USER_MANAGEMENT_PERMISSION);
  const isMobile = useIsMobile();
  const [activeTab, setActiveTab] = useState<ManagementTab>(
    canManageUsers ? 'users' : 'roles'
  );
  const activeTabIsAllowed =
    (activeTab === 'users' && canManageUsers) ||
    (activeTab === 'roles' && canManageRoles);
  const selectedTab = activeTabIsAllowed
    ? activeTab
    : canManageUsers
      ? 'users'
      : 'roles';

  if (!canManageUsers && !canManageRoles) {
    return null;
  }

  return (
    <section
      className="flex flex-col gap-4"
      data-testid="admin-user-role-page"
    >
      <CardHeader
        title="Manajemen User & Role"
        subtitle="Kelola akun pengguna dan izin akses sistem."
      />

      <div
        role="tablist"
        aria-label="Manajemen akses"
        className="flex flex-wrap border-b border-border"
      >
        {canManageUsers && (
          <button
            type="button"
            role="tab"
            aria-selected={selectedTab === 'users'}
            aria-controls="admin-user-role-panel"
            data-testid="admin-user-management-tab"
            className={`rounded-t-lg border px-4 py-2 text-sm ${
              selectedTab === 'users'
                ? 'border-border border-b-background bg-background font-semibold text-primary'
                : 'border-transparent bg-muted/50 text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setActiveTab('users')}
          >
            Master User Role
          </button>
        )}
        {canManageRoles && (
          <button
            type="button"
            role="tab"
            aria-selected={selectedTab === 'roles'}
            aria-controls="admin-user-role-panel"
            data-testid="admin-role-management-tab"
            className={`rounded-t-lg border px-4 py-2 text-sm ${
              selectedTab === 'roles'
                ? 'border-border border-b-background bg-background font-semibold text-primary'
                : 'border-transparent bg-muted/50 text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setActiveTab('roles')}
          >
            Master Permission
          </button>
        )}
      </div>

      <div
        id="admin-user-role-panel"
        role="tabpanel"
        aria-label={selectedTab === 'users' ? 'Pengguna' : 'Role & Permission'}
      >
        {selectedTab === 'users' ? (
          <ManajemenUserCrudModal
            isOpen
            currentUser={currentUser}
            onClose={() => undefined}
            pageMode
            isMobile={isMobile}
          />
        ) : (
          <ManajemenRoleCrudModal
            isOpen
            onClose={() => undefined}
            pageMode
            isMobile={isMobile}
          />
        )}
      </div>
    </section>
  );
}
