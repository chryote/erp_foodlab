import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  type Company,
  type ErpModuleOverview,
  syncActiveCompany,
} from '@/api/client';
import {
  type HorizontalMenuItem,
  Badge,
  Button,
  CascadingHorizontalMenu,
  ConfirmDialog,
  PageHeader,
} from '@/components/ui';
import { setActiveCompanyId } from '@/lib/activeCompanyStorage';
import {
  useCompaniesQuery,
  useCompanyCrudResource,
  useErpModulesQuery,
} from '@/lib/cfoResources';
import { useCurrentUserQuery } from '@/lib/choUserResources';
import {
  canAccessMenuItem,
  canAccessModule,
  filterCompaniesByAccess,
  filterMenuItemsByPermission,
  hasPermission,
  isCompanyRbacEnforced,
  isRbacEnforced,
} from '@/lib/permissions';
import {
  CDO_MENU_ITEMS,
  CdoModuleCard,
} from '@/modules/CDO/CdoModuleCard';
import { CapitalCompanyCrudModal } from '@/modules/CFO/CapitalCompanyCrudModal';
import {
  CFO_MENU_ITEMS,
  CfoHorizontalMenu,
  CfoModuleCard,
} from '@/modules/CFO/CfoModuleCard';
import { CompanyAssetCrudModal } from '@/modules/CFO/CompanyAssetCrudModal';
import { CompanyBankAccountCrudModal } from '@/modules/CFO/CompanyBankAccountCrudModal';
import { CompanyCrudModal } from '@/modules/CFO/CompanyCrudModal';
import { ExpenseItemCrudModal } from '@/modules/CFO/ExpenseItemCrudModal';
import { MasterOperasionalCrudModal } from '@/modules/CFO/MasterOperasionalCrudModal';
import { ModalPerusahaanModal } from '@/modules/CFO/ModalPerusahaanModal';
import { ViewCompanyAssetModal } from '@/modules/CFO/ViewCompanyAssetModal';
import { ViewOperasionalModal } from '@/modules/CFO/ViewOperasionalModal';
import { ChoHorizontalMenu, ChoModuleCard, CHO_MENU_ITEMS } from '@/modules/CHO/ChoModuleCard';
import { EmployeeTeamAssignmentModal } from '@/modules/CHO/EmployeeTeamAssignmentModal';
import { InputAbsensiCrudModal } from '@/modules/CHO/InputAbsensiCrudModal';
import { InputKaryawanCrudModal } from '@/modules/CHO/InputKaryawanCrudModal';
import { InputPayrollModal } from '@/modules/CHO/InputPayrollModal';
import { ManajemenRoleCrudModal } from '@/modules/CHO/ManajemenRoleCrudModal';
import { ManajemenUserCrudModal } from '@/modules/CHO/ManajemenUserCrudModal';
import { ManajemenWilayahCrudModal } from '@/modules/CHO/ManajemenWilayahCrudModal';
import { MasterKaryawanCrudModal } from '@/modules/CHO/MasterKaryawanCrudModal';
import { MasterPresensiCrudModal } from '@/modules/CHO/MasterPresensiCrudModal';
import { ViewKaryawanModal } from '@/modules/CHO/ViewKaryawanModal';
import {
  CmoModuleCard,
} from '@/modules/CMO/CmoModuleCard';
import { CMO_SIMULATOR_MENU_ITEMS } from '@/modules/CMO/cmoMenuItems';
import { InputEkspedisiCrudModal } from '@/modules/CMO/InputEkspedisiCrudModal';
import CmoInputReorderSimulatorPage from '@/modules/CMO/pages/input_reorder/SimulatorPage';
import CmoPaketUsahaSimulatorPage from '@/modules/CMO/pages/paket_usaha/SimulatorPage';
import { CmoLihatPetaPersebaranPage } from '@/modules/CMO/pages/lihat_peta_persebaran';
import CmoAnalisisPotensiPage from '@/modules/CMO/pages/analisis_potensi';
import { CmoBatasWilayahPage } from '@/modules/CMO/pages/batas_wilayah';
import {
  CPO_MENU_ITEMS,
  CpoHorizontalMenu,
  CpoModuleCard,
} from '@/modules/CPO/CpoModuleCard';
import { MasterItemCrudModal } from '@/modules/CPO/MasterItemCrudModal';
import { MasterPaketCrudModal } from '@/modules/CPO/MasterPaketCrudModal';
import { ViewPaketAwalModal } from '@/modules/CPO/ViewPaketAwalModal';

export interface DashboardProps {
  onLogout?: () => void | Promise<void>;
}

export const DashboardFlowSimulator: React.FC<DashboardProps> = ({
  onLogout,
}) => {
  const navigate = useNavigate();
  const { modulesMap } = useErpModulesQuery();
  const currentUserQuery = useCurrentUserQuery(true);
  const currentUser = currentUserQuery.data ?? null;

  const [logoutConfirmationOpen, setLogoutConfirmationOpen] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const [selectedModule, setSelectedModule] =
    useState<ErpModuleOverview | null>(null);
  const [selectedSubMenu, setSelectedSubMenu] =
    useState<HorizontalMenuItem | null>(null);
  const [selectedChildSubMenu, setSelectedChildSubMenu] =
    useState<HorizontalMenuItem | null>(null);
  const activeChildCode = selectedChildSubMenu?.code ?? null;
  const canManageCompanies =
    selectedModule?.code === 'CFO' &&
    activeChildCode === 'PERUSAHAAN' &&
    canAccessMenuItem(CFO_MENU_ITEMS, 'PERUSAHAAN', currentUser);
  const companiesResource = useCompaniesQuery(true);
  const companyResource = useCompanyCrudResource(canManageCompanies);
  const allowedCompanies = useMemo(
    () => filterCompaniesByAccess(companiesResource.companies, currentUser),
    [companiesResource.companies, currentUser]
  );
  const hasNoPermittedCompanies =
    isCompanyRbacEnforced(currentUser) &&
    !companiesResource.loading &&
    allowedCompanies.length === 0;

  const allowedCfoItems = useMemo(
    () => filterMenuItemsByPermission(CFO_MENU_ITEMS, currentUser),
    [currentUser]
  );
  const allowedChoItems = useMemo(
    () => filterMenuItemsByPermission(CHO_MENU_ITEMS, currentUser),
    [currentUser]
  );
  const allowedCpoItems = useMemo(
    () => filterMenuItemsByPermission(CPO_MENU_ITEMS, currentUser),
    [currentUser]
  );
  const allowedCmoItems = useMemo(
    () => filterMenuItemsByPermission(CMO_SIMULATOR_MENU_ITEMS, currentUser),
    [currentUser]
  );

  const canCfo = useMemo(
    () => canAccessModule(CFO_MENU_ITEMS, currentUser),
    [currentUser]
  );
  const canCho = useMemo(
    () => canAccessModule(CHO_MENU_ITEMS, currentUser),
    [currentUser]
  );
  const canCpo = useMemo(
    () => canAccessModule(CPO_MENU_ITEMS, currentUser),
    [currentUser]
  );
  const canCdo = useMemo(
    () => canAccessModule(CDO_MENU_ITEMS, currentUser),
    [currentUser]
  );
  const canCmo = useMemo(
    () => canAccessModule(CMO_SIMULATOR_MENU_ITEMS, currentUser),
    [currentUser]
  );

  const hasAnyPermittedModule = canCfo || canCho || canCpo || canCdo || canCmo;

  useEffect(() => {
    if (!isRbacEnforced(currentUser)) {
      return;
    }

    if (selectedModule) {
      const moduleAllowed =
        (selectedModule.code === 'CFO' && canCfo) ||
        (selectedModule.code === 'CHO' && canCho) ||
        (selectedModule.code === 'CPO' && canCpo) ||
        (selectedModule.code === 'CDO' && canCdo) ||
        (selectedModule.code === 'CMO' && canCmo);

      if (!moduleAllowed) {
        setSelectedModule(null);
        setSelectedSubMenu(null);
        setSelectedChildSubMenu(null);
        return;
      }

      const selectedModuleMenuItems =
        selectedModule.code === 'CFO'
          ? CFO_MENU_ITEMS
          : selectedModule.code === 'CHO'
            ? CHO_MENU_ITEMS
            : selectedModule.code === 'CPO'
              ? CPO_MENU_ITEMS
              : selectedModule.code === 'CDO'
                ? CDO_MENU_ITEMS
                : CMO_SIMULATOR_MENU_ITEMS;

      if (
        selectedChildSubMenu &&
        !canAccessMenuItem(
          selectedModuleMenuItems,
          selectedChildSubMenu.code,
          currentUser
        )
      ) {
        setSelectedChildSubMenu(null);
      }

      if (
        selectedSubMenu?.code === 'PAKET_USAHA' &&
        selectedModule.code === 'CMO' &&
        !canAccessMenuItem(CMO_SIMULATOR_MENU_ITEMS, 'PAKET_USAHA', currentUser)
      ) {
        setSelectedSubMenu(null);
      }
    }
  }, [
    canCdo,
    canCfo,
    canCho,
    canCmo,
    canCpo,
    currentUser,
    selectedChildSubMenu,
    selectedModule,
    selectedSubMenu,
  ]);

  useEffect(() => {
    if (!selectedCompany || companiesResource.loading) {
      return;
    }
    if (isCompanyRbacEnforced(currentUser) && allowedCompanies.length === 0) {
      setSelectedCompany(null);
      setSelectedModule(null);
      setSelectedSubMenu(null);
      setSelectedChildSubMenu(null);
      return;
    }
    if (allowedCompanies.length === 0) {
      return;
    }
    const matched = allowedCompanies.find((c) => c.id === selectedCompany.id);
    if (matched) {
      if (
        matched.name !== selectedCompany.name ||
        matched.series !== selectedCompany.series
      ) {
        setSelectedCompany(matched);
      }
      return;
    }
    if (selectedCompany.id === 0) {
      setSelectedCompany(allowedCompanies[0]);
      return;
    }
    setSelectedCompany(null);
    setSelectedModule(null);
    setSelectedSubMenu(null);
    setSelectedChildSubMenu(null);
  }, [
    allowedCompanies,
    companiesResource.loading,
    currentUser,
    selectedCompany,
  ]);

  useEffect(() => {
    setActiveCompanyId(selectedCompany?.id ?? null);
  }, [selectedCompany?.id]);

  const handleSelectSeries = useCallback(() => {
    setSelectedCompany(null);
    setSelectedModule(null);
    setSelectedSubMenu(null);
    setSelectedChildSubMenu(null);
    setActiveCompanyId(null);
    void Promise.resolve(syncActiveCompany(null)).catch(() => undefined);
  }, []);

  const handleSelectCompany = useCallback((company: Company) => {
    setActiveCompanyId(company.id);
    void Promise.resolve(syncActiveCompany(company.id)).catch(() => undefined);
    setSelectedCompany((prev) => {
      if (prev?.id !== company.id) {
        setSelectedModule(null);
        setSelectedSubMenu(null);
        setSelectedChildSubMenu(null);
      }
      return company;
    });
  }, []);

  const handleSelectModule = useCallback((mod: ErpModuleOverview) => {
    setSelectedModule((prev) => {
      if (prev?.code !== mod.code) {
        setSelectedSubMenu(null);
        setSelectedChildSubMenu(null);
      }
      return mod;
    });
  }, []);

  const handleSelectSubMenu = useCallback((item: HorizontalMenuItem) => {
    setSelectedSubMenu((prev) => {
      if (prev?.code !== item.code) {
        setSelectedChildSubMenu(null);
      }
      return item;
    });
  }, []);

  return (
    <>
      <div className="mx-auto max-w-[1360px] px-6 py-8">
        <PageHeader
          eyebrow="ENTERPRISE RESOURCE PLANNING"
          title="PT. Slaras Nusa Foodlab"
          companies={allowedCompanies}
          hideCompanyTabs={hasNoPermittedCompanies}
          selectedCompanyId={selectedCompany?.id ?? null}
          onSelectSeries={handleSelectSeries}
          onSelectCompany={handleSelectCompany}
          actions={
            <div className="flex items-center gap-2.5">
              {currentUser && (
                <div
                  data-testid="simulator-user-badge"
                  className="hidden items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1 sm:flex"
                >
                  <div className="text-right">
                    <span className="block text-xs font-semibold text-foreground">
                      {currentUser.name}
                    </span>
                    <span className="block text-[10px] text-muted-foreground">
                      {currentUser.email ?? (currentUser.username ? `@${currentUser.username}` : '-')}
                    </span>
                  </div>
                  {(currentUser.roles ?? []).map((roleName) => (
                    <Badge
                      key={roleName}
                      variant={roleName === 'superadmin' ? 'ok' : 'neutral'}
                    >
                      {roleName}
                    </Badge>
                  ))}
                </div>
              )}
              {hasPermission(currentUser, 'menu.cho.scanner_absensi') && (
                <Button
                  variant="secondary"
                  aria-label="Halaman Scanner Absensi"
                  data-testid="open-attendance-scanner-btn"
                  onClick={() => navigate('/attendance')}
                >
                  Scanner Absensi
                </Button>
              )}
              {onLogout && (
                <Button
                  variant="secondary"
                  aria-label="Keluar"
                  onClick={() => setLogoutConfirmationOpen(true)}
                >
                  Keluar
                </Button>
              )}
            </div>
          }
        />

        <main className="grid grid-cols-1 gap-6">
          {hasNoPermittedCompanies && (
            <div
              data-testid="no-permitted-companies-notice"
              className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground"
            >
              Role Anda belum memiliki akses ke perusahaan mana pun. Hubungi
              superadmin atau CHO Manajemen Role untuk mengatur akses
              perusahaan.
            </div>
          )}
          {!hasNoPermittedCompanies && selectedCompany && (
            <>
              <section aria-label="ERP Executive Modules">
                {!hasAnyPermittedModule ? (
                  <div
                    data-testid="no-permitted-modules-notice"
                    className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground"
                  >
                    Tidak ada modul atau menu yang dapat diakses oleh role Anda.
                    Hubungi superadmin atau CHO Manajemen User untuk mengatur hak
                    akses.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-5">
                    {canCfo && (
                      <CfoModuleCard
                        data={modulesMap.CFO}
                        isSelected={selectedModule?.code === 'CFO'}
                        onSelect={handleSelectModule}
                      />
                    )}
                    {canCho && (
                      <ChoModuleCard
                        data={modulesMap.CHO}
                        isSelected={selectedModule?.code === 'CHO'}
                        onSelect={handleSelectModule}
                      />
                    )}
                    {canCpo && (
                      <CpoModuleCard
                        data={modulesMap.CPO}
                        isSelected={selectedModule?.code === 'CPO'}
                        onSelect={handleSelectModule}
                      />
                    )}
                    {canCdo && (
                      <CdoModuleCard
                        data={modulesMap.CDO}
                        isSelected={selectedModule?.code === 'CDO'}
                        onSelect={handleSelectModule}
                      />
                    )}
                    {canCmo && (
                      <CmoModuleCard
                        data={modulesMap.CMO}
                        isSelected={selectedModule?.code === 'CMO'}
                        onSelect={handleSelectModule}
                      />
                    )}
                  </div>
                )}
              </section>

              {selectedModule?.code === 'CFO' && canCfo && (
                <section aria-label="CFO Module Navigation">
                  <CfoHorizontalMenu
                    items={allowedCfoItems}
                    selectedCode={selectedSubMenu?.code ?? null}
                    selectedChildCode={activeChildCode}
                    onSelect={handleSelectSubMenu}
                    onSelectChild={setSelectedChildSubMenu}
                  />
                </section>
              )}

              {selectedModule?.code === 'CHO' && canCho && (
                <section aria-label="CHO Module Navigation">
                  <ChoHorizontalMenu
                    items={allowedChoItems}
                    selectedCode={selectedSubMenu?.code ?? null}
                    selectedChildCode={activeChildCode}
                    onSelect={handleSelectSubMenu}
                    onSelectChild={setSelectedChildSubMenu}
                  />
                </section>
              )}

              {selectedModule?.code === 'CPO' && canCpo && (
                <section aria-label="CPO Module Navigation">
                  <CpoHorizontalMenu
                    items={allowedCpoItems}
                    selectedCode={selectedSubMenu?.code ?? null}
                    selectedChildCode={activeChildCode}
                    onSelect={handleSelectSubMenu}
                    onSelectChild={setSelectedChildSubMenu}
                  />
                </section>
              )}

              {selectedModule?.code === 'CMO' && canCmo && (
                <section
                  aria-label="CMO Module Navigation"
                  className="space-y-4"
                >
                  <CascadingHorizontalMenu
                    items={allowedCmoItems}
                    accent="cmo"
                    selectedCode={selectedSubMenu?.code ?? null}
                    selectedChildCode={activeChildCode}
                    ariaLabel="CMO Submenu"
                    testId="cmo-horizontal-menu"
                    onSelect={handleSelectSubMenu}
                    onSelectChild={setSelectedChildSubMenu}
                  />

                  {selectedSubMenu?.code === 'PAKET_USAHA' &&
                    canAccessMenuItem(CMO_SIMULATOR_MENU_ITEMS, 'PAKET_USAHA', currentUser) && (
                      <CmoPaketUsahaSimulatorPage
                        company={selectedCompany}
                        initialBrandName={null}
                        initialPaymentType="DP"
                      />
                    )}

                  {selectedSubMenu?.code === 'INPUT_REORDER' &&
                    canAccessMenuItem(CMO_SIMULATOR_MENU_ITEMS, 'INPUT_REORDER', currentUser) && (
                      <CmoInputReorderSimulatorPage
                        company={selectedCompany}
                      />
                    )}

                  {selectedSubMenu?.code === 'LIHAT_PETA_PERSEBARAN' &&
                    canAccessMenuItem(
                      CMO_SIMULATOR_MENU_ITEMS,
                      'LIHAT_PETA_PERSEBARAN',
                      currentUser
                    ) && (
                      <CmoLihatPetaPersebaranPage
                        companyOwnerId={selectedCompany?.id ?? null}
                      />
                    )}

                  {selectedSubMenu?.code === 'ANALISIS_POTENSI' &&
                    canAccessMenuItem(
                      CMO_SIMULATOR_MENU_ITEMS,
                      'ANALISIS_POTENSI',
                      currentUser
                    ) && <CmoAnalisisPotensiPage />}
                  {selectedSubMenu?.code === 'BATAS_WILAYAH' &&
                    canAccessMenuItem(
                      CMO_SIMULATOR_MENU_ITEMS,
                      'BATAS_WILAYAH',
                      currentUser
                    ) && <CmoBatasWilayahPage />}
                </section>
              )}

              <CompanyCrudModal
                isOpen={
                  activeChildCode === 'PERUSAHAAN' &&
                  canAccessMenuItem(CFO_MENU_ITEMS, 'PERUSAHAAN', currentUser)
                }
                companyResource={companyResource}
                onClose={() => setSelectedChildSubMenu(null)}
              />

              <CapitalCompanyCrudModal
                isOpen={
                  activeChildCode === 'DAFTAR_KAPITAL_PERUSAHAAN' &&
                  canAccessMenuItem(
                    CFO_MENU_ITEMS,
                    'DAFTAR_KAPITAL_PERUSAHAAN',
                    currentUser
                  )
                }
                onClose={() => setSelectedChildSubMenu(null)}
              />

              <CompanyBankAccountCrudModal
                isOpen={
                  selectedModule?.code === 'CFO' &&
                  selectedSubMenu?.code === 'MASTER_REKENING_PERUSAHAAN' &&
                  canAccessMenuItem(
                    CFO_MENU_ITEMS,
                    'MASTER_REKENING_PERUSAHAAN',
                    currentUser
                  )
                }
                company={selectedCompany}
                companies={allowedCompanies}
                onClose={() => setSelectedSubMenu(null)}
              />

              <ModalPerusahaanModal
                isOpen={
                  selectedModule?.code === 'CFO' &&
                  selectedSubMenu?.code === 'MODAL_PERUSAHAAN' &&
                  canAccessMenuItem(
                    CFO_MENU_ITEMS,
                    'MODAL_PERUSAHAAN',
                    currentUser
                  )
                }
                company={selectedCompany}
                onClose={() => setSelectedSubMenu(null)}
              />

              <MasterOperasionalCrudModal
                isOpen={
                  activeChildCode === 'MASTER_OPERASIONAL' &&
                  canAccessMenuItem(CFO_MENU_ITEMS, 'MASTER_OPERASIONAL', currentUser)
                }
                company={selectedCompany}
                companies={allowedCompanies}
                onClose={() => setSelectedChildSubMenu(null)}
              />

              <ViewOperasionalModal
                isOpen={
                  activeChildCode === 'VIEW_OPERASIONAL' &&
                  canAccessMenuItem(CFO_MENU_ITEMS, 'VIEW_OPERASIONAL', currentUser)
                }
                company={selectedCompany}
                onClose={() => setSelectedChildSubMenu(null)}
              />

              <ExpenseItemCrudModal
                isOpen={
                  activeChildCode === 'ITEM_OPERASIONAL' &&
                  canAccessMenuItem(CFO_MENU_ITEMS, 'ITEM_OPERASIONAL', currentUser)
                }
                company={selectedCompany}
                companies={allowedCompanies}
                onClose={() => setSelectedChildSubMenu(null)}
              />

              <CompanyAssetCrudModal
                isOpen={
                  activeChildCode === 'MASTER_ASET' &&
                  canAccessMenuItem(CFO_MENU_ITEMS, 'MASTER_ASET', currentUser)
                }
                company={selectedCompany}
                companies={allowedCompanies}
                onClose={() => setSelectedChildSubMenu(null)}
              />

              <ViewCompanyAssetModal
                isOpen={
                  activeChildCode === 'VIEW_ASET' &&
                  canAccessMenuItem(CFO_MENU_ITEMS, 'VIEW_ASET', currentUser)
                }
                company={selectedCompany}
                onClose={() => setSelectedChildSubMenu(null)}
              />

              <MasterKaryawanCrudModal
                isOpen={
                  activeChildCode === 'MASTER_KARYAWAN' &&
                  canAccessMenuItem(CHO_MENU_ITEMS, 'MASTER_KARYAWAN', currentUser)
                }
                onClose={() => setSelectedChildSubMenu(null)}
              />

              <InputKaryawanCrudModal
                isOpen={
                  activeChildCode === 'INPUT_KARYAWAN' &&
                  canAccessMenuItem(CHO_MENU_ITEMS, 'INPUT_KARYAWAN', currentUser)
                }
                company={selectedCompany}
                companies={allowedCompanies}
                onClose={() => setSelectedChildSubMenu(null)}
              />

              <ViewKaryawanModal
                isOpen={
                  activeChildCode === 'VIEW_KARYAWAN' &&
                  canAccessMenuItem(CHO_MENU_ITEMS, 'VIEW_KARYAWAN', currentUser)
                }
                company={selectedCompany}
                onClose={() => setSelectedChildSubMenu(null)}
              />

              <EmployeeTeamAssignmentModal
                isOpen={
                  activeChildCode === 'TIM_KARYAWAN' &&
                  canAccessMenuItem(CHO_MENU_ITEMS, 'TIM_KARYAWAN', currentUser)
                }
                company={selectedCompany}
                onClose={() => setSelectedChildSubMenu(null)}
              />

              <MasterPresensiCrudModal
                isOpen={
                  activeChildCode === 'MASTER_PRESENSI' &&
                  canAccessMenuItem(CHO_MENU_ITEMS, 'MASTER_PRESENSI', currentUser)
                }
                company={selectedCompany}
                companies={allowedCompanies}
                onClose={() => setSelectedChildSubMenu(null)}
              />

              <InputAbsensiCrudModal
                isOpen={
                  activeChildCode === 'INPUT_ABSENSI' &&
                  canAccessMenuItem(CHO_MENU_ITEMS, 'INPUT_ABSENSI', currentUser)
                }
                company={selectedCompany}
                companies={allowedCompanies}
                onClose={() => setSelectedChildSubMenu(null)}
              />

              <InputPayrollModal
                isOpen={
                  activeChildCode === 'INPUT_PAYROLL' &&
                  canAccessMenuItem(CHO_MENU_ITEMS, 'INPUT_PAYROLL', currentUser)
                }
                company={selectedCompany}
                companies={allowedCompanies}
                onClose={() => setSelectedChildSubMenu(null)}
              />

              <ManajemenUserCrudModal
                isOpen={
                  activeChildCode === 'KELOLA_USER' &&
                  canAccessMenuItem(CHO_MENU_ITEMS, 'KELOLA_USER', currentUser)
                }
                currentUser={currentUser}
                onClose={() => setSelectedChildSubMenu(null)}
              />

              <ManajemenRoleCrudModal
                isOpen={
                  activeChildCode === 'KELOLA_ROLE' &&
                  canAccessMenuItem(CHO_MENU_ITEMS, 'KELOLA_ROLE', currentUser)
                }
                onClose={() => setSelectedChildSubMenu(null)}
              />

              <ManajemenWilayahCrudModal
                isOpen={
                  selectedModule?.code === 'CHO' &&
                  selectedSubMenu?.code === 'MANAJEMEN_WILAYAH' &&
                  canAccessMenuItem(CHO_MENU_ITEMS, 'MANAJEMEN_WILAYAH', currentUser)
                }
                onClose={() => setSelectedSubMenu(null)}
              />

              <MasterPaketCrudModal
                isOpen={
                  activeChildCode === 'MASTER_PAKET' &&
                  canAccessMenuItem(CPO_MENU_ITEMS, 'MASTER_PAKET', currentUser)
                }
                company={selectedCompany}
                companies={allowedCompanies}
                onClose={() => setSelectedChildSubMenu(null)}
              />

              <ViewPaketAwalModal
                isOpen={
                  activeChildCode === 'VIEW_PAKET_AWAL' &&
                  canAccessMenuItem(CPO_MENU_ITEMS, 'VIEW_PAKET_AWAL', currentUser)
                }
                companies={allowedCompanies}
                onClose={() => setSelectedChildSubMenu(null)}
              />

              <MasterItemCrudModal
                isOpen={
                  activeChildCode === 'MASTER_ITEM' &&
                  canAccessMenuItem(CPO_MENU_ITEMS, 'MASTER_ITEM', currentUser)
                }
                company={selectedCompany}
                companies={allowedCompanies}
                onClose={() => setSelectedChildSubMenu(null)}
              />

              <InputEkspedisiCrudModal
                isOpen={
                  selectedModule?.code === 'CPO' &&
                  selectedSubMenu?.code === 'MASTER_EKSPEDISI' &&
                  canAccessMenuItem(CPO_MENU_ITEMS, 'MASTER_EKSPEDISI', currentUser)
                }
                company={selectedCompany}
                companies={allowedCompanies}
                onClose={() => setSelectedChildSubMenu(null)}
              />
            </>
          )}
        </main>
        <ConfirmDialog
          isOpen={logoutConfirmationOpen}
          title="Konfirmasi keluar"
          message="Anda yakin ingin keluar dari aplikasi? Perubahan yang belum disimpan dapat hilang."
          confirmLabel={logoutLoading ? 'Keluar...' : 'Ya, keluar'}
          cancelLabel="Batal"
          loading={logoutLoading}
          testId="logout-confirm-dialog"
          onConfirm={async () => {
            setLogoutLoading(true);
            try {
              await onLogout?.();
            } finally {
              setLogoutLoading(false);
              setLogoutConfirmationOpen(false);
            }
          }}
          onCancel={() => setLogoutConfirmationOpen(false)}
        />
      </div>
    </>
  );
};

export default DashboardFlowSimulator;
