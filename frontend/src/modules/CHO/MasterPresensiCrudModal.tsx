import React, { useEffect, useMemo, useState } from 'react';
import type {
  Company,
  EmployeeShift,
  EmployeeShiftAssignment,
  EmployeeShiftAssignmentPayload,
  EmployeeShiftPayload,
} from '@/api/client';
import { type CrudFieldConfig, CrudModal } from '@/components/ui';
import { useMasterPresensiCrudResource } from '@/lib/choResources';
import { cn } from '@/lib/utils';
import {
  useInfiniteEmployeeShiftAssignmentsQuery,
  useInfiniteEmployeeShiftsQuery,
  useInfiniteHolidaysQuery,
} from '@/lib/choResources';
import {
  createHolidayFields,
  getDefaultHolidayDate,
  HolidayToolbar,
  parseHolidayPayload,
} from '@/modules/CHO/holidayMaster';
import { useDebouncedSearch } from '@/lib/useDebouncedValue';
import { EmployeeCombobox } from '@/pages/menu/CHO/INPUT_PRESENSI/EmployeeCombobox';

export type MasterPresensiTabKey = 'shift' | 'assignment' | 'holiday';

export const MASTER_PRESENSI_TABS: Array<{
  key: MasterPresensiTabKey;
  label: string;
}> = [
  { key: 'shift', label: 'Master Shift' },
  { key: 'assignment', label: 'Penugasan Shift' },
  { key: 'holiday', label: 'Hari Libur' },
];

const SHIFT_STATUS_OPTIONS = [
  { value: 'active', label: 'Aktif' },
  { value: 'inactive', label: 'Tidak Aktif' },
];

const OVERNIGHT_OPTIONS = [
  { value: 'false', label: 'Tidak' },
  { value: 'true', label: 'Ya' },
];

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatShiftLabel(shift: EmployeeShift): string {
  const start = shift.start_time ? shift.start_time.slice(0, 5) : '--:--';
  const end = shift.end_time ? shift.end_time.slice(0, 5) : '--:--';
  return `${shift.name} (${start} - ${end})`;
}

export interface MasterPresensiCrudModalProps {
  isOpen: boolean;
  pageMode?: boolean;
  company: Company | null;
  companies?: Company[];
  onClose: () => void;
}

export const MasterPresensiCrudModal: React.FC<
  MasterPresensiCrudModalProps
> = ({ isOpen, pageMode = false, company, onClose }) => {
  const [activeTab, setActiveTab] = useState<MasterPresensiTabKey>('shift');
  const [holidayYear, setHolidayYear] = useState<number>(() =>
    new Date().getFullYear()
  );
  const [holidayMonth, setHolidayMonth] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search);
  const [sort, setSort] = useState<{
    key: string;
    direction: 'asc' | 'desc';
  } | null>({ key: 'start_time', direction: 'asc' });

  const {
    allShifts,
    allAssignments,
    allEmployees,
    allHolidays,
    loading,
    syncingHolidays,
    error,
    clearError,
    createShift,
    updateShift,
    removeShift,
    createAssignment,
    updateAssignment,
    removeAssignment,
    createHoliday,
    updateHoliday,
    removeHoliday,
    syncHolidaysByYear,
  } = useMasterPresensiCrudResource(isOpen, company, !pageMode);
  const shiftSort =
    activeTab === 'shift' ? (sort?.key ?? 'start_time') : 'start_time';
  const assignmentSort =
    activeTab === 'assignment'
      ? (sort?.key ?? 'effective_date')
      : 'effective_date';
  const holidaySort =
    activeTab === 'holiday' ? (sort?.key ?? 'holiday_date') : 'holiday_date';
  const shiftSortParam = `${sort?.direction === 'desc' ? '-' : ''}${shiftSort},-id`;
  const assignmentSortParam = `${sort?.direction === 'asc' ? '' : '-'}${assignmentSort},-id`;
  const holidaySortParam = `${sort?.direction === 'desc' ? '-' : ''}${holidaySort},id`;
  const shiftsQuery = useInfiniteEmployeeShiftsQuery(
    company?.id ?? null,
    shiftSortParam,
    debouncedSearch,
    pageMode
  );
  const assignmentsQuery = useInfiniteEmployeeShiftAssignmentsQuery(
    company?.id ?? null,
    assignmentSortParam,
    pageMode
  );
  const holidaysQuery = useInfiniteHolidaysQuery(
    holidayYear,
    holidayMonth,
    debouncedSearch,
    holidaySortParam,
    isOpen && pageMode && activeTab === 'holiday'
  );
  const shiftsForPage =
    shiftsQuery.data?.pages.flatMap((page) => page.data) ?? [];
  const assignmentsForPage =
    assignmentsQuery.data?.pages.flatMap((page) => page.data) ?? [];
  const holidaysForPage =
    holidaysQuery.data?.pages.flatMap((page) => page.data) ?? [];
  const filteredHolidays = useMemo(
    () =>
      allHolidays.filter(
        (holiday) =>
          Number(holiday.year) === holidayYear &&
          (holidayMonth === null || Number(holiday.month) === holidayMonth)
      ),
    [allHolidays, holidayYear, holidayMonth]
  );
  const shiftOptions = pageMode ? shiftsForPage : allShifts;
  const pageItems =
    activeTab === 'shift'
      ? shiftsForPage
      : activeTab === 'assignment'
        ? assignmentsForPage
        : holidaysForPage;
  const activeListQuery =
    activeTab === 'shift'
      ? shiftsQuery
      : activeTab === 'assignment'
        ? assignmentsQuery
        : holidaysQuery;

  useEffect(() => {
    if (!isOpen) {
      setActiveTab('shift');
      clearError();
    }
  }, [isOpen, clearError]);

  const defaultCompanyId = company ? String(company.id) : '';
  const todayDate = useMemo(() => getTodayDateString(), []);
  const defaultHolidayDate = useMemo(
    () => getDefaultHolidayDate(holidayYear, holidayMonth, todayDate),
    [holidayYear, holidayMonth, todayDate]
  );
  const holidayFields = useMemo(
    () => createHolidayFields(defaultHolidayDate),
    [defaultHolidayDate]
  );

  const shiftFields = useMemo<CrudFieldConfig<EmployeeShift>[]>(
    () => [
      {
        key: 'company_id',
        label: 'Perusahaan',
        defaultValue: defaultCompanyId,
        hideInForm: true,
        hideInTable: true,
      },
      {
        key: 'code',
        label: 'Kode Shift',
        sortable: true,
        optional: true,
        placeholder: 'Contoh: SHIFT-PAGI',
        renderValue: (row) => row.code || '-',
      },
      {
        key: 'name',
        label: 'Nama Shift',
        sortable: true,
        placeholder: 'Contoh: Shift Pagi',
      },
      {
        key: 'start_time',
        label: 'Jam Masuk',
        sortable: true,
        type: 'time',
        placeholder: '08:00',
        renderValue: (row) =>
          row.start_time ? row.start_time.slice(0, 5) : '-',
      },
      {
        key: 'end_time',
        label: 'Jam Pulang',
        type: 'time',
        placeholder: '17:00',
        renderValue: (row) => (row.end_time ? row.end_time.slice(0, 5) : '-'),
      },
      {
        key: 'break_minutes',
        label: 'Istirahat (Menit)',
        type: 'number',
        min: 0,
        step: 1,
        optional: true,
        defaultValue: '0',
        placeholder: 'Contoh: 60',
        renderValue: (row) => `${row.break_minutes ?? 0} menit`,
      },
      {
        key: 'grace_period_minutes',
        label: 'Toleransi (Menit)',
        type: 'number',
        min: 0,
        step: 1,
        optional: true,
        defaultValue: '0',
        placeholder: 'Contoh: 15',
        renderValue: (row) => `${row.grace_period_minutes ?? 0} menit`,
      },
      {
        key: 'is_overnight',
        label: 'Shift Lintas Hari',
        type: 'select',
        optional: true,
        defaultValue: 'false',
        options: OVERNIGHT_OPTIONS,
        renderValue: (row) => (row.is_overnight ? 'Ya' : 'Tidak'),
      },
      {
        key: 'status',
        label: 'Status Shift',
        type: 'select',
        optional: true,
        defaultValue: 'active',
        options: SHIFT_STATUS_OPTIONS,
        renderValue: (row) =>
          row.status === 'inactive' ? 'Tidak Aktif' : 'Aktif',
      },
      {
        key: 'description',
        label: 'Deskripsi',
        type: 'textarea',
        rows: 2,
        optional: true,
        hideInTable: true,
        placeholder: 'Contoh: Jam kerja reguler ',
      },
    ],
    [defaultCompanyId]
  );

  const assignmentFields = useMemo<
    CrudFieldConfig<EmployeeShiftAssignment>[]
  >(
    () => [
      {
        key: 'company_id',
        label: 'Perusahaan',
        defaultValue: defaultCompanyId,
        hideInForm: true,
        hideInTable: true,
      },
      {
        key: 'employee_id',
        label: 'Karyawan',
        type: 'select',
        placeholder: 'Pilih karyawan...',
        disabled: !company,
        options: [],
        renderControl: ({ id, value, disabled, editingItem, onChange }) => (
          <EmployeeCombobox
            id={id}
            companyId={company?.id ?? null}
            value={value}
            selectedLabel={
              editingItem?.employee?.name ??
              allEmployees.find((employee) => String(employee.id) === value)
                ?.name
            }
            disabled={disabled}
            onChange={onChange}
          />
        ),
        renderValue: (row) =>
          allEmployees.find((e) => e.id === Number(row.employee_id))?.name ??
          row.employee?.name ??
          String(row.employee_id),
      },
      {
        key: 'employee_shift_id',
        label: 'Shift Kerja',
        type: 'select',
        placeholder: 'Pilih shift kerja...',
        disabled: !company,
        options: () => {
          if (!company) return [];
          return shiftOptions
            .filter((s) => Number(s.company_id) === company.id)
            .map((s) => ({
              value: String(s.id),
              label: formatShiftLabel(s),
            }));
        },
        renderValue: (row) => {
          const matched =
            shiftOptions.find((s) => s.id === Number(row.employee_shift_id)) ??
            row.employee_shift;
          return matched
            ? formatShiftLabel(matched)
            : String(row.employee_shift_id);
        },
      },
      {
        key: 'effective_date',
        label: 'Tanggal Mulai',
        sortable: true,
        type: 'date',
        defaultValue: todayDate,
        renderValue: (row) =>
          row.effective_date ? row.effective_date.slice(0, 10) : '-',
      },
      {
        key: 'end_date',
        label: 'Tanggal Berakhir',
        sortable: true,
        type: 'date',
        optional: true,
        renderValue: (row) =>
          row.end_date ? row.end_date.slice(0, 10) : '-',
      },
      {
        key: 'notes',
        label: 'Catatan',
        type: 'textarea',
        rows: 2,
        optional: true,
        placeholder: 'Contoh: Penugasan shift reguler ',
        renderValue: (row) => row.notes || '-',
      },
    ],
    [
      allEmployees,
      shiftOptions,
      company,
      defaultCompanyId,
      todayDate,
    ]
  );

  const tabsBar = (
    <div
      role="tablist"
      aria-label="Master Presensi Tabs"
      data-testid="master-presensi-tabs"
      className="flex flex-wrap items-end gap-1 border-b border-border pl-1"
    >
      {MASTER_PRESENSI_TABS.map((tab) => {
        const isSelected = tab.key === activeTab;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={isSelected}
            data-testid={`master-presensi-tab-${tab.key}`}
            onClick={() => {
              clearError();
              setSort(
                tab.key === 'shift'
                  ? { key: 'start_time', direction: 'asc' }
                  : tab.key === 'assignment'
                    ? { key: 'effective_date', direction: 'desc' }
                    : { key: 'holiday_date', direction: 'asc' }
              );
              setActiveTab(tab.key);
            }}
            className={cn(
              'cursor-pointer rounded-t-lg border px-4 py-1.5 text-xs transition-colors',
              isSelected
                ? 'relative z-10 -mb-px border-border border-b-card bg-card font-bold text-primary shadow-2xs'
                : 'border-transparent bg-slate-200/60 font-medium text-muted-foreground hover:bg-slate-200 hover:text-foreground'
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );

  const commonCrudProps = {
    isOpen,
    pageMode,
    title: 'Master Presensi',
    subtitle: 'Kelola master shift kerja, penugasan shift, dan hari libur nasional',
    testId: 'master-presensi-crud-modal',
    tabs: tabsBar,
    layout: 'split' as const,
    labelPlacement: 'left' as const,
    modalSize: 'expanded' as const,
    pageSize: 10,
    loading: pageMode ? activeListQuery.isLoading || loading : loading,
    error:
      (pageMode ? activeListQuery.error : null) instanceof Error
        ? (activeListQuery.error as Error).message
        : error,
    displayItems: pageMode ? pageItems : undefined,
    hasMore: pageMode && Boolean(activeListQuery.hasNextPage),
    onLoadMore: pageMode
      ? () => {
          if (activeListQuery.hasNextPage && !activeListQuery.isFetchingNextPage) {
            void activeListQuery.fetchNextPage();
          }
        }
      : undefined,
    isLoadingMore: pageMode && activeListQuery.isFetchingNextPage,
    loadMoreError: activeListQuery.isFetchNextPageError
      ? 'Gagal memuat data berikutnya.'
      : null,
    onRetryLoadMore: pageMode
      ? () => {
          if (activeListQuery.isFetchNextPageError) {
            void activeListQuery.fetchNextPage();
          }
        }
      : undefined,
    sortKey:
      sort?.key ??
      (activeTab === 'shift'
        ? 'start_time'
        : activeTab === 'assignment'
          ? 'effective_date'
          : 'holiday_date'),
    sortDirection:
      sort?.direction ?? (activeTab === 'assignment' ? 'desc' : 'asc'),
    onSort: pageMode
      ? (key: string) => {
          if (
            ![
              'code',
              'name',
              'start_time',
              'effective_date',
              'end_date',
              'holiday_date',
              'source',
            ].includes(key)
          ) {
            return;
          }
          setSort((current) =>
            current?.key === key
              ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
              : { key, direction: 'asc' }
          );
        }
      : undefined,
    searchValue:
      pageMode && (activeTab === 'shift' || activeTab === 'holiday')
        ? search
        : undefined,
    onSearchChange:
      pageMode && (activeTab === 'shift' || activeTab === 'holiday')
        ? setSearch
        : undefined,
    onSearchSubmit:
      pageMode && (activeTab === 'shift' || activeTab === 'holiday')
        ? submitSearch
        : undefined,
    onClose,
  };

  const parseShiftPayload = (
    values: Record<string, string>
  ): EmployeeShiftPayload | null => {
    const companyId = company?.id;
    const code = (values.code ?? '').trim();
    const name = (values.name ?? '').trim();
    const startTime = (values.start_time ?? '').trim();
    const endTime = (values.end_time ?? '').trim();
    const breakMinutesRaw = (values.break_minutes ?? '').trim();
    const graceMinutesRaw = (values.grace_period_minutes ?? '').trim();
    const breakMinutes = breakMinutesRaw ? parseInt(breakMinutesRaw, 10) : 0;
    const gracePeriodMinutes = graceMinutesRaw
      ? parseInt(graceMinutesRaw, 10)
      : 0;
    const isOvernight = values.is_overnight === 'true';
    const status = values.status === 'inactive' ? 'inactive' : 'active';
    const description = (values.description ?? '').trim();

    if (
      companyId === undefined ||
      !Number.isFinite(companyId) ||
      !name ||
      !startTime ||
      !endTime
    ) {
      return null;
    }

    return {
      company_id: companyId,
      code: code || null,
      name,
      start_time: startTime,
      end_time: endTime,
      break_minutes: Number.isFinite(breakMinutes) ? breakMinutes : 0,
      grace_period_minutes: Number.isFinite(gracePeriodMinutes)
        ? gracePeriodMinutes
        : 0,
      is_overnight: isOvernight,
      status,
      description: description || null,
    };
  };

  const parseAssignmentPayload = (
    values: Record<string, string>
  ): EmployeeShiftAssignmentPayload | null => {
    const companyId = company?.id;
    const employeeId = parseInt(values.employee_id ?? '', 10);
    const shiftId = parseInt(values.employee_shift_id ?? '', 10);
    const effectiveDate = (values.effective_date ?? '').trim();
    const endDate = (values.end_date ?? '').trim();
    const notes = (values.notes ?? '').trim();

    if (
      companyId === undefined ||
      !Number.isFinite(companyId) ||
      !Number.isFinite(employeeId) ||
      !Number.isFinite(shiftId) ||
      !effectiveDate
    ) {
      return null;
    }

    return {
      company_id: companyId,
      employee_id: employeeId,
      employee_shift_id: shiftId,
      effective_date: effectiveDate,
      end_date: endDate || null,
      notes: notes || null,
    };
  };

  if (activeTab === 'holiday') {
    return (
      <CrudModal
        {...commonCrudProps}
        resetKey={`holiday-${holidayYear}-${holidayMonth ?? 'all'}`}
        fields={holidayFields}
        summary={
          <HolidayToolbar
            year={holidayYear}
            month={holidayMonth}
            syncing={syncingHolidays}
            onYearChange={setHolidayYear}
            onMonthChange={setHolidayMonth}
            onSync={syncHolidaysByYear}
          />
        }
        emptyMessage="Belum ada data hari libur untuk periode ini."
        items={filteredHolidays}
        displayItems={pageMode ? holidaysForPage : undefined}
        onCreate={async (values) => {
          const payload = parseHolidayPayload(values);
          if (payload) {
            await createHoliday(payload);
          }
        }}
        onUpdate={async (id, values) => {
          const payload = parseHolidayPayload(values);
          if (payload) {
            await updateHoliday(id, payload);
          }
        }}
        onDelete={async (id) => {
          await removeHoliday(id);
        }}
      />
    );
  }

  if (activeTab === 'assignment') {
    return (
      <CrudModal
        {...commonCrudProps}
        resetKey={`assignment-${company?.id ?? 0}`}
        fields={assignmentFields}
        emptyMessage="Belum ada data penugasan shift."
        items={allAssignments}
        displayItems={pageMode ? assignmentsForPage : undefined}
        onCreate={async (values) => {
          const payload = parseAssignmentPayload(values);
          if (payload) {
            await createAssignment(payload);
          }
        }}
        onUpdate={async (id, values) => {
          const payload = parseAssignmentPayload(values);
          if (payload) {
            await updateAssignment(id, payload);
          }
        }}
        onDelete={async (id) => {
          await removeAssignment(id);
        }}
      />
    );
  }

  return (
    <CrudModal
      {...commonCrudProps}
      resetKey={`shift-${company?.id ?? 0}`}
      fields={shiftFields}
      emptyMessage="Belum ada data shift kerja."
      items={allShifts}
      displayItems={pageMode ? shiftsForPage : undefined}
      onCreate={async (values) => {
        const payload = parseShiftPayload(values);
        if (payload) {
          await createShift(payload);
        }
      }}
      onUpdate={async (id, values) => {
        const payload = parseShiftPayload(values);
        if (payload) {
          await updateShift(id, payload);
        }
      }}
      onDelete={async (id) => {
        await removeShift(id);
      }}
    />
  );
};
