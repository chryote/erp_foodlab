import { useMemo, useState, type UIEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Eye, Search } from 'lucide-react';
import {
  type Company,
  type Employee,
  type EmployeeAttendance,
  type EmployeeShiftAssignment,
  type Holiday,
  fetchEmployeeAttendances,
  fetchEmployeeShiftAssignments,
  fetchHolidays,
} from '@/api/client';
import {
  Badge,
  Button,
  CardHeader,
  Modal,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui';
import { isAttendanceMissingClockOut } from '@/modules/CHO/shiftScheduleHelpers';
import {
  choQueryKeys,
  useInfiniteEmployeeAttendancesQuery,
  useInfiniteEmployeesQuery,
} from '@/lib/choResources';
import { useDebouncedSearch } from '@/lib/useDebouncedValue';
import { useMenuCompany } from '@/lib/useMenuCompany';

const ATTENDANCE_STATUSES = [
  {
    value: 'present',
    label: 'Tepat waktu',
    shortLabel: 'H',
    className:
      'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-300',
  },
  {
    value: 'late',
    label: 'Terlambat',
    shortLabel: 'TL',
    className: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-300',
  },
  {
    value: 'absent',
    label: 'Alpha',
    shortLabel: 'A',
    className: 'bg-rose-100 text-rose-800 dark:bg-rose-900 dark:text-rose-300',
  },
  {
    value: 'leave',
    label: 'Cuti',
    shortLabel: 'C',
    className: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300',
  },
  {
    value: 'sick',
    label: 'Sakit',
    shortLabel: 'S',
    className:
      'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300',
  },
  {
    value: 'overtime',
    label: 'Lembur',
    shortLabel: 'LM',
    className: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900 dark:text-cyan-300',
  },
  {
    value: 'holiday',
    label: 'Libur',
    shortLabel: 'L',
    className: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
  },
] as const;

const ATTENDANCE_STATUS_BY_VALUE = new Map<
  string,
  (typeof ATTENDANCE_STATUSES)[number]
>(
  ATTENDANCE_STATUSES.map((status) => [status.value, status])
);

function createDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatMonth(date: Date): string {
  return date.toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function resolveEmployeeWorkDaysForDate(
  employeeId: number | undefined,
  dateKey: string,
  assignmentsByEmployee: Map<number, EmployeeShiftAssignment[]>
): number[] {
  if (employeeId === undefined) {
    return [1, 2, 3, 4, 5, 6];
  }

  const list = assignmentsByEmployee.get(employeeId);
  if (!list || list.length === 0) {
    return [1, 2, 3, 4, 5, 6];
  }

  for (const assignment of list) {
    const start = assignment.effective_date.slice(0, 10);
    const end = assignment.end_date ? assignment.end_date.slice(0, 10) : null;
    if (start <= dateKey && (end === null || end >= dateKey)) {
      const workDays = assignment.employee_shift?.work_days;
      if (Array.isArray(workDays) && workDays.length > 0) {
        return workDays;
      }
      break;
    }
  }

  return [1, 2, 3, 4, 5, 6];
}

function getAttendanceStatus(
  attendance: EmployeeAttendance | undefined,
  date: Date,
  holidaysByDate: Map<string, Holiday>,
  workDays: number[] = [1, 2, 3, 4, 5, 6]
): (typeof ATTENDANCE_STATUSES)[number] | null {
  const dateKey = createDateKey(date);
  const isoDay = date.getDay() === 0 ? 7 : date.getDay();
  const isDefaultHoliday =
    !workDays.includes(isoDay) || holidaysByDate.has(dateKey);
  const statusValue =
    attendance?.status ?? (isDefaultHoliday ? 'holiday' : null);
  return statusValue
    ? (ATTENDANCE_STATUS_BY_VALUE.get(statusValue) ?? null)
    : null;
}

function formatClockTime(value?: string | null): string {
  if (!value) {
    return 'Belum tercatat';
  }
  const time = value.includes('T') ? value.split('T')[1] : value.slice(11);
  return time?.slice(0, 5) || 'Belum tercatat';
}

function getEmployeeInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toLocaleUpperCase())
    .join('');
}

function indexAttendances(
  attendances: EmployeeAttendance[]
): Map<string, EmployeeAttendance> {
  const indexed = new Map<string, EmployeeAttendance>();
  for (const attendance of attendances) {
    const key = `${attendance.employee_id}:${attendance.attendance_date.slice(0, 10)}`;
    if (!indexed.has(key)) {
      indexed.set(key, attendance);
    }
  }
  return indexed;
}

interface EmployeeMonthlyRecapModalProps {
  employee: Employee | null;
  company: Company;
  month: Date;
  dates: Date[];
  holidaysByDate: Map<string, Holiday>;
  assignmentsByEmployee: Map<number, EmployeeShiftAssignment[]>;
  onClose: () => void;
}

function EmployeeMonthlyRecapModal({
  employee,
  company,
  month,
  dates,
  holidaysByDate,
  assignmentsByEmployee,
  onClose,
}: EmployeeMonthlyRecapModalProps) {
  const dateStart = createDateKey(dates[0]);
  const dateEnd = createDateKey(dates[dates.length - 1]);
  const attendanceQuery = useQuery({
    queryKey: [
      ...choQueryKeys.employeeAttendances,
      'monthly-recap',
      company.id,
      employee?.id ?? null,
      dateStart,
      dateEnd,
    ],
    queryFn: () =>
      fetchEmployeeAttendances({
        company_id: company.id,
        employee_id: employee?.id,
        date_start: dateStart,
        date_end: dateEnd,
        per_page: 100,
        sort: '-attendance_date',
      }),
    enabled: Boolean(employee),
  });
  const records = attendanceQuery.data?.data ?? [];

  const indexedRecords = useMemo(() => indexAttendances(records), [records]);
  const counts = useMemo(() => {
    const statusCounts = new Map(
      ATTENDANCE_STATUSES.map((status) => [status.value, 0])
    );
    let unrecorded = 0;
    let missingClockOut = 0;

    for (const date of dates) {
      const attendance = employee
        ? indexedRecords.get(`${employee.id}:${createDateKey(date)}`)
        : undefined;
      if (isAttendanceMissingClockOut(attendance)) {
        missingClockOut += 1;
      }
      const dateKey = createDateKey(date);
      const workDays = resolveEmployeeWorkDaysForDate(
        employee?.id,
        dateKey,
        assignmentsByEmployee
      );
      const status = getAttendanceStatus(
        attendance,
        date,
        holidaysByDate,
        workDays
      );
      if (status) {
        statusCounts.set(status.value, (statusCounts.get(status.value) ?? 0) + 1);
      } else {
        unrecorded += 1;
      }
    }

    return {
      statuses: ATTENDANCE_STATUSES.map((status) => ({
        ...status,
        count: statusCounts.get(status.value) ?? 0,
      })),
      unrecorded,
      missingClockOut,
    };
  }, [assignmentsByEmployee, dates, employee, holidaysByDate, indexedRecords]);
  const isComplete =
    Boolean(employee) && !attendanceQuery.isLoading;

  return (
    <Modal
      isOpen={employee !== null}
      title={employee?.name ?? ''}
      subtitle={
        employee
          ? `${company.name} • ${formatMonth(month)}`
          : undefined
      }
      testId="presensi-monthly-recap-modal"
      maxWidthClass="max-w-3xl"
      onClose={onClose}
    >
      {attendanceQuery.error ? (
        <div className="flex items-center justify-between gap-3">
          <p role="alert" className="text-sm text-destructive">
            {attendanceQuery.error instanceof Error
              ? attendanceQuery.error.message
              : 'Gagal memuat rekap presensi.'}
          </p>
          <Button
            type="button"
            variant="secondary"
            disabled={attendanceQuery.isFetching}
            onClick={() => void attendanceQuery.refetch()}
          >
            Coba lagi
          </Button>
        </div>
      ) : !isComplete ? (
        <p
          className="py-8 text-center text-sm text-muted-foreground"
          data-testid="presensi-recap-loading"
        >
          Memuat seluruh data presensi bulan ini...
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {counts.statuses.map((status) => (
            <div
              key={status.value}
              className="rounded-lg border border-border bg-background p-3"
            >
              <span
                className={`inline-flex rounded px-2 py-1 text-xs font-medium ${status.className}`}
              >
                {status.label}
              </span>
              <p
                className="mt-2 text-2xl font-semibold text-foreground"
                data-testid={`presensi-summary-count-${status.value}`}
              >
                {status.count}
              </p>
              <p className="text-xs text-muted-foreground">hari</p>
            </div>
          ))}
          <div className="rounded-lg border border-border bg-background p-3">
            <span className="inline-flex rounded bg-amber-100 px-2 py-1 text-xs font-medium text-amber-800 dark:bg-amber-900 dark:text-amber-300">
              Tidak Absen Pulang
            </span>
            <p
              className="mt-2 text-2xl font-semibold text-foreground"
              data-testid="presensi-summary-count-missing-clock-out"
            >
              {counts.missingClockOut}
            </p>
            <p className="text-xs text-muted-foreground">hari</p>
          </div>
          <div className="rounded-lg border border-border bg-background p-3">
            <span className="inline-flex rounded bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
              Belum diisi
            </span>
            <p
              className="mt-2 text-2xl font-semibold text-foreground"
              data-testid="presensi-summary-count-unrecorded"
            >
              {counts.unrecorded}
            </p>
            <p className="text-xs text-muted-foreground">hari</p>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function ChoLihatPresensiPage() {
  const { company, loading: companyLoading, error: companyError } =
    useMenuCompany();
  const [search, setSearch] = useState('');
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search);
  const [currentMonth, setCurrentMonth] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });
  const [isEmployeeColumnCollapsed, setIsEmployeeColumnCollapsed] =
    useState(false);
  const [floatingEmployeeId, setFloatingEmployeeId] = useState<number | null>(
    null
  );
  const [recapEmployee, setRecapEmployee] = useState<Employee | null>(null);
  const [selectedDay, setSelectedDay] = useState<{
    employee: Employee;
    date: Date;
    attendance: EmployeeAttendance | undefined;
    status: (typeof ATTENDANCE_STATUSES)[number] | null;
  } | null>(null);
  const employeesQuery = useInfiniteEmployeesQuery(
    company?.id ?? null,
    debouncedSearch,
    'name,id',
    Boolean(company)
  );
  const currentYear = currentMonth.getFullYear();
  const currentMonthNumber = currentMonth.getMonth() + 1;
  const dateStart = createDateKey(currentMonth);
  const dateEnd = createDateKey(
    new Date(currentYear, currentMonthNumber, 0)
  );
  const attendanceQuery = useInfiniteEmployeeAttendancesQuery(
    company?.id ?? null,
    '-attendance_date,employee_id',
    Boolean(company),
    undefined,
    dateStart,
    dateEnd
  );
  const holidaysQuery = useQuery<Holiday[]>({
    queryKey: [
      ...choQueryKeys.holidays,
      'monthly',
      currentYear,
      currentMonthNumber,
    ],
    queryFn: async () => {
      const res = await fetchHolidays({
        year: currentYear,
        month: currentMonthNumber,
      });
      return res?.data ?? [];
    },
    enabled: Boolean(company),
  });
  const holidaysByDate = useMemo(() => {
    const map = new Map<string, Holiday>();
    for (const holiday of holidaysQuery.data ?? []) {
      map.set(holiday.holiday_date.slice(0, 10), holiday);
    }
    return map;
  }, [holidaysQuery.data]);
  const shiftAssignmentsQuery = useQuery<EmployeeShiftAssignment[]>({
    queryKey: [
      ...choQueryKeys.employeeShiftAssignments,
      'company',
      company?.id ?? null,
    ],
    queryFn: async () => {
      const res = await fetchEmployeeShiftAssignments({
        company_id: company?.id,
        include: 'employeeShift',
        sort: '-effective_date,-created_at',
      });
      return res?.data ?? [];
    },
    enabled: Boolean(company),
  });
  const assignmentsByEmployee = useMemo(() => {
    const map = new Map<number, EmployeeShiftAssignment[]>();
    for (const assignment of shiftAssignmentsQuery.data ?? []) {
      const existing = map.get(assignment.employee_id) ?? [];
      existing.push(assignment);
      map.set(assignment.employee_id, existing);
    }
    return map;
  }, [shiftAssignmentsQuery.data]);

  const employees = useMemo(
    () =>
      employeesQuery.data?.pages
        .flatMap((page) => page.data)
        .filter(
          (employee) =>
            employee.company_id === company?.id && !employee.deleted_at
        ) ?? [],
    [company?.id, employeesQuery.data]
  );
  const attendances = useMemo(
    () =>
      attendanceQuery.data?.pages
        .flatMap((page) => page.data)
        .filter((attendance) => attendance.company_id === company?.id) ?? [],
    [attendanceQuery.data, company?.id]
  );
  const attendanceByEmployeeAndDate = useMemo(
    () => indexAttendances(attendances),
    [attendances]
  );
  const dates = useMemo(() => {
    const daysInMonth = new Date(
      currentMonth.getFullYear(),
      currentMonth.getMonth() + 1,
      0
    ).getDate();
    return Array.from({ length: daysInMonth }, (_, index) =>
      new Date(
        currentMonth.getFullYear(),
        currentMonth.getMonth(),
        index + 1
      )
    );
  }, [currentMonth]);
  const queryError = employeesQuery.error ?? attendanceQuery.error;
  const initialLoading =
    employeesQuery.isLoading || attendanceQuery.isLoading;

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const element = event.currentTarget;
    if (element.scrollHeight - element.scrollTop - element.clientHeight > 120) {
      return;
    }

    if (employeesQuery.hasNextPage && !employeesQuery.isFetchingNextPage) {
      void employeesQuery.fetchNextPage();
    }
    if (
      attendanceQuery.hasNextPage &&
      !attendanceQuery.isFetchingNextPage
    ) {
      void attendanceQuery.fetchNextPage();
    }
  };

  if (companyLoading) {
    return (
      <>
        <CardHeader eyebrow="CHO / Kelola presensi" title="Presensi Karyawan" />
        <p className="py-8 text-center text-sm text-muted-foreground">
          Memuat data perusahaan...
        </p>
      </>
    );
  }

  if (companyError) {
    return (
      <>
        <CardHeader eyebrow="CHO / Kelola presensi" title="Presensi Karyawan" />
        <p role="alert" className="text-sm text-destructive">
          {companyError}
        </p>
      </>
    );
  }

  if (!company) {
    return (
      <>
        <CardHeader eyebrow="CHO / Kelola presensi" title="Presensi Karyawan" />
        <p className="py-8 text-center text-sm text-muted-foreground">
          Pilih perusahaan terlebih dahulu.
        </p>
      </>
    );
  }

  return (
    <section className="space-y-4" data-testid="cho-presensi-view">
      <CardHeader eyebrow="CHO / Kelola presensi" title="Presensi Karyawan" />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <form
          className="relative w-full max-w-sm"
          onSubmit={(event) => {
            event.preventDefault();
            submitSearch();
          }}
        >
          <Search
            aria-hidden="true"
            className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            placeholder="Cari nama karyawan..."
            aria-label="Cari nama karyawan"
            data-testid="presensi-employee-search"
            className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </form>

        <div className="flex items-center justify-between gap-2 sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            className="size-9 p-0"
            aria-label="Bulan sebelumnya"
            data-testid="presensi-previous-month"
            onClick={() =>
              setCurrentMonth(
                (month) =>
                  new Date(month.getFullYear(), month.getMonth() - 1, 1)
              )
            }
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
          </Button>
          <span
            className="min-w-36 text-center text-sm font-semibold capitalize text-foreground"
            data-testid="presensi-current-month"
          >
            {formatMonth(currentMonth)}
          </span>
          <Button
            type="button"
            variant="secondary"
            className="size-9 p-0"
            aria-label="Bulan berikutnya"
            data-testid="presensi-next-month"
            onClick={() =>
              setCurrentMonth(
                (month) =>
                  new Date(month.getFullYear(), month.getMonth() + 1, 1)
              )
            }
          >
            <ChevronRight aria-hidden="true" className="size-4" />
          </Button>
        </div>
      </div>

      <ul
        aria-label="Keterangan status presensi"
        className="flex flex-wrap gap-x-5 gap-y-2"
      >
        {ATTENDANCE_STATUSES.map((status) => {
          const backgroundClasses = status.className
            .split(' ')
            .filter((className) => className.includes('bg-'))
            .join(' ');

          return (
            <li
              key={status.value}
              className="flex items-center gap-2 text-xs text-muted-foreground"
            >
              <span
                aria-hidden="true"
                className={`size-2.5 rounded-sm ${backgroundClasses}`}
              />
              {status.label} ({status.shortLabel})
            </li>
          );
        })}
        <li className="flex items-center gap-2 text-xs text-muted-foreground">
          <span
            aria-hidden="true"
            className="size-2.5 rounded-full bg-amber-500"
          />
          Tidak Absen Pulang
        </li>
      </ul>

      {queryError && (
        <p role="alert" className="text-sm text-destructive">
          {queryError instanceof Error
            ? queryError.message
            : 'Gagal memuat data presensi.'}
        </p>
      )}

      <div
        data-testid="presensi-calendar-scroll"
        className="w-full max-h-[calc(100dvh-20rem)] min-h-[24rem] overflow-auto rounded-xl border border-border bg-background"
        onScroll={handleScroll}
      >
        <table className="w-full min-w-max border-collapse text-[11px] lg:table-fixed lg:min-w-0 xl:text-xs">
          <thead className="sticky top-0 z-30 bg-muted/80 backdrop-blur">
            <tr>
              <th
                scope="col"
                className={`sticky left-0 z-40 border-b border-r border-border bg-muted py-3 text-left font-semibold text-foreground ${
                  isEmployeeColumnCollapsed
                    ? 'w-12 min-w-12 max-w-12 px-1 xl:w-40 xl:min-w-40 xl:max-w-40 xl:px-3'
                    : 'w-[120px] min-w-[120px] max-w-[120px] px-2 xl:w-40 xl:min-w-40 xl:max-w-40 xl:px-3'
                }`}
              >
                <div
                  className={`flex items-center gap-1 ${
                    isEmployeeColumnCollapsed
                      ? 'justify-center xl:justify-between'
                      : 'justify-between'
                  }`}
                >
                  <span
                    className={
                      isEmployeeColumnCollapsed ? 'hidden xl:inline' : ''
                    }
                  >
                    Karyawan
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    className="size-7 shrink-0 p-0 xl:hidden"
                    aria-label={
                      isEmployeeColumnCollapsed
                        ? 'Perluas kolom karyawan'
                        : 'Ciutkan kolom karyawan'
                    }
                    aria-expanded={!isEmployeeColumnCollapsed}
                    data-testid="presensi-toggle-employee-column"
                    onClick={() => {
                      setIsEmployeeColumnCollapsed((collapsed) => !collapsed);
                      setFloatingEmployeeId(null);
                    }}
                  >
                    {isEmployeeColumnCollapsed ? (
                      <ChevronRight aria-hidden="true" className="size-4" />
                    ) : (
                      <ChevronLeft aria-hidden="true" className="size-4" />
                    )}
                  </Button>
                </div>
              </th>
              <TooltipProvider>
                {dates.map((date) => (
                  <th
                    key={createDateKey(date)}
                    data-testid={`presensi-day-header-${date.getDate()}`}
                    scope="col"
                    className="w-7 min-w-7 border-b border-r border-border px-0 py-0 text-center font-medium text-muted-foreground lg:w-auto lg:min-w-0"
                  >
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span
                          tabIndex={0}
                          className="block font-semibold text-foreground"
                        >
                          {String(date.getDate()).padStart(2, '0')}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>
                        {date.toLocaleDateString('id-ID', {
                          weekday: 'long',
                        })}
                      </TooltipContent>
                    </Tooltip>
                  </th>
                ))}
              </TooltipProvider>
              <th
                scope="col"
                data-testid="presensi-action-column-header"
                className="sticky right-0 z-50 w-16 min-w-16 border-b border-l border-border bg-muted px-2 py-2 text-center font-semibold text-foreground lg:w-8 lg:min-w-8 lg:max-w-8 lg:px-0"
              >
                Aksi
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {initialLoading && employees.length === 0 && (
              <tr>
                <td
                  colSpan={dates.length + 2}
                  className="px-4 py-12 text-center text-sm text-muted-foreground"
                >
                  Memuat data presensi...
                </td>
              </tr>
            )}
            {employees.map((employee) => (
              <tr
                key={employee.id}
                data-testid={`presensi-employee-row-${employee.id}`}
                className="hover:bg-muted/20"
              >
                <th
                  scope="row"
                  className={`sticky left-0 z-10 border-r border-border bg-background py-2 text-left ${
                    isEmployeeColumnCollapsed
                      ? 'w-12 min-w-12 max-w-12 px-1 xl:w-40 xl:min-w-40 xl:max-w-40 xl:px-3'
                      : 'w-[120px] min-w-[120px] max-w-[120px] px-2 xl:w-40 xl:min-w-40 xl:max-w-40 xl:px-3'
                  }`}
                >
                  <div className="relative flex min-h-8 items-center">
                    <div
                      className={`min-w-0 w-full ${
                        isEmployeeColumnCollapsed ? 'hidden xl:block' : ''
                      }`}
                    >
                      <span
                        className="block w-full truncate font-semibold text-foreground"
                        data-testid={`presensi-employee-name-${employee.id}`}
                      >
                        {employee.name}
                      </span>
                    </div>
                    {isEmployeeColumnCollapsed && (
                      <>
                        <button
                          type="button"
                          aria-label={`Tampilkan nama ${employee.name}`}
                          aria-expanded={floatingEmployeeId === employee.id}
                          title={employee.name}
                          data-testid={`presensi-employee-initials-${employee.id}`}
                          className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring xl:hidden"
                          onClick={() =>
                            setFloatingEmployeeId((currentId) =>
                              currentId === employee.id ? null : employee.id
                            )
                          }
                        >
                          {getEmployeeInitials(employee.name)}
                        </button>
                        {floatingEmployeeId === employee.id && (
                          <span
                            id={`presensi-floating-employee-name-${employee.id}`}
                            role="tooltip"
                            data-testid={`presensi-floating-employee-name-${employee.id}`}
                            className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 -translate-y-1/2 whitespace-nowrap rounded-md border border-border bg-popover px-3 py-2 font-semibold text-popover-foreground shadow-lg"
                          >
                            {employee.name}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </th>
                {dates.map((date) => {
                  const dateKey = createDateKey(date);
                  const attendance = attendanceByEmployeeAndDate.get(
                    `${employee.id}:${dateKey}`
                  );
                  const workDays = resolveEmployeeWorkDaysForDate(
                    employee.id,
                    dateKey,
                    assignmentsByEmployee
                  );
                  const status = getAttendanceStatus(
                    attendance,
                    date,
                    holidaysByDate,
                    workDays
                  );
                  const missingClockOut = isAttendanceMissingClockOut(attendance);

                  return (
                    <td
                      key={dateKey}
                      className="h-8 border-r border-border/70 p-0 text-center"
                    >
                      <button
                        type="button"
                        aria-label={`Detail presensi ${employee.name}, ${formatDate(date)}${
                          status ? `, ${status.label}` : ''
                        }${missingClockOut ? ', Tidak Absen Pulang' : ''}`}
                        data-testid={`presensi-day-cell-${employee.id}-${date.getDate()}`}
                        data-status={status?.value}
                        className="relative flex h-full min-h-8 w-full items-center justify-center rounded-sm p-0 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={() => {
                          setFloatingEmployeeId(null);
                          setSelectedDay({
                            employee,
                            date,
                            attendance,
                            status,
                          });
                        }}
                      >
                        {status ? (
                          <span
                            data-testid={`presensi-status-${employee.id}-${date.getDate()}`}
                            aria-label={status.label}
                            title={
                              missingClockOut
                                ? `${status.label} (Tidak Absen Pulang)`
                                : status.label
                            }
                            className={`flex h-full min-h-full w-full items-center justify-center rounded px-0 py-0 font-medium ${status.className}`}
                          >
                            {status.shortLabel}
                          </span>
                        ) : (
                          <span className="flex h-full min-h-full w-full items-center justify-center text-muted-foreground/50 dark:text-slate-300">
                            —
                          </span>
                        )}
                        {missingClockOut && (
                          <span
                            aria-hidden="true"
                            data-testid={`presensi-missing-clock-out-${employee.id}-${date.getDate()}`}
                            className="pointer-events-none absolute right-0.5 top-0.5 size-1.5 rounded-full bg-amber-500 ring-1 ring-background"
                          />
                        )}
                      </button>
                    </td>
                  );
                })}
                <td
                  data-testid={`presensi-action-cell-${employee.id}`}
                  className="sticky right-0 z-20 border-l border-border bg-background px-2 py-1 text-center lg:w-8 lg:min-w-8 lg:max-w-8 lg:p-0"
                >
                  <Button
                    type="button"
                    variant="ghost"
                    className="size-8 p-0 lg:size-6"
                    aria-label={`Rekap presensi ${employee.name}`}
                    data-testid={`presensi-recap-button-${employee.id}`}
                    onClick={() => {
                      setFloatingEmployeeId(null);
                      setRecapEmployee(employee);
                    }}
                  >
                    <Eye aria-hidden="true" className="size-4" />
                  </Button>
                </td>
              </tr>
            ))}
            {employees.length === 0 && !employeesQuery.isLoading && (
              <tr>
                <td
                  colSpan={dates.length + 2}
                  className="px-4 py-12 text-center text-sm text-muted-foreground"
                >
                  {debouncedSearch
                    ? 'Tidak ada karyawan yang cocok dengan pencarian.'
                    : 'Belum ada data karyawan untuk perusahaan ini.'}
                </td>
              </tr>
            )}
            {(employeesQuery.isFetchingNextPage ||
              attendanceQuery.isFetchingNextPage) && (
              <tr data-testid="presensi-load-more">
                <td
                  colSpan={dates.length + 2}
                  className="px-4 py-3 text-center text-xs text-muted-foreground"
                >
                  Memuat data berikutnya...
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {(employeesQuery.isFetchNextPageError ||
        attendanceQuery.isFetchNextPageError) && (
        <div className="flex items-center justify-between gap-3 text-sm text-destructive">
          <span>Gagal memuat data berikutnya.</span>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              if (employeesQuery.isFetchNextPageError) {
                void employeesQuery.fetchNextPage();
              }
              if (attendanceQuery.isFetchNextPageError) {
                void attendanceQuery.fetchNextPage();
              }
            }}
          >
            Coba lagi
          </Button>
        </div>
      )}

      <EmployeeMonthlyRecapModal
        employee={recapEmployee}
        company={company}
        month={currentMonth}
        dates={dates}
        holidaysByDate={holidaysByDate}
        assignmentsByEmployee={assignmentsByEmployee}
        onClose={() => setRecapEmployee(null)}
      />

      <Modal
        isOpen={selectedDay !== null}
        title={selectedDay?.employee.name ?? ''}
        subtitle={
          selectedDay ? formatDate(selectedDay.date) : undefined
        }
        testId="presensi-day-detail-modal"
        maxWidthClass="max-w-xl"
        onClose={() => setSelectedDay(null)}
      >
        {selectedDay && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Status</p>
                <p className="font-medium text-foreground">
                  {selectedDay.status?.label ??
                    selectedDay.attendance?.status ??
                    'Belum ada data'}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Shift</p>
                <p className="font-medium text-foreground">
                  {selectedDay.attendance?.employee_shift?.name ??
                    'Belum tercatat'}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Jam Masuk</p>
                <p className="font-medium text-foreground">
                  {formatClockTime(selectedDay.attendance?.clock_in_at)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Jam Pulang</p>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-foreground">
                    {formatClockTime(selectedDay.attendance?.clock_out_at)}
                  </p>
                  {isAttendanceMissingClockOut(selectedDay.attendance) && (
                    <Badge
                      variant="warn"
                      data-testid="presensi-day-missing-clock-out"
                    >
                      Tidak Absen Pulang
                    </Badge>
                  )}
                </div>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Terlambat</p>
                <p className="font-medium text-foreground">
                  {selectedDay.attendance
                    ? `${selectedDay.attendance.late_minutes} menit`
                    : 'Belum tercatat'}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Lembur</p>
                <p className="font-medium text-foreground">
                  {selectedDay.attendance
                    ? `${selectedDay.attendance.overtime_minutes} menit`
                    : 'Belum tercatat'}
                </p>
              </div>
            </div>
            {holidaysByDate.has(createDateKey(selectedDay.date)) && (
              <div className="rounded-lg bg-muted/40 px-3 py-2 text-sm">
                <p className="text-xs text-muted-foreground">Catatan</p>
                <p
                  data-testid="presensi-day-holiday-name"
                  className="mt-1 font-medium text-primary"
                >
                  Hari Libur Nasional:{' '}
                  {holidaysByDate.get(createDateKey(selectedDay.date))?.name}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </section>
  );
}
