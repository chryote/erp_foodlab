import React, { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type {
  Holiday,
  HolidayPayload,
  SyncHolidaysResponse,
} from '@/api/client';
import {
  Badge,
  Button,
  ConfirmDialog,
  type CrudFieldConfig,
} from '@/components/ui';
import { formatDateValue } from '@/lib/dateFormat';

export const HOLIDAY_MONTH_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'Semua Bulan' },
  { value: '1', label: 'Januari' },
  { value: '2', label: 'Februari' },
  { value: '3', label: 'Maret' },
  { value: '4', label: 'April' },
  { value: '5', label: 'Mei' },
  { value: '6', label: 'Juni' },
  { value: '7', label: 'Juli' },
  { value: '8', label: 'Agustus' },
  { value: '9', label: 'September' },
  { value: '10', label: 'Oktober' },
  { value: '11', label: 'November' },
  { value: '12', label: 'Desember' },
];

export function getHolidayYearOptions(centerYear: number): number[] {
  const start = Math.min(2024, centerYear - 2);
  const end = Math.max(2030, centerYear + 3);
  const years: number[] = [];
  for (let year = start; year <= end; year += 1) {
    years.push(year);
  }
  return years;
}

export function getDefaultHolidayDate(
  selectedYear: number,
  selectedMonth: number | null,
  todayDate: string
): string {
  const [todayYearStr, todayMonthStr] = todayDate.split('-');
  const todayYear = Number(todayYearStr);
  const todayMonth = Number(todayMonthStr);

  if (
    selectedYear === todayYear &&
    (selectedMonth === null || selectedMonth === todayMonth)
  ) {
    return todayDate;
  }

  const monthPadded = String(selectedMonth ?? 1).padStart(2, '0');
  return `${selectedYear}-${monthPadded}-01`;
}

export function createHolidayFields(
  defaultDate: string
): CrudFieldConfig<Holiday>[] {
  return [
    {
      key: 'holiday_date',
      label: 'Tanggal Libur',
      sortable: true,
      type: 'date',
      defaultValue: defaultDate,
      renderValue: (row) =>
        formatDateValue(row.holiday_date),
    },
    {
      key: 'name',
      label: 'Nama Hari Libur',
      sortable: true,
      placeholder: 'Contoh: Hari Kemerdekaan RI',
    },
    {
      key: 'source',
      label: 'Sumber',
      sortable: true,
      optional: true,
      hideInForm: true,
      renderValue: (row) => {
        const isGoogle = row.source === 'google_calendar';
        return (
          <Badge variant={isGoogle ? 'info' : 'neutral'}>
            {row.source_label ?? (isGoogle ? 'Google Calendar' : 'Input Manual')}
          </Badge>
        );
      },
    },
    {
      key: 'notes',
      label: 'Catatan',
      type: 'textarea',
      rows: 2,
      optional: true,
      placeholder: 'Contoh: Hari libur nasional resmi',
      renderValue: (row) => row.notes || '-',
    },
  ];
}

export function parseHolidayPayload(
  values: Record<string, string>
): HolidayPayload | null {
  const holidayDate = (values.holiday_date ?? '').trim();
  const name = (values.name ?? '').trim();
  const notes = (values.notes ?? '').trim();

  if (!holidayDate || !name) {
    return null;
  }

  return {
    holiday_date: holidayDate,
    name,
    notes: notes || null,
  };
}

export interface HolidayToolbarProps {
  year: number;
  month: number | null;
  syncing: boolean;
  onYearChange: (year: number) => void;
  onMonthChange: (month: number | null) => void;
  onSync: (year: number) => Promise<SyncHolidaysResponse | null>;
}

export const HolidayToolbar: React.FC<HolidayToolbarProps> = ({
  year,
  month,
  syncing,
  onYearChange,
  onMonthChange,
  onSync,
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const yearOptions = getHolidayYearOptions(year);

  const handleConfirmSync = async () => {
    setConfirmOpen(false);
    setSyncNotice(null);
    const result = await onSync(year);
    if (result?.data) {
      const { created_count, updated_count, skipped_count } = result.data;
      setSyncNotice(
        `Sinkronisasi ${year} selesai: ${created_count} ditambahkan, ${updated_count} diperbarui, ${skipped_count} dipertahankan.`
      );
    }
  };

  return (
    <>
      <div
        data-testid="holiday-toolbar"
        className="flex flex-col gap-2.5 rounded-lg border border-border bg-muted/20 p-3"
      >
        <div className="flex flex-wrap items-end justify-between gap-2.5">
          <div className="flex flex-wrap items-end gap-2.5">
            <label className="flex flex-col gap-1 text-xs font-medium text-foreground">
              <span>Tahun</span>
              <select
                aria-label="Filter Tahun Libur"
                data-testid="holiday-filter-year"
                value={String(year)}
                onChange={(e) => {
                  setSyncNotice(null);
                  onYearChange(Number(e.target.value));
                }}
                className="h-9 rounded-md border border-input bg-background px-2.5 text-sm text-foreground shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                {yearOptions.map((yearOption) => (
                  <option key={yearOption} value={String(yearOption)}>
                    {yearOption}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-foreground">
              <span>Bulan</span>
              <select
                aria-label="Filter Bulan Libur"
                data-testid="holiday-filter-month"
                value={month === null ? '' : String(month)}
                onChange={(e) =>
                  onMonthChange(e.target.value ? Number(e.target.value) : null)
                }
                className="h-9 rounded-md border border-input bg-background px-2.5 text-sm text-foreground shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                {HOLIDAY_MONTH_OPTIONS.map((option) => (
                  <option key={option.value || 'all'} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <Button
            type="button"
            variant="secondary"
            disabled={syncing}
            data-testid="holiday-sync-button"
            onClick={() => setConfirmOpen(true)}
            className="gap-1.5"
          >
            <RefreshCw
              className={syncing ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'}
              aria-hidden="true"
            />
            {syncing ? 'Menyinkronkan...' : `Sync Libur ${year}`}
          </Button>
        </div>

        <p className="text-xs text-muted-foreground">
          Menampilkan hari libur nasional (tanpa cuti bersama). HR Admin tetap
          dapat menambah atau mengubah hari libur per bulan.
        </p>

        {syncNotice && (
          <p
            role="status"
            data-testid="holiday-sync-status"
            className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800"
          >
            {syncNotice}
          </p>
        )}
      </div>

      <ConfirmDialog
        isOpen={confirmOpen}
        title="Konfirmasi Sinkronisasi Hari Libur"
        message={`Sinkronkan hari libur nasional tahun ${year} dari Google Calendar? Hari libur manual yang sudah dibuat HR Admin tidak akan ditimpa.`}
        confirmLabel={syncing ? 'Menyinkronkan...' : 'Ya, Sinkronkan'}
        cancelLabel="Batal"
        loading={syncing}
        onConfirm={handleConfirmSync}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
};
