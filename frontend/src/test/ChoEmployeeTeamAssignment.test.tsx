import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import * as apiClient from '@/api/client';
import { clearActiveCompanyId } from '@/lib/activeCompanyStorage';
import { DEFAULT_CHO_ENUMS } from '@/lib/choResources';
import { DEFAULT_CDO_MODULE } from '@/modules/CDO/CdoModuleCard';
import { DEFAULT_CFO_MODULE } from '@/modules/CFO/CfoModuleCard';
import { DEFAULT_CHO_MODULE } from '@/modules/CHO/ChoModuleCard';
import { DEFAULT_CMO_MODULE } from '@/modules/CMO/CmoModuleCard';
import { DEFAULT_CPO_MODULE } from '@/modules/CPO/CpoModuleCard';

vi.mock('../api/client');

function renderFlowSimulator() {
  return render(
    <MemoryRouter initialEntries={['/dashboard-flow-simulator']}>
      <App />
    </MemoryRouter>
  );
}

describe('DashboardFlowSimulator CHO (SDM) Tim Karyawan drag-and-drop & Team CRUD', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    clearActiveCompanyId();
    window.localStorage.setItem('erp_foodlab.auth_token', 'test-token');
  });

  afterEach(() => {
    clearActiveCompanyId();
    window.localStorage.clear();
  });

  it('supports Team name CRUD and drag-and-drop employee assignment for the active company', async () => {
    vi.mocked(apiClient.fetchErpModules).mockResolvedValue({
      data: [
        DEFAULT_CFO_MODULE,
        DEFAULT_CHO_MODULE,
        DEFAULT_CPO_MODULE,
        DEFAULT_CDO_MODULE,
        DEFAULT_CMO_MODULE,
      ],
      meta: { count: 5 },
    });

    const companiesStore: apiClient.Company[] = [
      { id: 1, name: 'PT. Slaras Nusa Foodlab', series: 1 },
      { id: 2, name: 'PT. Pangan Nusantara', series: 1 },
    ];

    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: [...companiesStore],
      meta: { count: companiesStore.length },
    });
    vi.mocked(apiClient.syncActiveCompany).mockResolvedValue({
      data: companiesStore[0],
    });
    vi.mocked(apiClient.fetchChoEnums).mockResolvedValue({
      data: DEFAULT_CHO_ENUMS,
    });

    const employeesStore: apiClient.Employee[] = [
      {
        id: 101,
        company_id: 1,
        name: 'Nadia Putri',
        employee_attendance_code: 'NadiaAnalis101',
        employee_position: { id: 10, name: 'Analis Kimia' },
      },
      {
        id: 102,
        company_id: 1,
        name: 'Budi Santoso',
        employee_attendance_code: 'BudiQC102',
        employee_position: { id: 11, name: 'Staff QC' },
      },
      {
        id: 201,
        company_id: 2,
        name: 'Citra Beta',
        employee_attendance_code: 'Citra201',
        employee_position: { id: 12, name: 'Admin Beta' },
      },
    ];

    let activeCompanyId = 1;
    vi.mocked(apiClient.fetchActiveCompanyEmployees).mockImplementation(
      async () => ({
        data: employeesStore.filter((e) => e.company_id === activeCompanyId),
        meta: { count: 2 },
      })
    );

    let teamsStore: apiClient.EmployeeTeam[] = [
      {
        id: 11,
        company_id: 1,
        name: 'Tim Kimia',
      },
      {
        id: 21,
        company_id: 2,
        name: 'Tim Beta',
      },
    ];
    let assignmentsStore: apiClient.EmployeeTeamAssignment[] = [];
    let nextTeamId = 12;
    let nextAssignmentId = 301;

    vi.mocked(apiClient.fetchEmployeeTeams).mockImplementation(async (params) => {
      const targetCompanyId = params?.company_id ?? activeCompanyId;
      const filtered = teamsStore.filter(
        (team) => team.company_id === targetCompanyId
      );
      return { data: filtered, meta: { count: filtered.length } };
    });

    vi.mocked(apiClient.fetchEmployeeTeamAssignments).mockImplementation(
      async (params) => {
        const targetCompanyId = params?.company_id ?? activeCompanyId;
        const filtered = assignmentsStore.filter(
          (assignment) => assignment.company_id === targetCompanyId
        );
        return { data: filtered, meta: { count: filtered.length } };
      }
    );

    vi.mocked(apiClient.createEmployeeTeam).mockImplementation(
      async (payload) => {
        const created: apiClient.EmployeeTeam = {
          id: nextTeamId++,
          company_id: payload.company_id,
          name: payload.name,
        };
        teamsStore = [...teamsStore, created];
        return { data: created };
      }
    );

    vi.mocked(apiClient.updateEmployeeTeam).mockImplementation(
      async (id, payload) => {
        teamsStore = teamsStore.map((team) =>
          team.id === id
            ? { ...team, name: payload.name ?? team.name }
            : team
        );
        const updated = teamsStore.find((team) => team.id === id)!;
        assignmentsStore = assignmentsStore.map((a) =>
          a.employee_team_id === id ? { ...a, employee_team: updated } : a
        );
        return { data: updated };
      }
    );

    vi.mocked(apiClient.deleteEmployeeTeam).mockImplementation(async (id) => {
      teamsStore = teamsStore.filter((team) => team.id !== id);
      assignmentsStore = assignmentsStore.filter(
        (assignment) => assignment.employee_team_id !== id
      );
      return { message: 'Employee team deleted successfully.' };
    });

    vi.mocked(apiClient.createEmployeeTeamAssignment).mockImplementation(
      async (payload) => {
        const created: apiClient.EmployeeTeamAssignment = {
          id: nextAssignmentId++,
          company_id: payload.company_id,
          employee_team_id: payload.employee_team_id,
          employee_id: payload.employee_id,
          employee:
            employeesStore.find((e) => e.id === payload.employee_id) ?? null,
          employee_team:
            teamsStore.find((t) => t.id === payload.employee_team_id) ?? null,
        };
        assignmentsStore = [...assignmentsStore, created];
        return { data: created };
      }
    );

    vi.mocked(apiClient.updateEmployeeTeamAssignment).mockImplementation(
      async (id, payload) => {
        assignmentsStore = assignmentsStore.map((assignment) => {
          if (assignment.id !== id) {
            return assignment;
          }
          const nextTeamIdValue =
            payload.employee_team_id ?? assignment.employee_team_id;
          return {
            ...assignment,
            employee_team_id: nextTeamIdValue,
            employee_team:
              teamsStore.find((t) => t.id === nextTeamIdValue) ?? null,
          };
        });
        return {
          data: assignmentsStore.find((assignment) => assignment.id === id)!,
        };
      }
    );

    vi.mocked(apiClient.deleteEmployeeTeamAssignment).mockImplementation(
      async (id) => {
        assignmentsStore = assignmentsStore.filter(
          (assignment) => assignment.id !== id
        );
        return { message: 'Employee team assignment deleted successfully.' };
      }
    );

    renderFlowSimulator();

    // Select company 1, CHO module, Input SDM -> Tim Karyawan
    activeCompanyId = 1;
    fireEvent.click(
      await screen.findByTestId('company-tab-1', {}, { timeout: 5000 })
    );
    fireEvent.click(await screen.findByTestId('module-card-CHO'));
    fireEvent.click(
      await screen.findByTestId('horizontal-menu-card-INPUT_SDM')
    );
    fireEvent.click(
      await screen.findByTestId('horizontal-menu-card-TIM_KARYAWAN')
    );

    const modal = await screen.findByTestId('employee-team-assignment-modal');
    expect(modal).toBeInTheDocument();

    // Only Company 1 teams and employees appear
    expect(await within(modal).findByText('Tim Kimia')).toBeInTheDocument();
    expect(within(modal).queryByText('Tim Beta')).not.toBeInTheDocument();
    expect(
      within(modal).getByTestId('available-employee-card-101')
    ).toBeInTheDocument();
    expect(
      within(modal).getByTestId('available-employee-card-102')
    ).toBeInTheDocument();
    expect(
      within(modal).queryByTestId('available-employee-card-201')
    ).not.toBeInTheDocument();

    // 1. Create a new Team ("Tim Mikrobiologi") with ConfirmDialog
    fireEvent.change(
      within(modal).getByTestId('employee-team-name-input'),
      { target: { value: 'Tim Mikrobiologi' } }
    );
    fireEvent.click(within(modal).getByTestId('employee-team-submit-btn'));
    const createConfirm = await screen.findByTestId(
      'employee-team-confirm-dialog'
    );
    fireEvent.click(
      within(createConfirm).getByTestId('employee-team-confirm-dialog-confirm')
    );

    await waitFor(() => {
      expect(apiClient.createEmployeeTeam).toHaveBeenCalledWith({
        company_id: 1,
        name: 'Tim Mikrobiologi',
      });
    });
    expect(
      await within(modal).findByText('Tim Mikrobiologi')
    ).toBeInTheDocument();

    // 2. Rename "Tim Kimia" -> "Tim Kimia Pangan" with ConfirmDialog
    fireEvent.click(within(modal).getByTestId('edit-team-btn-11'));
    fireEvent.change(
      within(modal).getByTestId('employee-team-name-input'),
      { target: { value: 'Tim Kimia Pangan' } }
    );
    fireEvent.click(within(modal).getByTestId('employee-team-submit-btn'));
    const editConfirm = await screen.findByTestId(
      'employee-team-confirm-dialog'
    );
    fireEvent.click(
      within(editConfirm).getByTestId('employee-team-confirm-dialog-confirm')
    );

    await waitFor(() => {
      expect(apiClient.updateEmployeeTeam).toHaveBeenCalledWith(11, {
        name: 'Tim Kimia Pangan',
      });
    });
    expect(
      await within(modal).findByText('Tim Kimia Pangan')
    ).toBeInTheDocument();

    // 3. Drag available employee 101 ("Nadia Putri") -> Team 11 ("Tim Kimia Pangan")
    const emp101Card = within(modal).getByTestId(
      'available-employee-card-101'
    );
    const team11Card = within(modal).getByTestId('team-card-11');

    fireEvent.dragStart(emp101Card);
    fireEvent.dragOver(team11Card);
    fireEvent.drop(team11Card);

    await waitFor(() => {
      expect(apiClient.createEmployeeTeamAssignment).toHaveBeenCalledWith({
        company_id: 1,
        employee_team_id: 11,
        employee_id: 101,
      });
    });

    await waitFor(() => {
      expect(
        within(modal).queryByTestId('available-employee-card-101')
      ).not.toBeInTheDocument();
    });
    const assignedCard301 = await within(team11Card).findByTestId(
      'assigned-employee-card-301'
    );
    expect(assignedCard301).toHaveTextContent('Nadia Putri');

    // 4. Drag assigned employee 101 from Team 11 -> Team 12 ("Tim Mikrobiologi")
    const team12Card = within(modal).getByTestId('team-card-12');
    fireEvent.dragStart(assignedCard301);
    fireEvent.dragOver(team12Card);
    fireEvent.drop(team12Card);

    await waitFor(() => {
      expect(apiClient.updateEmployeeTeamAssignment).toHaveBeenCalledWith(301, {
        employee_team_id: 12,
      });
    });
    expect(
      await within(team12Card).findByTestId('assigned-employee-card-301')
    ).toHaveTextContent('Nadia Putri');

    // 5. Drag assigned employee 101 from Team 12 -> Available Employees dropzone to unassign
    const availableDropzone = within(modal).getByTestId(
      'available-employees-dropzone'
    );
    fireEvent.dragStart(
      within(team12Card).getByTestId('assigned-employee-card-301')
    );
    fireEvent.dragOver(availableDropzone);
    fireEvent.drop(availableDropzone);

    await waitFor(() => {
      expect(apiClient.deleteEmployeeTeamAssignment).toHaveBeenCalledWith(301);
    });
    expect(
      await within(modal).findByTestId('available-employee-card-101')
    ).toBeInTheDocument();

    // 6. Delete Team 12 ("Tim Mikrobiologi") with ConfirmDialog
    fireEvent.click(within(modal).getByTestId('delete-team-btn-12'));
    const deleteConfirm = await screen.findByTestId(
      'employee-team-confirm-dialog'
    );
    fireEvent.click(
      within(deleteConfirm).getByTestId('employee-team-confirm-dialog-confirm')
    );

    await waitFor(() => {
      expect(apiClient.deleteEmployeeTeam).toHaveBeenCalledWith(12);
    });
    await waitFor(() => {
      expect(within(modal).queryByTestId('team-card-12')).not.toBeInTheDocument();
    });
  });

  it('respects menu.cho.tim_karyawan RBAC permission in DashboardFlowSimulator', async () => {
    vi.mocked(apiClient.fetchErpModules).mockResolvedValue({
      data: [
        DEFAULT_CFO_MODULE,
        DEFAULT_CHO_MODULE,
        DEFAULT_CPO_MODULE,
        DEFAULT_CDO_MODULE,
        DEFAULT_CMO_MODULE,
      ],
      meta: { count: 5 },
    });
    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: [{ id: 1, name: 'PT. Slaras Nusa Foodlab', series: 1 }],
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 22,
        name: 'CHO Viewer',
        email: 'viewer@foodlab.test',
        roles: ['viewer'],
        permissions: ['menu.cho.view_karyawan'],
        is_superadmin: false,
      },
    });

    renderFlowSimulator();

    fireEvent.click(
      await screen.findByTestId('company-tab-1', {}, { timeout: 5000 })
    );
    fireEvent.click(await screen.findByTestId('module-card-CHO'));
    fireEvent.click(
      await screen.findByTestId('horizontal-menu-card-INPUT_SDM')
    );

    expect(
      screen.getByTestId('horizontal-menu-card-VIEW_KARYAWAN')
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('horizontal-menu-card-TIM_KARYAWAN')
    ).not.toBeInTheDocument();
  });
});
