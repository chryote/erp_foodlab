import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GripVertical, Pencil, Plus, Trash2, Users, X } from 'lucide-react';
import type {
  Company,
  Employee,
  EmployeeTeam,
  EmployeeTeamAssignment,
} from '@/api/client';
import {
  Badge,
  Button,
  ConfirmDialog,
  Modal,
  SummaryBanner,
  TextInput,
} from '@/components/ui';
import { useEmployeeTeamBoardResource } from '@/lib/choResources';
import { cn } from '@/lib/utils';

export interface EmployeeTeamAssignmentModalProps {
  isOpen: boolean;
  company: Company | null;
  onClose: () => void;
}

type DragPayload =
  | { kind: 'available'; employeeId: number }
  | { kind: 'assigned'; assignmentId: number; employeeId: number; fromTeamId: number };

type PendingTeamAction =
  | { type: 'create'; name: string }
  | { type: 'update'; id: number; name: string }
  | { type: 'delete'; team: EmployeeTeam };

const DRAG_DATA_MIME = 'application/x-erp-employee-team';

function readDragPayload(
  dataTransfer: DataTransfer | null | undefined,
  fallback: DragPayload | null
): DragPayload | null {
  if (dataTransfer) {
    try {
      const raw =
        dataTransfer.getData(DRAG_DATA_MIME) ||
        dataTransfer.getData('text/plain');
      if (raw) {
        const parsed = JSON.parse(raw) as DragPayload;
        if (parsed && typeof parsed === 'object' && 'kind' in parsed) {
          return parsed;
        }
      }
    } catch {
      // Fall back to in-memory drag payload when DataTransfer is empty/unavailable (e.g. jsdom).
    }
  }
  return fallback;
}

export const EmployeeTeamAssignmentModal: React.FC<
  EmployeeTeamAssignmentModalProps
> = ({ isOpen, company, onClose }) => {
  const {
    teams,
    assignments,
    employees,
    availableEmployees,
    loading,
    mutating,
    error,
    clearError,
    createTeam,
    updateTeam,
    removeTeam,
    assignEmployee,
    moveEmployee,
    unassignEmployee,
  } = useEmployeeTeamBoardResource(isOpen, company);

  const [teamName, setTeamName] = useState('');
  const [editingTeam, setEditingTeam] = useState<EmployeeTeam | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [pendingAction, setPendingAction] = useState<PendingTeamAction | null>(
    null
  );
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);
  const activeDragRef = useRef<DragPayload | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setTeamName('');
      setEditingTeam(null);
      setFormError(null);
      setEmployeeSearch('');
      setPendingAction(null);
      setDragOverTarget(null);
      activeDragRef.current = null;
      clearError();
    }
  }, [isOpen, clearError]);

  useEffect(() => {
    setTeamName('');
    setEditingTeam(null);
    setFormError(null);
    setEmployeeSearch('');
    setPendingAction(null);
    setDragOverTarget(null);
    activeDragRef.current = null;
  }, [company?.id]);

  const employeesById = useMemo(() => {
    const map = new Map<number, Employee>();
    for (const employee of employees) {
      map.set(Number(employee.id), employee);
    }
    return map;
  }, [employees]);

  const assignmentsByTeamId = useMemo(() => {
    const map = new Map<number, EmployeeTeamAssignment[]>();
    for (const assignment of assignments) {
      const teamId = Number(assignment.employee_team_id);
      const list = map.get(teamId) ?? [];
      list.push(assignment);
      map.set(teamId, list);
    }
    return map;
  }, [assignments]);

  const filteredAvailableEmployees = useMemo(() => {
    const q = employeeSearch.trim().toLowerCase();
    if (!q) {
      return availableEmployees;
    }
    return availableEmployees.filter((employee) => {
      const name = employee.name.toLowerCase();
      const position = (employee.employee_position?.name ?? '').toLowerCase();
      const code = (employee.employee_attendance_code ?? '').toLowerCase();
      return name.includes(q) || position.includes(q) || code.includes(q);
    });
  }, [availableEmployees, employeeSearch]);

  const handleSubmitTeamForm = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = teamName.trim().replace(/\s+/g, ' ');
    if (!normalized) {
      setFormError('Nama tim wajib diisi.');
      return;
    }
    if (!company) {
      setFormError('Pilih perusahaan aktif terlebih dahulu.');
      return;
    }

    setFormError(null);
    clearError();

    if (editingTeam) {
      setPendingAction({
        type: 'update',
        id: editingTeam.id,
        name: normalized,
      });
    } else {
      setPendingAction({
        type: 'create',
        name: normalized,
      });
    }
  };

  const handleStartEditTeam = (team: EmployeeTeam) => {
    setEditingTeam(team);
    setTeamName(team.name);
    setFormError(null);
    clearError();
  };

  const handleCancelEditTeam = () => {
    setEditingTeam(null);
    setTeamName('');
    setFormError(null);
  };

  const handleConfirmPendingAction = async () => {
    if (!pendingAction) {
      return;
    }

    if (pendingAction.type === 'create') {
      const created = await createTeam(pendingAction.name);
      if (created) {
        setTeamName('');
      }
    } else if (pendingAction.type === 'update') {
      const updated = await updateTeam(pendingAction.id, pendingAction.name);
      if (updated) {
        setEditingTeam(null);
        setTeamName('');
      }
    } else if (pendingAction.type === 'delete') {
      const deleted = await removeTeam(pendingAction.team.id);
      if (deleted && editingTeam?.id === pendingAction.team.id) {
        setEditingTeam(null);
        setTeamName('');
      }
    }

    setPendingAction(null);
  };

  const confirmDialogConfig = useMemo(() => {
    if (!pendingAction) {
      return { title: '', message: '', confirmLabel: 'Ya, lanjutkan' };
    }
    if (pendingAction.type === 'create') {
      return {
        title: 'Konfirmasi Tambah Tim',
        message: `Tambahkan tim "${pendingAction.name}" pada ${company?.name ?? 'perusahaan aktif'}?`,
        confirmLabel: 'Ya, tambah tim',
      };
    }
    if (pendingAction.type === 'update') {
      return {
        title: 'Konfirmasi Ubah Nama Tim',
        message: `Perbarui nama tim menjadi "${pendingAction.name}"?`,
        confirmLabel: 'Ya, perbarui',
      };
    }
    return {
      title: 'Konfirmasi Hapus Tim',
      message: `Hapus tim "${pendingAction.team.name}"? Seluruh karyawan pada tim ini akan kembali ke daftar tersedia.`,
      confirmLabel: 'Ya, hapus tim',
    };
  }, [company?.name, pendingAction]);

  const handleDragStart = (
    e: React.DragEvent,
    payload: DragPayload
  ) => {
    activeDragRef.current = payload;
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      const serialized = JSON.stringify(payload);
      try {
        e.dataTransfer.setData(DRAG_DATA_MIME, serialized);
        e.dataTransfer.setData('text/plain', serialized);
      } catch {
        // Ignore DataTransfer write failures in simulated test environments.
      }
    }
  };

  const handleDragEnd = () => {
    activeDragRef.current = null;
    setDragOverTarget(null);
  };

  const handleDropOnTeam = async (e: React.DragEvent, targetTeam: EmployeeTeam) => {
    e.preventDefault();
    setDragOverTarget(null);
    const payload = readDragPayload(e.dataTransfer, activeDragRef.current);
    activeDragRef.current = null;

    if (!payload || mutating) {
      return;
    }

    clearError();
    if (payload.kind === 'available') {
      await assignEmployee(targetTeam.id, payload.employeeId);
    } else if (
      payload.kind === 'assigned' &&
      payload.fromTeamId !== targetTeam.id
    ) {
      await moveEmployee(payload.assignmentId, targetTeam.id);
    }
  };

  const handleDropOnAvailable = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOverTarget(null);
    const payload = readDragPayload(e.dataTransfer, activeDragRef.current);
    activeDragRef.current = null;

    if (!payload || mutating || payload.kind !== 'assigned') {
      return;
    }

    clearError();
    await unassignEmployee(payload.assignmentId);
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        title="Tim Karyawan"
        subtitle={
          company
            ? `Kelola tim & penugasan karyawan ${company.name} dengan drag and drop`
            : 'Pilih perusahaan aktif untuk mengelola tim karyawan'
        }
        testId="employee-team-assignment-modal"
        maxWidthClass="max-w-[95vw] h-[92vh] max-h-[92vh]"
        bodyClassName="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden"
        onClose={onClose}
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="secondary"
              onClick={onClose}
              data-testid="employee-team-modal-close-btn"
            >
              Tutup
            </Button>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SummaryBanner
            label={`Tim Aktif (${company?.name ?? '-'})`}
            value={`${teams.length} Tim`}
            testId="employee-team-total-banner"
          />
          <SummaryBanner
            label="Karyawan Tersedia"
            value={`${availableEmployees.length} Personel`}
            testId="employee-team-available-banner"
          />
          <SummaryBanner
            label="Karyawan Ditugaskan"
            value={`${assignments.length} Personel`}
            testId="employee-team-assigned-banner"
          />
        </div>

        {(error || formError) && (
          <div
            role="alert"
            data-testid="employee-team-error-alert"
            className="rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
          >
            {formError ?? error}
          </div>
        )}

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
          {/* Left Panel: Available Employees on current active company */}
          <section
            aria-label="Karyawan Tersedia"
            data-testid="available-employees-dropzone"
            onDragOver={(e) => {
              e.preventDefault();
              if (activeDragRef.current?.kind === 'assigned') {
                setDragOverTarget('available');
              }
            }}
            onDragEnter={(e) => {
              e.preventDefault();
              if (activeDragRef.current?.kind === 'assigned') {
                setDragOverTarget('available');
              }
            }}
            onDragLeave={() => {
              setDragOverTarget((prev) => (prev === 'available' ? null : prev));
            }}
            onDrop={handleDropOnAvailable}
            className={cn(
              'flex min-h-0 flex-col rounded-xl border border-border bg-muted/30 p-3.5 transition-colors',
              dragOverTarget === 'available' &&
                'border-primary ring-2 ring-primary/40 bg-primary/5'
            )}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-semibold text-foreground">
                  Karyawan Tersedia
                </h3>
              </div>
              <Badge variant="neutral">{availableEmployees.length}</Badge>
            </div>

            <div className="mb-3">
              <TextInput
                id="available-employees-search"
                aria-label="Cari karyawan tersedia"
                placeholder="Cari nama atau jabatan..."
                value={employeeSearch}
                onChange={(e) => setEmployeeSearch(e.target.value)}
                data-testid="available-employees-search-input"
              />
            </div>

            <p className="mb-2 text-xs text-muted-foreground">
              Seret karyawan ke kartu tim di kanan untuk menugaskan, atau seret
              kembali ke sini untuk mengeluarkan dari tim.
            </p>

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
              {loading && employees.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  Memuat daftar karyawan...
                </div>
              ) : filteredAvailableEmployees.length === 0 ? (
                <div
                  data-testid="available-employees-empty"
                  className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground"
                >
                  {availableEmployees.length === 0
                    ? 'Semua karyawan pada perusahaan ini sudah tergabung dalam tim.'
                    : 'Tidak ada karyawan tersedia yang cocok dengan pencarian.'}
                </div>
              ) : (
                filteredAvailableEmployees.map((employee) => (
                  <div
                    key={employee.id}
                    draggable={!mutating}
                    onDragStart={(e) =>
                      handleDragStart(e, {
                        kind: 'available',
                        employeeId: employee.id,
                      })
                    }
                    onDragEnd={handleDragEnd}
                    data-testid={`available-employee-card-${employee.id}`}
                    className={cn(
                      'flex cursor-grab items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2.5 shadow-2xs transition hover:border-primary/60 active:cursor-grabbing',
                      mutating && 'opacity-60'
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <GripVertical className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {employee.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {employee.employee_position?.name ?? 'Tanpa Jabatan'}
                          {employee.employee_attendance_code
                            ? ` • ${employee.employee_attendance_code}`
                            : ''}
                        </p>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Right Panel: Team Name CRUD + Team Drop Zones */}
          <section
            aria-label="Daftar Tim"
            className="flex min-h-0 flex-col gap-4 overflow-hidden rounded-xl border border-border bg-card p-4"
          >
            <form
              onSubmit={handleSubmitTeamForm}
              data-testid="employee-team-form"
              className="flex flex-col gap-2 border-b border-border pb-4 sm:flex-row sm:items-end"
            >
              <div className="flex-1">
                <TextInput
                  id="employee-team-name-input"
                  label={editingTeam ? 'Ubah Nama Tim' : 'Nama Tim Baru'}
                  placeholder="Contoh: Tim Laboratorium Kimia"
                  value={teamName}
                  onChange={(e) => {
                    setTeamName(e.target.value);
                    if (formError) {
                      setFormError(null);
                    }
                  }}
                  data-testid="employee-team-name-input"
                />
              </div>
              <div className="flex items-center gap-2">
                {editingTeam && (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleCancelEditTeam}
                    data-testid="employee-team-cancel-edit-btn"
                  >
                    Batal
                  </Button>
                )}
                <Button
                  type="submit"
                  variant="primary"
                  disabled={loading || !company}
                  data-testid="employee-team-submit-btn"
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  {editingTeam ? 'Perbarui Tim' : 'Tambah Tim'}
                </Button>
              </div>
            </form>

            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              {teams.length === 0 ? (
                <div
                  data-testid="employee-teams-empty"
                  className="flex h-full min-h-[220px] items-center justify-center rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground"
                >
                  Belum ada tim pada perusahaan ini. Tambahkan nama tim baru di
                  atas lalu seret karyawan ke dalam tim.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {teams.map((team) => {
                    const teamAssignments =
                      assignmentsByTeamId.get(Number(team.id)) ?? [];
                    const targetKey = `team:${team.id}`;
                    const isDropHovered = dragOverTarget === targetKey;

                    return (
                      <div
                        key={team.id}
                        data-testid={`team-card-${team.id}`}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragOverTarget(targetKey);
                        }}
                        onDragEnter={(e) => {
                          e.preventDefault();
                          setDragOverTarget(targetKey);
                        }}
                        onDragLeave={() => {
                          setDragOverTarget((prev) =>
                            prev === targetKey ? null : prev
                          );
                        }}
                        onDrop={(e) => handleDropOnTeam(e, team)}
                        className={cn(
                          'flex min-h-[220px] flex-col rounded-xl border border-border bg-muted/20 p-3.5 transition-all',
                          isDropHovered &&
                            'border-primary ring-2 ring-primary/40 bg-primary/5'
                        )}
                      >
                        <div className="mb-3 flex items-start justify-between gap-2 border-b border-border pb-2.5">
                          <div className="min-w-0">
                            <h4 className="truncate text-sm font-semibold text-foreground">
                              {team.name}
                            </h4>
                            <div className="mt-1 flex items-center gap-1.5">
                              <Badge variant="ok">
                                {teamAssignments.length} Anggota
                              </Badge>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              className="h-8 w-8 p-0"
                              aria-label={`Ubah nama ${team.name}`}
                              data-testid={`edit-team-btn-${team.id}`}
                              onClick={() => handleStartEditTeam(team)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              className="h-8 w-8 p-0"
                              aria-label={`Hapus ${team.name}`}
                              data-testid={`delete-team-btn-${team.id}`}
                              onClick={() =>
                                setPendingAction({ type: 'delete', team })
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5 text-destructive" />
                            </Button>
                          </div>
                        </div>

                        <div className="flex-1 space-y-2">
                          {teamAssignments.length === 0 ? (
                            <div
                              data-testid={`team-empty-dropzone-${team.id}`}
                              className="flex h-full min-h-[110px] items-center justify-center rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground"
                            >
                              Seret karyawan ke tim ini
                            </div>
                          ) : (
                            teamAssignments.map((assignment) => {
                              const emp =
                                assignment.employee ??
                                employeesById.get(
                                  Number(assignment.employee_id)
                                ) ??
                                null;
                              const empName =
                                emp?.name ??
                                `Karyawan #${assignment.employee_id}`;
                              const empPosition =
                                emp?.employee_position?.name ?? 'Karyawan';

                              return (
                                <div
                                  key={assignment.id}
                                  draggable={!mutating}
                                  onDragStart={(e) =>
                                    handleDragStart(e, {
                                      kind: 'assigned',
                                      assignmentId: assignment.id,
                                      employeeId: assignment.employee_id,
                                      fromTeamId: team.id,
                                    })
                                  }
                                  onDragEnd={handleDragEnd}
                                  data-testid={`assigned-employee-card-${assignment.id}`}
                                  className="flex cursor-grab items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 shadow-2xs transition hover:border-primary/60 active:cursor-grabbing"
                                >
                                  <div className="flex min-w-0 items-center gap-2">
                                    <GripVertical className="h-4 w-4 shrink-0 text-muted-foreground" />
                                    <div className="min-w-0">
                                      <p className="truncate text-sm font-medium text-foreground">
                                        {empName}
                                      </p>
                                      <p className="truncate text-xs text-muted-foreground">
                                        {empPosition}
                                      </p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    aria-label={`Keluarkan ${empName} dari ${team.name}`}
                                    data-testid={`unassign-employee-btn-${assignment.id}`}
                                    disabled={mutating}
                                    onClick={() =>
                                      void unassignEmployee(assignment.id)
                                    }
                                    className="rounded p-1 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={isOpen && pendingAction !== null}
        title={confirmDialogConfig.title}
        message={confirmDialogConfig.message}
        confirmLabel={confirmDialogConfig.confirmLabel}
        cancelLabel="Batal"
        loading={mutating}
        testId="employee-team-confirm-dialog"
        onConfirm={handleConfirmPendingAction}
        onCancel={() => setPendingAction(null)}
      />
    </>
  );
};
