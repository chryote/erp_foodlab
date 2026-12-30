import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BadgeCheck,
  CheckCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  GripVertical,
  Save,
  X,
} from 'lucide-react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type {
  EmployeeType,
  PayrollWorkspaceRow,
  SaveEmployeePayrollPayload,
} from '@/api/client';
import {
  Badge,
  Button,
  CardHeader,
  ConfirmDialog,
  DataTable,
  DataTableSearch,
  DecimalInput,
  SummaryBanner,
  TextInput,
  type DataTableColumn,
} from '@/components/ui';
import { usePayrollWorkspaceResource } from '@/lib/choResources';
import { formatDateValue } from '@/lib/dateFormat';
import { cn } from '@/lib/utils';
import { useMenuCompany } from '@/lib/useMenuCompany';
import { formatCapitalIdr } from '@/modules/CFO/CapitalCompanyCrudModal';
import { computePph21Preview } from '@/modules/CHO/payrollCalculations';
import { PayrollDetailModal } from '@/modules/CHO/PayrollDetailModal';

const MOBILE_LANDSCAPE_QUERY =
  '(max-width: 900px) and (orientation: landscape)';

const PAYROLL_TABS: Array<{ key: EmployeeType; label: string }> = [
  { key: 'office', label: 'Office' },
  { key: 'outlet', label: 'Outlet' },
];

interface RowDraftValues {
  bonus: string;
  overtime: string;
  deduction: string;
  thr: string;
}

type PendingRowAction = {
  mode: 'save' | 'finalize';
  row: PayrollWorkspaceRow;
  payload: SaveEmployeePayrollPayload;
  previewPph21: number;
  previewTotalNet: number;
};

function getCurrentPeriod(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function stepPeriodMonth(period: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(period.trim());
  if (!match) {
    return getCurrentPeriod();
  }

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1 + delta;
  const shifted = new Date(Date.UTC(year, monthIndex, 1));
  const nextYear = shifted.getUTCFullYear();
  const nextMonth = String(shifted.getUTCMonth() + 1).padStart(2, '0');

  return `${nextYear}-${nextMonth}`;
}

function parseDraftNumber(raw: string | undefined): number {
  if (!raw) return 0;
  const parsed = parseFloat(raw);
  return Number.isFinite(parsed) && parsed >= 0
    ? Math.round(parsed * 100) / 100
    : 0;
}

function formatRawDecimal(value: number): string {
  return value ? String(value) : '';
}

export default function ChoInputPayrollPage() {
  const { company, loading: companyLoading, error: companyError } =
    useMenuCompany();
  const isOpen = Boolean(company);
  const [period, setPeriod] = useState(getCurrentPeriod);
  const [activeTab, setActiveTab] = useState<EmployeeType>('office');
  const [drafts, setDrafts] = useState<Record<number, RowDraftValues>>({});
  const [pendingAction, setPendingAction] = useState<PendingRowAction | null>(
    null
  );
  const [detailRow, setDetailRow] = useState<PayrollWorkspaceRow | null>(null);
  const [search, setSearch] = useState('');
  const [summaryMinimized, setSummaryMinimized] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia(MOBILE_LANDSCAPE_QUERY).matches
  );
  const [summaryPosition, setSummaryPosition] = useState<'top' | 'bottom'>(
    'bottom'
  );
  const [summaryHidden, setSummaryHidden] = useState(false);
  const summaryDragStartY = useRef<number | null>(null);

  const {
    workspace,
    rows,
    loading,
    mutating,
    error,
    clearError,
    saveRow,
    finalizeRow,
  } = usePayrollWorkspaceResource(isOpen, company?.id ?? null, period);

  useEffect(() => {
    if (!workspace) {
      setDrafts({});
      return;
    }

    const nextDrafts: Record<number, RowDraftValues> = {};
    for (const row of workspace.rows) {
      nextDrafts[row.employee_id] = {
        bonus: formatRawDecimal(row.bonus),
        overtime: formatRawDecimal(row.overtime),
        deduction: formatRawDecimal(row.deduction),
        thr: formatRawDecimal(row.thr),
      };
    }
    setDrafts(nextDrafts);
  }, [workspace]);

  useEffect(() => {
    setDetailRow(null);
    setSearch('');
    setPendingAction(null);
  }, [company?.id, period]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const landscapeQuery = window.matchMedia(MOBILE_LANDSCAPE_QUERY);
    const updateSummaryForOrientation = () => {
      setSummaryMinimized(landscapeQuery.matches);
    };

    landscapeQuery.addEventListener('change', updateSummaryForOrientation);
    return () =>
      landscapeQuery.removeEventListener('change', updateSummaryForOrientation);
  }, []);

  const companyRows = useMemo(
    () =>
      company
        ? rows.filter((row) => {
            const matchesCompany =
              Number(row.employee.company_id) === Number(company.id);
            const rowType: EmployeeType =
              row.employee_type ??
              row.employee.employee_type ??
              (row.payroll_group === 'outlet' ? 'outlet' : 'office');
            return matchesCompany && rowType === activeTab;
          })
        : [],
    [company, rows, activeTab]
  );

  const displayedRows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return companyRows;
    return companyRows.filter((row) =>
      [
        row.employee.name,
        row.employee.employee_position?.name,
        row.employee.employee_attendance_code,
      ]
        .filter(Boolean)
        .some((value) => value?.toLocaleLowerCase().includes(query))
    );
  }, [companyRows, search]);

  const getRowAmounts = (row: PayrollWorkspaceRow) => {
    const isFinalized = row.status === 'finalized';
    const isOutlet =
      (row.employee_type ?? row.employee.employee_type ?? 'office') ===
      'outlet';
    if (isOutlet) {
      return {
        bonus: 0,
        overtime: 0,
        deduction: 0,
        thr: 0,
        pph21: 0,
        totalNet: row.total_net,
        isFinalized,
      };
    }

    const draft = drafts[row.employee_id];
    const bonus = isFinalized
      ? row.bonus
      : parseDraftNumber(draft?.bonus ?? formatRawDecimal(row.bonus));
    const overtime = isFinalized
      ? row.overtime
      : parseDraftNumber(draft?.overtime ?? formatRawDecimal(row.overtime));
    const deduction = isFinalized
      ? row.deduction
      : parseDraftNumber(draft?.deduction ?? formatRawDecimal(row.deduction));
    const thr = isFinalized
      ? row.thr
      : parseDraftNumber(draft?.thr ?? formatRawDecimal(row.thr));
    const pph21 = isFinalized
      ? row.pph21
      : computePph21Preview(
          row.base_salary,
          row.bpjs_kesehatan,
          row.bpjs_ketenagakerjaan,
          bonus,
          overtime,
          deduction,
          thr,
          row.employee.tax_status
        );
    const totalNet = isFinalized
      ? row.total_net
      : Math.round(
          (row.base_salary +
            bonus +
            overtime +
            thr -
            (row.bpjs_kesehatan +
              row.bpjs_ketenagakerjaan +
              deduction +
              pph21)) *
            100
        ) / 100;

    return { bonus, overtime, deduction, thr, pph21, totalNet, isFinalized };
  };

  const totalsSummary = useMemo(() => {
    let totalNet = 0;
    let totalPph21 = 0;
    let finalizedCount = 0;

    for (const row of companyRows) {
      const amounts = getRowAmounts(row);
      totalNet += amounts.totalNet;
      totalPph21 += amounts.pph21;
      if (amounts.isFinalized) finalizedCount += 1;
    }

    return {
      totalNet,
      totalPph21,
      finalizedCount,
      totalEmployees: companyRows.length,
    };
    // Amounts depend on the editable drafts for each payroll row.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyRows, drafts]);

  const updateDraftField = (
    employeeId: number,
    field: keyof RowDraftValues,
    value: string
  ) => {
    clearError();
    setDrafts((previous) => ({
      ...previous,
      [employeeId]: {
        bonus: previous[employeeId]?.bonus ?? '',
        overtime: previous[employeeId]?.overtime ?? '',
        deduction: previous[employeeId]?.deduction ?? '',
        thr: previous[employeeId]?.thr ?? '',
        [field]: value,
      },
    }));
  };

  const startSummaryDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    summaryDragStartY.current = event.clientY;
    if (event.currentTarget.setPointerCapture) {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };

  const finishSummaryDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (summaryDragStartY.current === null) return;
    const dragDelta = event.clientY - summaryDragStartY.current;
    summaryDragStartY.current = null;
    if (Math.abs(dragDelta) < window.innerHeight * 0.15) return;
    setSummaryPosition(dragDelta < 0 ? 'top' : 'bottom');
  };

  const triggerRowAction = (
    mode: 'save' | 'finalize',
    row: PayrollWorkspaceRow
  ) => {
    if (!company || !period) return;
    const amounts = getRowAmounts(row);
    const payload: SaveEmployeePayrollPayload = {
      company_id: company.id,
      employee_id: row.employee_id,
      period,
      payroll_group: row.payroll_group,
      bank_account_number: row.bank_account_number ?? null,
      bonus: amounts.bonus,
      overtime: amounts.overtime,
      deduction: amounts.deduction,
      thr: amounts.thr,
      notes: row.notes ?? null,
    };

    setPendingAction({
      mode,
      row,
      payload,
      previewPph21: amounts.pph21,
      previewTotalNet: amounts.totalNet,
    });
  };

  const handleConfirmPendingAction = async () => {
    if (!pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);

    if (action.mode === 'finalize') {
      const savedItem = await finalizeRow(action.payload);
      if (savedItem) {
        setDetailRow({
          ...action.row,
          employee: savedItem.employee
            ? { ...action.row.employee, ...savedItem.employee }
            : action.row.employee,
          payroll_item_id: savedItem.id,
          payroll_run_id: savedItem.payroll_run_id,
          payroll_group: savedItem.payroll_group,
          attendance_days: savedItem.attendance_days,
          bank_account_number:
            savedItem.bank_account_number ?? action.row.bank_account_number,
          base_salary: savedItem.base_salary,
          bpjs_kesehatan: savedItem.bpjs_kesehatan,
          bpjs_ketenagakerjaan: savedItem.bpjs_ketenagakerjaan,
          bonus: savedItem.bonus,
          overtime: savedItem.overtime,
          deduction: savedItem.deduction,
          thr: savedItem.thr,
          pph21: savedItem.pph21,
          total_net: savedItem.total_net,
          status: 'finalized',
          notes: savedItem.notes ?? action.row.notes,
          finalized_by: savedItem.finalized_by ?? null,
          finalized_at: savedItem.finalized_at ?? null,
        });
      }
    } else {
      await saveRow(action.payload);
    }
  };

  const activeDetailRow = useMemo(() => {
    if (!detailRow) return null;
    return (
      rows.find(
        (row) =>
          row.employee_id === detailRow.employee_id &&
          row.status === 'finalized'
      ) ?? detailRow
    );
  }, [detailRow, rows]);

  const columns = useMemo<DataTableColumn<PayrollWorkspaceRow>[]>(() => {
    if (activeTab === 'outlet') {
      return [
        {
          key: 'number',
          header: 'No',
          render: (_row, index) => index + 1,
        },
        {
          key: 'employee',
          header: 'Nama / Jabatan',
          render: (row) => (
            <div className="min-w-40">
              <div className="font-semibold text-foreground">
                {row.employee.name}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                <span>{row.employee.employee_position?.name ?? '-'}</span>
                <span aria-hidden="true">·</span>
                <span>{row.employee.employment_status?.name ?? 'Pegawai Harian'}</span>
              </div>
            </div>
          ),
        },
        {
          key: 'daily_payroll_amount',
          header: 'Nominal Payroll Harian',
          render: (row) => (
            <span
              className="font-medium"
              data-testid={`payroll-daily-rate-${row.employee_id}`}
            >
              {formatCapitalIdr(
                row.daily_payroll_amount ?? row.employee.daily_payroll_amount ?? 0
              )}
            </span>
          ),
        },
        {
          key: 'attendance_days',
          header: 'Kehadiran POS',
          render: (row) => (
            <span data-testid={`payroll-attendance-${row.employee_id}`}>
              {row.attendance_days} / {row.effective_work_days} hr
            </span>
          ),
        },
        {
          key: 'total_net',
          header: 'Total',
          render: (row) => (
            <span
              className="font-bold text-foreground"
              data-testid={`payroll-total-net-${row.employee_id}`}
            >
              {formatCapitalIdr(getRowAmounts(row).totalNet)}
            </span>
          ),
        },
        {
          key: 'status',
          header: 'Status',
          render: (row) => {
            const isFinalized = getRowAmounts(row).isFinalized;
            return (
              <Badge
                variant={isFinalized ? 'ok' : 'neutral'}
                data-testid={`payroll-status-${row.employee_id}`}
              >
                {isFinalized ? 'Final' : 'Draf'}
              </Badge>
            );
          },
        },
        {
          key: 'actions',
          header: 'Aksi',
          sticky: true,
          render: (row) => {
            const amounts = getRowAmounts(row);
            return amounts.isFinalized ? (
              <div className="flex items-center gap-2">
                <span
                  role="img"
                  aria-label={`Payroll sudah final untuk ${row.employee.name}`}
                  title={`Payroll sudah final untuk ${row.employee.name}`}
                  data-testid={`finalized-badge-row-${row.employee_id}`}
                  className="inline-flex h-9 w-9 items-center justify-center text-emerald-700 dark:text-emerald-400"
                >
                  <BadgeCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  className="h-9 w-9 p-0"
                  aria-label={`Detail payroll ${row.employee.name}`}
                  title={`Detail payroll ${row.employee.name}`}
                  data-testid={`detail-payroll-row-${row.employee_id}`}
                  onClick={() => setDetailRow(row)}
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  className="h-9 w-9 p-0"
                  disabled={mutating || amounts.totalNet < 0}
                  aria-label={`Simpan payroll ${row.employee.name}`}
                  title={`Simpan payroll ${row.employee.name}`}
                  data-testid={`save-payroll-row-${row.employee_id}`}
                  onClick={() => triggerRowAction('save', row)}
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  className="h-9 w-9 p-0"
                  disabled={mutating || amounts.totalNet < 0}
                  aria-label={`Finalisasi payroll ${row.employee.name}`}
                  title={`Finalisasi payroll ${row.employee.name}`}
                  data-testid={`finalize-payroll-row-${row.employee_id}`}
                  onClick={() => triggerRowAction('finalize', row)}
                >
                  <CheckCircle className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            );
          },
        },
      ];
    }

    return [
      {
        key: 'number',
        header: 'No',
        render: (_row, index) => index + 1,
      },
      {
        key: 'employee',
        header: 'Nama / Jabatan',
        render: (row) => (
          <div className="min-w-40">
            <div className="font-semibold text-foreground">
              {row.employee.name}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
              <span>{row.employee.employee_position?.name ?? '-'}</span>
              <span aria-hidden="true">·</span>
              <span data-testid={`payroll-attendance-${row.employee_id}`}>
                Hadir {row.attendance_days}/{row.effective_work_days} hr
              </span>
              {row.employee.tax_status?.code && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{row.employee.tax_status.code}</span>
                </>
              )}
            </div>
          </div>
        ),
      },
      {
        key: 'base_salary',
        header: 'Pokok',
        render: (row) => (
          <span
            className="font-medium"
            data-testid={`payroll-base-salary-${row.employee_id}`}
          >
            {formatCapitalIdr(row.base_salary)}
          </span>
        ),
      },
      {
        key: 'position_allowance',
        header: 'Tunjangan',
        render: (row) => (
          <span data-testid={`payroll-position-allowance-${row.employee_id}`}>
            {formatCapitalIdr(row.employee.payroll_grade?.position_allowance ?? 0)}
          </span>
        ),
      },
      {
        key: 'bpjs_kesehatan',
        header: 'KS',
        render: (row) => formatCapitalIdr(row.bpjs_kesehatan),
      },
      {
        key: 'bpjs_ketenagakerjaan',
        header: 'KT',
        render: (row) => formatCapitalIdr(row.bpjs_ketenagakerjaan),
      },
      {
        key: 'bonus',
        header: 'Bonus',
        render: (row) => {
          const amounts = getRowAmounts(row);
          const draft = drafts[row.employee_id] ?? {
            bonus: formatRawDecimal(row.bonus),
            overtime: formatRawDecimal(row.overtime),
            deduction: formatRawDecimal(row.deduction),
            thr: formatRawDecimal(row.thr),
          };
          return amounts.isFinalized ? (
            <span className="block w-24 text-right">
              {formatCapitalIdr(amounts.bonus)}
            </span>
          ) : (
            <DecimalInput
              id={`payroll-bonus-${row.employee_id}`}
              aria-label={`Bonus ${row.employee.name}`}
              className="h-8 w-24 text-right text-xs"
              placeholder="0"
              value={draft.bonus}
              onChange={(value) =>
                updateDraftField(row.employee_id, 'bonus', value)
              }
            />
          );
        },
      },
      {
        key: 'overtime',
        header: 'Lembur',
        render: (row) => {
          const amounts = getRowAmounts(row);
          const draft = drafts[row.employee_id] ?? {
            bonus: formatRawDecimal(row.bonus),
            overtime: formatRawDecimal(row.overtime),
            deduction: formatRawDecimal(row.deduction),
            thr: formatRawDecimal(row.thr),
          };
          return amounts.isFinalized ? (
            <span className="block w-24 text-right">
              {formatCapitalIdr(amounts.overtime)}
            </span>
          ) : (
            <DecimalInput
              id={`payroll-overtime-${row.employee_id}`}
              aria-label={`Lembur ${row.employee.name}`}
              className="h-8 w-24 text-right text-xs"
              placeholder="0"
              value={draft.overtime}
              onChange={(value) =>
                updateDraftField(row.employee_id, 'overtime', value)
              }
            />
          );
        },
      },
      {
        key: 'deduction',
        header: 'Potongan',
        render: (row) => {
          const amounts = getRowAmounts(row);
          const draft = drafts[row.employee_id] ?? {
            bonus: formatRawDecimal(row.bonus),
            overtime: formatRawDecimal(row.overtime),
            deduction: formatRawDecimal(row.deduction),
            thr: formatRawDecimal(row.thr),
          };
          return amounts.isFinalized ? (
            <span className="block w-24 text-right">
              {formatCapitalIdr(amounts.deduction)}
            </span>
          ) : (
            <DecimalInput
              id={`payroll-deduction-${row.employee_id}`}
              aria-label={`Potongan ${row.employee.name}`}
              className="h-8 w-24 text-right text-xs"
              placeholder="0"
              value={draft.deduction}
              onChange={(value) =>
                updateDraftField(row.employee_id, 'deduction', value)
              }
            />
          );
        },
      },
      {
        key: 'thr',
        header: 'THR',
        render: (row) => {
          const amounts = getRowAmounts(row);
          const draft = drafts[row.employee_id] ?? {
            bonus: formatRawDecimal(row.bonus),
            overtime: formatRawDecimal(row.overtime),
            deduction: formatRawDecimal(row.deduction),
            thr: formatRawDecimal(row.thr),
          };
          return amounts.isFinalized ? (
            <span className="block w-24 text-right">
              {formatCapitalIdr(amounts.thr)}
            </span>
          ) : (
            <DecimalInput
              id={`payroll-thr-${row.employee_id}`}
              aria-label={`THR ${row.employee.name}`}
              className="h-8 w-24 text-right text-xs"
              placeholder="0"
              value={draft.thr}
              onChange={(value) =>
                updateDraftField(row.employee_id, 'thr', value)
              }
            />
          );
        },
      },
      {
        key: 'pph21',
        header: 'PPh 21',
        render: (row) => {
          const amounts = getRowAmounts(row);
          return (
            <span
              className="font-medium text-amber-700 dark:text-amber-400"
              data-testid={`payroll-pph21-${row.employee_id}`}
            >
              {formatCapitalIdr(amounts.pph21)}
            </span>
          );
        },
      },
      {
        key: 'total_net',
        header: 'Total',
        render: (row) => (
          <span
            className="font-bold text-foreground"
            data-testid={`payroll-total-net-${row.employee_id}`}
          >
            {formatCapitalIdr(getRowAmounts(row).totalNet)}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (row) => {
          const isFinalized = getRowAmounts(row).isFinalized;
          return (
            <Badge
              variant={isFinalized ? 'ok' : 'neutral'}
              data-testid={`payroll-status-${row.employee_id}`}
            >
              {isFinalized ? 'Final' : 'Draf'}
            </Badge>
          );
        },
      },
      {
        key: 'actions',
        header: 'Aksi',
        sticky: true,
        render: (row) => {
          const amounts = getRowAmounts(row);
          return amounts.isFinalized ? (
            <div className="flex items-center gap-2">
              <span
                role="img"
                aria-label={`Payroll sudah final untuk ${row.employee.name}`}
                title={`Payroll sudah final untuk ${row.employee.name}`}
                data-testid={`finalized-badge-row-${row.employee_id}`}
                className="inline-flex h-9 w-9 items-center justify-center text-emerald-700 dark:text-emerald-400"
              >
                <BadgeCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <Button
                type="button"
                variant="secondary"
                className="h-9 w-9 p-0"
                aria-label={`Detail payroll ${row.employee.name}`}
                title={`Detail payroll ${row.employee.name}`}
                data-testid={`detail-payroll-row-${row.employee_id}`}
                onClick={() => setDetailRow(row)}
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                className="h-9 w-9 p-0"
                disabled={mutating || amounts.totalNet < 0}
                aria-label={`Simpan payroll ${row.employee.name}`}
                title={`Simpan payroll ${row.employee.name}`}
                data-testid={`save-payroll-row-${row.employee_id}`}
                onClick={() => triggerRowAction('save', row)}
              >
                <Save className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="primary"
                className="h-9 w-9 p-0"
                disabled={mutating || amounts.totalNet < 0}
                aria-label={`Finalisasi payroll ${row.employee.name}`}
                title={`Finalisasi payroll ${row.employee.name}`}
                data-testid={`finalize-payroll-row-${row.employee_id}`}
                onClick={() => triggerRowAction('finalize', row)}
              >
                <CheckCircle className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          );
        },
      },
    ];
  }, [activeTab, drafts, mutating]);

  if (companyLoading) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Memuat data perusahaan...
      </p>
    );
  }

  if (companyError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {companyError}
      </p>
    );
  }

  if (!company) {
    return (
      <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        Pilih perusahaan aktif untuk melihat data payroll.
      </p>
    );
  }

  const activeCompany =
    workspace && workspace.company.id === company.id ? workspace.company : company;

  return (
    <>
      <section
        className="mx-auto flex h-[calc(100dvh-12rem)] min-h-0 min-w-0 w-full max-w-340 flex-col landscape:max-[900px]:h-[calc(100dvh-8rem)]"
        aria-label={`Input payroll ${company.name}`}
        data-testid="input-payroll-page"
      >
        <CardHeader
          eyebrow="CHO / Kelola penggajian"
          title="Input payroll"
        />

        <div
          role="tablist"
          aria-label="Input Payroll Tabs"
          data-testid="input-payroll-tabs"
          className="mb-3 flex shrink-0 flex-wrap items-end gap-1 border-b border-border pl-1"
        >
          {PAYROLL_TABS.map((tab) => {
            const isSelected = tab.key === activeTab;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`input-payroll-tab-${tab.key}`}
                onClick={() => {
                  clearError();
                  setActiveTab(tab.key);
                  setPendingAction(null);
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

        {error && (
          <div
            role="alert"
            className="mb-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm text-primary"
          >
            {error}
          </div>
        )}

        <div
          data-testid="input-payroll-period-cutoff"
          className="mb-3 grid shrink-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-end gap-2 sm:mb-4 sm:grid-cols-[minmax(14rem,1fr)_minmax(0,2fr)] sm:gap-3"
        >
          <div className="flex min-w-0 items-end gap-1.5">
            <div className="min-w-0 flex-1">
              <TextInput
                id="input-payroll-period"
                label="Periode Bulan"
                labelPlacement="top"
                type="month"
                className="min-w-0 cursor-pointer"
                value={period}
                onChange={(event) => {
                  if (!event.target.value) return;
                  clearError();
                  setPeriod(event.target.value);
                }}
              />
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="secondary"
                aria-label="Periode bulan sebelumnya"
                title="Periode bulan sebelumnya"
                data-testid="input-payroll-period-prev"
                className="h-9 w-9 border border-border px-0"
                onClick={() => {
                  clearError();
                  setPeriod((previous) => stepPeriodMonth(previous, -1));
                }}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="secondary"
                aria-label="Periode bulan berikutnya"
                title="Periode bulan berikutnya"
                data-testid="input-payroll-period-next"
                className="h-9 w-9 border border-border px-0"
                onClick={() => {
                  clearError();
                  setPeriod((previous) => stepPeriodMonth(previous, 1));
                }}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <div
            data-testid="input-payroll-cutoff-info"
            className="flex min-h-10 min-w-0 flex-col justify-center gap-1 rounded-lg border border-border bg-card px-2 py-2 text-[10px] sm:px-3.5 sm:text-xs"
          >
            <span className="truncate font-semibold text-foreground">
              Cutoff Periode (Tgl {workspace?.cutoff_day ?? 22})
            </span>
            <span className="break-words text-muted-foreground">
              {workspace
                ? `${formatDateValue(workspace.cutoff_start_date)} s/d ${formatDateValue(workspace.cutoff_end_date)} · Efektif ${workspace.effective_work_days} hari kerja`
                : 'Memuat rentang absensi...'}
            </span>
          </div>
        </div>

        <div
          data-testid="input-payroll-desktop-summary"
          className="mb-4 hidden shrink-0 sm:block landscape:max-[900px]:hidden"
        >
          <SummaryBanner
            label={
              activeTab === 'outlet'
                ? `Total Net Payroll Outlet (${totalsSummary.finalizedCount}/${totalsSummary.totalEmployees} Karyawan Final)`
                : `Total Net Payroll (${totalsSummary.finalizedCount}/${totalsSummary.totalEmployees} Karyawan Final · PPh 21: ${formatCapitalIdr(totalsSummary.totalPph21)})`
            }
            value={formatCapitalIdr(totalsSummary.totalNet)}
            testId="input-payroll-summary-banner"
          />
        </div>

        <div className="mb-2 flex shrink-0 items-start gap-2">
          <div className="min-w-0 flex-1">
            <DataTableSearch
              searchValue={search}
              onSearchChange={setSearch}
              searchLabel="Cari karyawan payroll"
              searchPlaceholder="Cari nama, jabatan, atau kode absensi..."
              searchTestId="input-payroll-search"
            />
          </div>
          {summaryHidden && (
            <button
              type="button"
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-border bg-background px-2 text-xs font-medium text-foreground hover:bg-muted"
              aria-label="Tampilkan ringkasan payroll"
              title="Tampilkan ringkasan payroll"
              data-testid="input-payroll-show-summary"
              onClick={() => setSummaryHidden(false)}
            >
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
              Total
            </button>
          )}
        </div>

        <div
          data-testid="input-payroll-table-area"
          className={`min-h-0 min-w-0 flex-1 pb-0 ${
            !summaryHidden && summaryPosition === 'bottom'
              ? 'max-sm:pb-32 landscape:max-[900px]:pb-32'
              : ''
          }`}
        >
          {loading && companyRows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Memuat data payroll karyawan...
            </p>
          ) : (
            <DataTable
              columns={columns}
              data={displayedRows}
              rowKey={(row) => row.employee_id}
              stickyHeader
              scrollContainerClassName="landscape:max-[900px]:!max-h-[calc(100dvh-8rem)]"
              showSearch={false}
              scrollTestId="input-payroll-table-scroll"
              emptyMessage={
                search.trim()
                  ? 'Tidak ada karyawan yang cocok dengan pencarian.'
                  : 'Belum ada data karyawan aktif untuk perusahaan dan periode ini.'
              }
              emptyTestId="input-payroll-empty"
            />
          )}
        </div>
      </section>

      {!summaryHidden && (
        <div
          data-testid="input-payroll-mobile-summary"
          className={`fixed inset-x-3 z-20 hidden rounded-xl border border-primary/30 bg-background/95 shadow-xl backdrop-blur max-sm:block landscape:max-[900px]:block ${
            summaryPosition === 'top' ? 'top-28' : 'bottom-3'
          }`}
        >
          <div className="flex items-center gap-1.5 px-2 py-2">
            <button
              type="button"
              className="flex h-9 w-8 shrink-0 touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted active:cursor-grabbing"
              aria-label="Seret ringkasan payroll ke bagian atas atau bawah"
              title="Seret untuk memindahkan"
              data-testid="input-payroll-summary-drag-handle"
              onPointerDown={startSummaryDrag}
              onPointerUp={finishSummaryDrag}
              onPointerCancel={() => {
                summaryDragStartY.current = null;
              }}
            >
              <GripVertical className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
              aria-expanded={!summaryMinimized}
              aria-controls="input-payroll-mobile-summary-details"
              aria-label={
                summaryMinimized
                  ? 'Tampilkan rincian ringkasan payroll'
                  : 'Minimalkan ringkasan payroll'
              }
              data-testid="input-payroll-mobile-summary-toggle"
              onClick={() => setSummaryMinimized((minimized) => !minimized)}
            >
              <span className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Total Net Payroll
                </span>
                <strong
                  className="block truncate text-base font-bold text-primary"
                  data-testid="input-payroll-mobile-summary-value"
                >
                  {formatCapitalIdr(totalsSummary.totalNet)}
                </strong>
              </span>
              {summaryMinimized ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-primary hover:bg-muted"
              aria-label={
                summaryPosition === 'bottom'
                  ? 'Pindahkan ringkasan ke atas'
                  : 'Pindahkan ringkasan ke bawah'
              }
              title={
                summaryPosition === 'bottom'
                  ? 'Pindahkan ke atas'
                  : 'Pindahkan ke bawah'
              }
              data-testid="input-payroll-summary-dock-toggle"
              onClick={() =>
                setSummaryPosition((position) =>
                  position === 'bottom' ? 'top' : 'bottom'
                )
              }
            >
              {summaryPosition === 'bottom' ? (
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
              aria-label="Sembunyikan ringkasan payroll"
              title="Sembunyikan ringkasan"
              data-testid="input-payroll-summary-hide"
              onClick={() => setSummaryHidden(true)}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          {!summaryMinimized && (
            <div
              id="input-payroll-mobile-summary-details"
              data-testid="input-payroll-mobile-summary-details"
              className="border-t border-border px-4 py-2 text-xs text-muted-foreground"
            >
              {totalsSummary.finalizedCount}/{totalsSummary.totalEmployees}{' '}
              Karyawan Final
              <span aria-hidden="true"> · </span>
              PPh 21: {formatCapitalIdr(totalsSummary.totalPph21)}
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        isOpen={pendingAction !== null}
        title={
          pendingAction?.mode === 'finalize'
            ? 'Konfirmasi Finalisasi Payroll'
            : 'Konfirmasi Simpan Draf Payroll'
        }
        message={
          pendingAction ? (
            <div className="space-y-1.5">
              <p>
                {pendingAction.mode === 'finalize'
                  ? `Finalisasi payroll untuk ${pendingAction.row.employee.name} pada periode ${period}? Setelah difinalisasi, baris ini akan terkunci.`
                  : `Simpan draf payroll untuk ${pendingAction.row.employee.name} pada periode ${period}?`}
              </p>
              <p className="text-xs font-medium text-foreground">
                PPh 21: {formatCapitalIdr(pendingAction.previewPph21)} · Total
                Net: {formatCapitalIdr(pendingAction.previewTotalNet)}
              </p>
            </div>
          ) : (
            ''
          )
        }
        confirmLabel={
          pendingAction?.mode === 'finalize' ? 'Ya, Finalisasi' : 'Ya, Simpan'
        }
        loading={mutating}
        testId="input-payroll-confirm-dialog"
        onConfirm={handleConfirmPendingAction}
        onCancel={() => setPendingAction(null)}
      />

      <PayrollDetailModal
        isOpen={activeDetailRow !== null}
        row={activeDetailRow}
        company={activeCompany}
        period={workspace?.period ?? period}
        cutoffStartDate={workspace?.cutoff_start_date}
        cutoffEndDate={workspace?.cutoff_end_date}
        onClose={() => setDetailRow(null)}
      />
    </>
  );
}
