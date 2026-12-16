import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  CircleX,
  LoaderCircle,
  QrCode,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  fetchEmployeeAttendances,
  type EmployeeAttendance,
} from '@/api/client';
import {
  Badge,
  Button,
  CardHeader,
  DataTable,
  type DataTableColumn,
} from '@/components/ui';
import {
  choQueryKeys,
  useAttendanceScannerResource,
} from '@/lib/choResources';
import { useCurrentUserQuery } from '@/lib/choUserResources';
import {
  hasAttendancePagePermission,
  isSuperAdminUser,
} from '@/lib/permissions';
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

const attendanceSortOptions = [
  { value: 'id', label: 'ID' },
  { value: 'company_id', label: 'ID Perusahaan' },
  { value: 'employee_id', label: 'ID Pegawai' },
  { value: 'employee_shift_id', label: 'ID Shift' },
  { value: 'attendance_date', label: 'Tanggal Presensi' },
  { value: 'clock_in_at', label: 'Jam Presensi Masuk' },
  { value: 'clock_out_at', label: 'Jam Presensi Pulang' },
  { value: 'late_minutes', label: 'Menit Terlambat' },
  { value: 'overtime_minutes', label: 'Menit Lembur' },
  { value: 'status', label: 'Status' },
  { value: 'notes', label: 'Catatan' },
  { value: 'company_name', label: 'Perusahaan' },
  { value: 'employee_name', label: 'Pegawai' },
  { value: 'employee_shift_name', label: 'Nama Shift' },
] as const;

type AttendanceSortKey = (typeof attendanceSortOptions)[number]['value'];

export const AttendanceDashboardPage: React.FC = () => {
  const todayDate = useMemo(() => getTodayDateString(), []);
  const currentUserQuery = useCurrentUserQuery();
  const currentUser = currentUserQuery.data ?? null;
  const isSuperAdmin = isSuperAdminUser(currentUser);
  const hasScannerPermission = hasAttendancePagePermission(currentUser);
  const employeeAttendanceCode =
    currentUser?.employee?.employee_attendance_code?.trim() ?? '';
  const employeeId = currentUser?.employee?.id;
  const [tableSearch, setTableSearch] = useState('');
  const [debouncedTableSearch, setDebouncedTableSearch] = useState('');
  const [sortKey, setSortKey] = useState<AttendanceSortKey>('clock_in_at');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const personalAttendanceQuery = useQuery({
    queryKey: [
      ...choQueryKeys.employeeAttendances,
      'personal-status',
      employeeId ?? null,
      todayDate,
    ],
    queryFn: async () => {
      if (!employeeId) {
        throw new Error('Data karyawan tidak tersedia.');
      }

      const response = await fetchEmployeeAttendances({
        employee_id: employeeId,
        attendance_date: todayDate,
        per_page: 1,
      });
      return response.data[0] ?? null;
    },
    enabled: !isSuperAdmin && hasScannerPermission && Boolean(employeeId),
    refetchInterval: 30_000,
  });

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
  } = useAttendanceScannerResource(isSuperAdmin && hasScannerPermission, todayDate, {
    per_page: 20,
    search: debouncedTableSearch || undefined,
    sort: `${sortDirection === 'desc' ? '-' : ''}${sortKey}${sortKey === 'id' ? '' : ',-id'}`,
  });

  const [qrInput, setQrInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [wakeLockUnavailable, setWakeLockUnavailable] = useState(false);
  const [scannerInputFocused, setScannerInputFocused] = useState(false);
  const [scanSuccessVisible, setScanSuccessVisible] = useState(false);
  const [scanErrorVisible, setScanErrorVisible] = useState(false);
  const scannerInputRef = useRef<HTMLInputElement>(null);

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

  useEffect(() => {
    const timeout = window.setTimeout(
      () => setDebouncedTableSearch(tableSearch.trim()),
      300
    );
    return () => window.clearTimeout(timeout);
  }, [tableSearch]);

  const handleAttendanceSort = (key: string) => {
    if (
      key !== 'employee_name' &&
      key !== 'company_name' &&
      key !== 'clock_in_at' &&
      key !== 'clock_out_at'
    ) {
      return;
    }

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
    scannerInputRef.current?.focus();
  };

  useEffect(() => {
    if (isSuperAdmin && hasScannerPermission) {
      focusScannerInput();
    }
  }, [hasScannerPermission, isSuperAdmin]);

  useEffect(() => {
    const shouldKeepScreenAwake =
      hasScannerPermission &&
      (isSuperAdmin || Boolean(employeeAttendanceCode));
    if (!shouldKeepScreenAwake) {
      return;
    }

    if (!('wakeLock' in navigator)) {
      setWakeLockUnavailable(true);
      return;
    }

    let active = true;
    let wakeLock: WakeLockSentinel | null = null;
    const requestWakeLock = async () => {
      if (
        !active ||
        document.visibilityState !== 'visible' ||
        (wakeLock !== null && !wakeLock.released)
      ) {
        return;
      }

      try {
        wakeLock = await navigator.wakeLock.request('screen');
        if (!active) {
          void wakeLock.release();
        } else {
          setWakeLockUnavailable(false);
        }
      } catch {
        if (active) {
          setWakeLockUnavailable(true);
        }
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void requestWakeLock();
      }
    };

    void requestWakeLock();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (wakeLock && !wakeLock.released) {
        void wakeLock.release();
      }
    };
  }, [employeeAttendanceCode, hasScannerPermission, isSuperAdmin]);

  const columns = useMemo<DataTableColumn<EmployeeAttendance>[]>(
    () => [
      {
        key: 'employee_name',
        header: 'Pegawai',
        sortable: true,
        render: (row) => (
          <div>
            {row.employee?.name ?? `Karyawan #${row.employee_id}`}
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
    setQrInput('');
    if (!result) {
      setScanErrorVisible(true);
    }
    focusScannerInput();
  };

  const personalAttendanceStatus = (time?: string | null) => {
    if (!employeeId || personalAttendanceQuery.isError) {
      return 'Tidak tersedia';
    }
    if (personalAttendanceQuery.isLoading) {
      return 'Memuat...';
    }
    return time
      ? `Sudah • ${formatAttendanceTime(time)}`
      : 'Belum';
  };

  if (currentUserQuery.isLoading && !currentUser) {
    return (
      <main
        data-testid="attendance-scanner-page"
        className="flex h-[calc(100dvh-10rem)] items-center justify-center bg-white p-6 text-black"
      >
        <p role="status" className="text-sm">
          Memuat kode absensi...
        </p>
      </main>
    );
  }

  if (currentUserQuery.error && !currentUser) {
    return (
      <main
        data-testid="attendance-scanner-page"
        className="flex h-[calc(100dvh-10rem)] items-center justify-center bg-white p-6 text-black"
      >
        <p role="alert" className="text-sm">
          Gagal memuat data pengguna.
        </p>
      </main>
    );
  }

  if (!hasScannerPermission) {
    return (
      <main
        data-testid="attendance-scanner-page"
        className="flex h-[calc(100dvh-10rem)] items-center justify-center p-6"
      >
        <p
          role="alert"
          data-testid="attendance-scanner-unauthorized"
          className="text-sm text-destructive"
        >
          Anda tidak memiliki izin untuk mengakses halaman presensi.
        </p>
      </main>
    );
  }

  if (!isSuperAdmin) {
    return (
      <main
        data-testid="attendance-scanner-page"
        className="box-border flex h-[calc(100dvh-10rem)] w-full flex-col overflow-hidden bg-white px-6 py-4 text-black sm:px-10"
      >
        {employeeAttendanceCode ? (
          <>
            <div className="flex min-h-0 flex-1 items-center justify-center">
              <QRCodeSVG
                data-testid="attendance-user-qr"
                value={employeeAttendanceCode}
                title="Kode absensi pribadi"
                role="img"
                aria-label="Kode absensi pribadi"
                size={512}
                level="H"
                includeMargin={false}
                className="block h-auto w-auto max-h-full max-w-full"
              />
            </div>
            <footer
              className="w-full shrink-0 pt-3"
              data-testid="attendance-personal-status"
              aria-label="Status presensi hari ini"
            >
              <div className="mx-auto grid w-full max-w-md grid-cols-2 gap-4 text-center">
                <div>
                  <p className="text-sm font-semibold">Presensi Hadir</p>
                  <p
                    className="text-sm text-neutral-600"
                    data-testid="attendance-clock-in-status"
                  >
                    {personalAttendanceStatus(
                      personalAttendanceQuery.data?.clock_in_at
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold">Presensi Pulang</p>
                  <p
                    className="text-sm text-neutral-600"
                    data-testid="attendance-clock-out-status"
                  >
                    {personalAttendanceStatus(
                      personalAttendanceQuery.data?.clock_out_at
                    )}
                  </p>
                </div>
              </div>
              <p
                className="mt-2 text-center text-xs text-neutral-500"
                data-testid="attendance-brightness-hint"
              >
                Atur kecerahan layar perangkat secara manual untuk memudahkan
                pemindaian QR.
              </p>
              {personalAttendanceQuery.isError && (
                <p
                  role="alert"
                  className="mt-1 text-center text-xs text-red-700"
                >
                  Gagal memuat status presensi hari ini.
                </p>
              )}
            </footer>
            {wakeLockUnavailable && (
              <p
                role="status"
                data-testid="attendance-wake-lock-unavailable"
                className="mt-2 text-center text-xs text-neutral-600"
              >
                Layar perangkat perlu tetap dalam kondisi menyala agar QR dapat dipindai.
              </p>
            )}
          </>
        ) : (
          <p
            role="alert"
            data-testid="attendance-qr-unavailable"
            className="text-center text-sm"
          >
            Kode absensi belum tersedia untuk akun Anda.
          </p>
        )}
      </main>
    );
  }

  const scanErrorMessage = inputError ?? error;
  const hasVisibleScanError = scanErrorVisible && Boolean(scanErrorMessage);
  const scanStatus = scanning
    ? 'reading'
    : hasVisibleScanError
      ? 'failed'
      : lastScanResult && scanSuccessVisible
        ? 'success'
        : 'ready';
  const scanStatusLabel = {
    reading: 'Reading',
    failed: 'Failed',
    success: 'Success',
    ready: 'Ready to scan',
  }[scanStatus];
  return (
    <div
      data-testid="attendance-scanner-page"
      className="flex flex-col gap-4"
    >
      <main className="grid min-h-0 grid-cols-1 gap-4 md:h-[calc(100dvh-12rem)] md:grid-cols-[minmax(0,3fr)_minmax(0,7fr)] md:items-stretch">
        <section
          className="flex min-w-0 flex-col gap-4 md:h-full md:min-h-0 md:overflow-hidden"
          aria-label="Status absensi"
          data-testid="attendance-scan-status-section"
        >
          <CardHeader
            eyebrow="CHO / ABSENSI QR"
            title="Presensi"
            subtitle={`Tanggal aktif: ${formatDateValue(todayDate)}`}
          />
          <CardHeader
            eyebrow="INPUT QR SCANNER"
            title="Scan kode absensi"
            subtitle="Arahkan scanner QR ke kode karyawan untuk mencatat absensi."
          />
          <div className="flex flex-col gap-3 py-3">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
              <p
                role="status"
                aria-live="polite"
                data-testid="attendance-scan-status"
                className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold text-foreground"
              >
                {scanStatus === 'reading' ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4 shrink-0 animate-spin"
                  />
                ) : scanStatus === 'failed' ? (
                  <CircleX
                    aria-hidden="true"
                    className="size-4 shrink-0 text-destructive"
                  />
                ) : scanStatus === 'success' ? (
                  <CheckCircle2
                    aria-hidden="true"
                    className="size-4 shrink-0 text-emerald-600"
                  />
                ) : (
                  <QrCode aria-hidden="true" className="size-4 shrink-0" />
                )}
                {scanStatusLabel}
              </p>
              <Button
                type="button"
                variant={scannerInputFocused ? 'ghost' : 'primary'}
                data-testid="attendance-focus-scanner-btn"
                onClick={focusScannerInput}
                className={
                  scannerInputFocused
                    ? 'h-auto shrink-0 gap-1.5 px-2 py-1 font-semibold text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-700'
                    : 'shrink-0'
                }
              >
                {scannerInputFocused && (
                  <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
                )}
                {scannerInputFocused ? 'Scanner aktif' : 'Aktifkan scanner'}
              </Button>
            </div>
            {hasVisibleScanError && (
              <div
                role="alert"
                data-testid="attendance-scan-error"
                className="flex items-start justify-between gap-2 text-sm text-destructive"
              >
                <p className="min-w-0">{scanErrorMessage}</p>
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
            {wakeLockUnavailable && (
              <p
                role="status"
                data-testid="attendance-wake-lock-unavailable"
                className="text-xs text-muted-foreground"
              >
                Layar perangkat perlu tetap dalam kondisi menyala agar QR dapat dipindai.
              </p>
            )}
            {lastScanResult && scanStatus === 'success' && scanSuccessVisible && (
              <div
                data-testid="attendance-scan-success"
                className="flex items-start justify-between gap-2"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-semibold text-foreground">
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
                  </p>
                  <Badge variant="ok">
                    {lastScanResult.meta?.action === 'clock_out'
                      ? 'Clock Out'
                      : 'Clock In'}
                  </Badge>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  aria-label="Tutup notifikasi absensi"
                  data-testid="attendance-scan-success-dismiss"
                  onClick={() => setScanSuccessVisible(false)}
                  className="size-7 shrink-0 p-0 text-muted-foreground"
                >
                  <X aria-hidden="true" className="size-4" />
                </Button>
              </div>
            )}
          </div>
          <form
            onSubmit={handleSubmitScan}
            data-testid="attendance-qr-scan-form"
            aria-label="Input kode dari scanner QR"
            className="sr-only"
          >
            <label htmlFor="attendance-qr-input" className="sr-only">
              Kode absensi hasil scan
            </label>
            <input
              id="attendance-qr-input"
              ref={scannerInputRef}
              type="text"
              data-testid="attendance-qr-input"
              value={qrInput}
              onFocus={() => setScannerInputFocused(true)}
              onBlur={() => setScannerInputFocused(false)}
              onChange={(event) => {
                setQrInput(event.target.value);
                setInputError(null);
                clearError();
              }}
              autoFocus
              autoComplete="off"
              inputMode="none"
            />
            <button type="submit" disabled={scanning}>
              Catat absensi
            </button>
          </form>
        </section>

        <section
          className="min-w-0 md:flex md:h-full md:min-h-0 md:flex-col md:overflow-hidden"
          aria-label="Absensi berhasil"
          data-testid="attendance-success-list-section"
        >
          <CardHeader
            eyebrow="REKAP HARIAN"
            title="Absensi berhasil"
            subtitle={`${attendanceTotal} karyawan tercatat hari ini.`}
            actions={
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <QrCode className="size-4 text-primary" aria-hidden="true" />
                <span>Real-time scan</span>
              </div>
            }
          />
          <div className="min-h-0 min-w-0 flex-1">
          <DataTable
            columns={columns}
            data={attendances}
            rowKey={(row) => row.id}
            stickyHeader
            sortKey={sortKey}
            sortDirection={sortDirection}
            onSort={handleAttendanceSort}
            hasMore={hasMoreAttendances}
            onLoadMore={loadMoreAttendances}
            isLoadingMore={loadingMoreAttendances}
            loadMoreError={loadMoreAttendanceError}
            onRetryLoadMore={retryLoadMoreAttendances}
            scrollTestId="attendance-today-scroll"
            isLoading={loading && attendances.length === 0}
            loadingMessage="Memuat data absensi hari ini..."
            searchValue={tableSearch}
            onSearchChange={setTableSearch}
            searchLabel="Cari absensi hari ini"
            searchPlaceholder="Cari pegawai atau kode absensi..."
            searchTestId="attendance-today-search-input"
            emptyMessage="Belum ada karyawan yang melakukan absensi hari ini."
            emptyTestId="attendance-today-empty"
          />
          </div>
        </section>
      </main>
    </div>
  );
};

export default AttendanceDashboardPage;
