import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, QrCode, ScanLine, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { EmployeeAttendance } from '@/api/client';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  DataTable,
  TableFilterBar,
  TextInput,
  ThemeToggle,
  type DataTableColumn,
} from '@/components/ui';
import { getDevelopmentMode } from '@/lib/authStorage';
import { useAttendanceScannerResource } from '@/lib/choResources';
import { useCurrentUserQuery } from '@/lib/choUserResources';
import { hasPermission, isRbacEnforced } from '@/lib/permissions';
import { formatDateValue, formatTimeValue } from '@/lib/dateFormat';

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatAttendanceTime(raw?: string | null): string {
  return formatTimeValue(raw);
}

function resolveEmployeeTeamName(row: EmployeeAttendance): string {
  if (row.employee?.team_name) {
    return row.employee.team_name;
  }

  const firstAssignment = row.employee?.employee_team_assignments?.[0];
  return firstAssignment?.employee_team?.name ?? '-';
}

const attendanceStatuses = [
  { value: 'present', label: 'Hadir' },
  { value: 'late', label: 'Terlambat' },
  { value: 'absent', label: 'Alpa' },
  { value: 'paid_leave', label: 'Cuti' },
  { value: 'leave', label: 'Izin' },
  { value: 'sick', label: 'Sakit' },
  { value: 'holiday', label: 'Libur' },
  { value: 'overtime', label: 'Lembur' },
];

interface AttendanceScannerPageProps {
  dashboardMode?: boolean;
}

export const AttendanceScannerPage: React.FC<AttendanceScannerPageProps> = ({
  dashboardMode = false,
}) => {
  const navigate = useNavigate();
  const todayDate = useMemo(() => getTodayDateString(), []);
  const currentUserQuery = useCurrentUserQuery();
  const currentUser = currentUserQuery.data;
  const canAccessScanner =
    !isRbacEnforced(currentUser) ||
    hasPermission(currentUser, 'menu.cho.scanner_absensi');

  const [qrInput, setQrInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [tableSearch, setTableSearch] = useState('');
  const [debouncedTableSearch, setDebouncedTableSearch] = useState('');
  const [attendanceStatus, setAttendanceStatus] = useState('');
  const [sortKey, setSortKey] = useState('clock_in_at');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [scanSuccessVisible, setScanSuccessVisible] = useState(false);
  const [scanErrorVisible, setScanErrorVisible] = useState(false);

  useEffect(() => {
    const timeout = window.setTimeout(
      () => setDebouncedTableSearch(tableSearch.trim()),
      300
    );
    return () => window.clearTimeout(timeout);
  }, [tableSearch]);

  const {
    attendances,
    attendanceTotal,
    hasMoreAttendances,
    loadingMoreAttendances,
    loadMoreAttendanceError,
    loadMoreAttendances,
    retryLoadMoreAttendances,
    loading,
    scanning,
    lastScanResult,
    error,
    clearError,
    scanCode,
  } = useAttendanceScannerResource(canAccessScanner, todayDate, {
    per_page: 20,
    search: debouncedTableSearch || undefined,
    sort: `${sortDirection === 'desc' ? '-' : ''}${sortKey},-id`,
    status: attendanceStatus || undefined,
  });

  useEffect(() => {
    if (!lastScanResult) {
      return;
    }

    setScanSuccessVisible(true);
    const timeout = window.setTimeout(
      () => setScanSuccessVisible(false),
      5000
    );
    return () => window.clearTimeout(timeout);
  }, [lastScanResult]);

  useEffect(() => {
    if (inputError || error) {
      setScanErrorVisible(true);
    }
  }, [error, inputError]);

  useEffect(() => {
    if (!scanErrorVisible) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setScanErrorVisible(false);
      setInputError(null);
      clearError();
    }, 5000);
    return () => window.clearTimeout(timeout);
  }, [clearError, scanErrorVisible]);

  const handleAttendanceSort = (key: string) => {
    if (sortKey === key) {
      setSortDirection((direction) =>
        direction === 'asc' ? 'desc' : 'asc'
      );
      return;
    }

    setSortKey(key);
    setSortDirection('asc');
  };

  const focusScannerInput = () => {
    const el = document.getElementById(
      'attendance-qr-input'
    ) as HTMLInputElement | null;
    el?.focus();
  };

  useEffect(() => {
    focusScannerInput();
  }, []);

  const columns = useMemo<DataTableColumn<EmployeeAttendance>[]>(
    () => [
      {
        key: 'employee_name',
        header: 'Pegawai',
        sortable: true,
        render: (row) => (
          <div>
            <span className="block font-medium text-foreground">
              {row.employee?.name ?? `Karyawan #${row.employee_id}`}
            </span>
            {row.employee?.employee_attendance_code && (
              <span className="block text-xs text-muted-foreground">
                {row.employee.employee_attendance_code}
              </span>
            )}
          </div>
        ),
      },
      {
        key: 'company_name',
        header: 'Perusahaaan',
        sortable: true,
        render: (row) => row.company?.name ?? '-',
      },
      {
        key: 'team_name',
        header: 'Tim',
        render: (row) => {
          const teamName = resolveEmployeeTeamName(row);
          return teamName === '-' ? (
            <span className="text-muted-foreground">-</span>
          ) : (
            <Badge variant="neutral">{teamName}</Badge>
          );
        },
      },
      {
        key: 'clock_in_at',
        header: 'Jam Presensi Masuk',
        sortable: true,
        render: (row) => (
          <span className="font-mono text-sm text-foreground">
            {formatAttendanceTime(row.clock_in_at)}
          </span>
        ),
      },
      {
        key: 'clock_out_at',
        header: 'Jam Presensi Pulang',
        sortable: true,
        render: (row) => (
          <span className="font-mono text-sm text-foreground">
            {formatAttendanceTime(row.clock_out_at)}
          </span>
        ),
      },
    ],
    []
  );

  const handleSubmitScan = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = qrInput.trim();
    if (!trimmed) {
      setInputError('Scan QR atau masukkan Kode Absensi karyawan.');
      setScanErrorVisible(true);
      focusScannerInput();
      return;
    }

    setInputError(null);
    setScanErrorVisible(false);
    setScanSuccessVisible(false);
    clearError();
    const result = await scanCode(trimmed);
    if (result) {
      setQrInput('');
    } else {
      setScanErrorVisible(true);
    }
    focusScannerInput();
  };

  const backTarget = getDevelopmentMode()
    ? '/dashboard-flow-simulator'
    : '/dashboard';

  return (
    <div
      data-testid="attendance-scanner-page"
      className={
        dashboardMode
          ? 'flex flex-col gap-6'
          : 'mx-auto flex min-h-screen max-w-[1360px] flex-col gap-6 px-6 py-8'
      }
    >
      {dashboardMode ? (
        <header className="border-b border-border pb-4">
          <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            CHO (SDM) • ABSENSI QR
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            Presensi
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Tanggal aktif: <strong className="text-foreground">{formatDateValue(todayDate)}</strong>
          </p>
        </header>
      ) : (
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
          <div>
            <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              CHO (SDM) • ABSENSI QR
            </span>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
              Scanner Absensi Karyawan
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Tanggal aktif: <strong className="text-foreground">{formatDateValue(todayDate)}</strong>
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <ThemeToggle showLabel />
            <Button
              variant="secondary"
              onClick={() => navigate(backTarget)}
              data-testid="attendance-back-btn"
            >
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Kembali
            </Button>
          </div>
        </header>
      )}

      {!canAccessScanner ? (
        <div
          role="alert"
          data-testid="attendance-scanner-unauthorized"
          className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700"
        >
          Anda tidak memiliki hak akses (permission{' '}
          <code>menu.cho.scanner_absensi</code>) untuk membuka Scanner Absensi.
        </div>
      ) : (
        <>
      <Card>
        <CardHeader
          eyebrow="INPUT QR SCANNER"
          title="Scan Kode Absensi Karyawan"
          subtitle="Arahkan kursor pada kolom input di bawah lalu scan QR Code karyawan untuk mencatat jam masuk atau jam keluar."
        />
        <form
          onSubmit={handleSubmitScan}
          data-testid="attendance-qr-scan-form"
          className="flex flex-col gap-4 px-6 pb-6"
        >
          {scanErrorVisible && (inputError || error) && (
            <div
              role="alert"
              data-testid="attendance-scan-error"
              className="flex items-start justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
            >
              <p className="min-w-0">{inputError ?? error}</p>
              <Button
                type="button"
                variant="ghost"
                aria-label="Tutup notifikasi absensi"
                data-testid="attendance-scan-error-dismiss"
                onClick={() => {
                  setScanErrorVisible(false);
                  setInputError(null);
                  clearError();
                }}
                className="size-7 shrink-0 p-0 text-muted-foreground"
              >
                <X aria-hidden="true" className="size-4" />
              </Button>
            </div>
          )}

          {lastScanResult &&
            scanSuccessVisible &&
            !inputError &&
            !error && (
            <div
              role="status"
              data-testid="attendance-scan-success"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm"
            >
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <p className="font-semibold text-foreground">
                    {lastScanResult.meta?.action === 'clock_out'
                      ? 'Absen Keluar Tercatat'
                      : 'Absen Masuk Tercatat'}
                    {' — '}
                    {lastScanResult.data.employee?.name ??
                      `Karyawan #${lastScanResult.data.employee_id}`}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {lastScanResult.data.company?.name ?? '-'}
                    {' • Tim: '}
                    {resolveEmployeeTeamName(lastScanResult.data)}
                    {' • Masuk: '}
                    {formatAttendanceTime(lastScanResult.data.clock_in_at)}
                    {lastScanResult.data.clock_out_at
                      ? ` • Keluar: ${formatAttendanceTime(lastScanResult.data.clock_out_at)}`
                      : ''}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Badge variant="ok">
                  {lastScanResult.meta?.action === 'clock_out'
                    ? 'Clock Out'
                    : 'Clock In'}
                </Badge>
                <Button
                  type="button"
                  variant="ghost"
                  aria-label="Tutup notifikasi absensi"
                  data-testid="attendance-scan-success-dismiss"
                  onClick={() => setScanSuccessVisible(false)}
                  className="size-7 p-0 text-muted-foreground"
                >
                  <X aria-hidden="true" className="size-4" />
                </Button>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <TextInput
                id="attendance-qr-input"
                label="Kode Absensi (QR Scanner)"
                placeholder="Scan QR atau ketik Kode Absensi karyawan..."
                value={qrInput}
                onChange={(e) => {
                  setQrInput(e.target.value);
                  if (inputError) {
                    setInputError(null);
                  }
                }}
                autoFocus
                autoComplete="off"
                data-testid="attendance-qr-input"
              />
            </div>
            <Button
              type="submit"
              variant="primary"
              disabled={scanning}
              data-testid="attendance-scan-submit-btn"
            >
              <ScanLine className="mr-1.5 h-4 w-4" />
              {scanning ? 'Memproses...' : 'Catat Absensi'}
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <CardHeader
          eyebrow="REKAP HARIAN"
          title={`Daftar Absensi Hari Ini (${formatDateValue(todayDate)})`}
          subtitle={`${attendanceTotal} karyawan tercatat hari ini.`}
          actions={
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <QrCode className="h-4 w-4 text-primary" />
              <span>Real-time Scan</span>
            </div>
          }
        />
        <div className="px-6 pb-6">
          <TableFilterBar
            searchValue={tableSearch}
            onSearchChange={setTableSearch}
            searchLabel="Cari absensi hari ini"
            searchPlaceholder="Cari pegawai atau kode absensi..."
            testId="attendance-today-search"
          >
            <label className="flex min-w-48 flex-col gap-1.5 text-sm">
              <span className="font-medium">Status presensi</span>
              <select
                aria-label="Filter status presensi"
                data-testid="attendance-status-filter"
                value={attendanceStatus}
                onChange={(event) => setAttendanceStatus(event.target.value)}
                className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"
              >
                <option value="">Semua status</option>
                {attendanceStatuses.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>
            </label>
          </TableFilterBar>
          <DataTable
            columns={columns}
            data={attendances}
            rowKey={(row) => row.id}
            stickyHeader
            sortKey={sortKey}
            sortDirection={sortDirection}
            onSort={handleAttendanceSort}
            showSearch={false}
            hasMore={hasMoreAttendances}
            onLoadMore={loadMoreAttendances}
            isLoadingMore={loadingMoreAttendances}
            loadMoreError={loadMoreAttendanceError}
            onRetryLoadMore={retryLoadMoreAttendances}
            scrollTestId="attendance-today-scroll"
            isLoading={loading && attendances.length === 0}
            loadingMessage="Memuat data absensi hari ini..."
            emptyMessage="Belum ada karyawan yang melakukan absensi hari ini."
            emptyTestId="attendance-today-empty"
          />
        </div>
      </Card>
        </>
      )}
    </div>
  );
};

export default AttendanceScannerPage;
