import type {
  EmployeeAttendance,
  EmployeeShift,
  EmployeeShiftPayload,
} from '@/api/client';
import { Button, type CrudFieldConfig } from '@/components/ui';
import { cn } from '@/lib/utils';

export const MAX_OVERNIGHT_SCAN_HOURS = 12;

export const DEFAULT_WORK_DAYS = [1, 2, 3, 4, 5, 6];

export const WEEKDAY_OPTIONS: Array<{ day: number; shortLabel: string; label: string }> = [
  { day: 1, shortLabel: 'Sen', label: 'Senin' },
  { day: 2, shortLabel: 'Sel', label: 'Selasa' },
  { day: 3, shortLabel: 'Rab', label: 'Rabu' },
  { day: 4, shortLabel: 'Kam', label: 'Kamis' },
  { day: 5, shortLabel: 'Jum', label: 'Jumat' },
  { day: 6, shortLabel: 'Sab', label: 'Sabtu' },
  { day: 7, shortLabel: 'Min', label: 'Minggu' },
];

export function parseWorkDaysValue(raw?: string | number[]): number[] {
  const tokens = Array.isArray(raw)
    ? raw.map(Number)
    : String(raw ?? '')
        .split(',')
        .map((part) => Number(part.trim()));

  const unique = new Set<number>();
  for (const day of tokens) {
    if (Number.isInteger(day) && day >= 1 && day <= 7) {
      unique.add(day);
    }
  }

  return unique.size > 0
    ? Array.from(unique).sort((a, b) => a - b)
    : [...DEFAULT_WORK_DAYS];
}

export function formatWorkDaysSummary(workDays?: number[]): string {
  const days = parseWorkDaysValue(workDays);
  const key = days.join(',');
  if (key === '1,2,3,4,5') {
    return 'Sen–Jum';
  }
  if (key === '1,2,3,4,5,6') {
    return 'Sen–Sab';
  }
  return days
    .map(
      (d) =>
        WEEKDAY_OPTIONS.find((option) => option.day === d)?.shortLabel ??
        String(d)
    )
    .join(', ');
}

export function createShiftScheduleFields(
  shiftStatusOptions: Array<{ value: string; label: string }>,
  overnightOptions: Array<{ value: string; label: string }>,
  defaultCompanyId: string
): CrudFieldConfig<EmployeeShift>[] {
  return [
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
      key: 'work_days',
      label: 'Hari Kerja',
      defaultValue: DEFAULT_WORK_DAYS.join(','),
      renderControl: ({ value, disabled, onChange }) => {
        const selected = parseWorkDaysValue(value);
        const toggleDay = (day: number) => {
          const exists = selected.includes(day);
          if (exists && selected.length === 1) {
            return;
          }
          const next = exists
            ? selected.filter((item) => item !== day)
            : [...selected, day].sort((a, b) => a - b);
          onChange(next.join(','));
        };

        return (
          <div className="space-y-1.5">
            <div className="flex flex-wrap gap-1">
              {WEEKDAY_OPTIONS.map((option) => {
                const active = selected.includes(option.day);
                return (
                  <button
                    key={option.day}
                    type="button"
                    disabled={disabled}
                    aria-pressed={active}
                    aria-label={option.label}
                    data-testid={`shift-work-day-${option.day}`}
                    onClick={() => toggleDay(option.day)}
                    className={cn(
                      'cursor-pointer rounded-md border px-2 py-1 text-xs font-medium transition-colors',
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-muted-foreground hover:bg-muted'
                    )}
                  >
                    {option.shortLabel}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                variant="ghost"
                disabled={disabled}
                data-testid="shift-preset-mon-fri"
                onClick={() => onChange('1,2,3,4,5')}
                className="h-6 px-2 text-[11px]"
              >
                Sen–Jum
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={disabled}
                data-testid="shift-preset-mon-sat"
                onClick={() => onChange('1,2,3,4,5,6')}
                className="h-6 px-2 text-[11px]"
              >
                Sen–Sab
              </Button>
            </div>
          </div>
        );
      },
      renderValue: (row) => {
        const summary = formatWorkDaysSummary(row.work_days);
        if (row.saturday_start_time && row.saturday_end_time) {
          return `${summary} (Sab ${row.saturday_start_time.slice(0, 5)}–${row.saturday_end_time.slice(0, 5)})`;
        }
        return summary;
      },
    },
    {
      key: 'saturday_start_time',
      label: 'Jam Masuk Sabtu',
      type: 'time',
      optional: true,
      hideInTable: true,
      disabled: (values) => !parseWorkDaysValue(values.work_days).includes(6),
    },
    {
      key: 'saturday_end_time',
      label: 'Jam Pulang Sabtu',
      type: 'time',
      optional: true,
      hideInTable: true,
      disabled: (values) => !parseWorkDaysValue(values.work_days).includes(6),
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
      options: overnightOptions,
      renderValue: (row) => (row.is_overnight ? 'Ya' : 'Tidak'),
    },
    {
      key: 'status',
      label: 'Status Shift',
      type: 'select',
      optional: true,
      defaultValue: 'active',
      options: shiftStatusOptions,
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
      placeholder: 'Contoh: Jam kerja reguler',
    },
  ];
}

export function parseShiftSchedulePayload(
  companyId: number | undefined,
  values: Record<string, string>
): EmployeeShiftPayload | null {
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
  const workDays = parseWorkDaysValue(values.work_days);
  const includesSaturday = workDays.includes(6);
  const satStart = includesSaturday
    ? (values.saturday_start_time ?? '').trim()
    : '';
  const satEnd = includesSaturday
    ? (values.saturday_end_time ?? '').trim()
    : '';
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
    is_overnight: values.is_overnight === 'true',
    work_days: workDays,
    saturday_start_time: satStart || null,
    saturday_end_time: satEnd || null,
    status: values.status === 'inactive' ? 'inactive' : 'active',
    description: description || null,
  };
}

export function isAttendanceMissingClockOut(
  attendance?: EmployeeAttendance | null,
  now: Date = new Date()
): boolean {
  if (!attendance || !attendance.clock_in_at || attendance.clock_out_at) {
    return false;
  }

  if (typeof attendance.is_missing_clock_out === 'boolean') {
    return attendance.is_missing_clock_out;
  }

  const normalized = attendance.clock_in_at.includes(' ') && !attendance.clock_in_at.includes('T')
    ? attendance.clock_in_at.replace(' ', 'T')
    : attendance.clock_in_at;
  const clockIn = new Date(normalized);
  if (Number.isNaN(clockIn.getTime())) {
    return false;
  }

  return now.getTime() - clockIn.getTime() > MAX_OVERNIGHT_SCAN_HOURS * 3600 * 1000;
}
