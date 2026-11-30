import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  Company,
  PayrollWorkspaceData,
  PayrollWorkspaceRow,
  SaveEmployeePayrollPayload,
} from '../api/client';
import * as choResources from '../lib/choResources';
import * as menuCompany from '../lib/useMenuCompany';
import ChoInputPayrollPage from '../pages/menu/CHO/INPUT_PENGGAJIAN/input-payroll';

const activeCompany: Company = {
  id: 1,
  name: 'CV Aktif',
  series: 1,
};

function makeRow(
  employeeId: number,
  companyId: number,
  name: string
): PayrollWorkspaceRow {
  return {
    employee_id: employeeId,
    employee: {
      id: employeeId,
      company_id: companyId,
      name,
      employee_position: { id: 1, name: 'Analis' },
      payroll_grade: {
        id: 1,
        grade: 1,
        sub_grade: 'A',
        base_salary: 5_000_000,
        position_allowance: 750_000,
        total_gross: 5_750_000,
        bpjs_kesehatan_company: 0,
        bpjs_kesehatan_employee: 0,
        bpjs_ketenagakerjaan_company: 0,
        bpjs_ketenagakerjaan_employee: 0,
        net_employee_received: 5_750_000,
        total_company_cost: 5_750_000,
      },
      tax_status: { id: 1, code: 'TK/0', name: 'TK/0' },
    },
    payroll_item_id: null,
    payroll_run_id: null,
    payroll_group: 'office',
    attendance_days: 20,
    effective_work_days: 20,
    base_salary: 5_000_000,
    bpjs_kesehatan: 50_000,
    bpjs_ketenagakerjaan: 100_000,
    bonus: 0,
    overtime: 0,
    deduction: 0,
    thr: 0,
    pph21: 0,
    total_net: 4_850_000,
    status: 'draft',
  };
}

describe('CHO Input Payroll page', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('scopes payroll rows to the active company and keeps inline row saves working', async () => {
    const companyRow = makeRow(101, activeCompany.id, 'Nadia Aktif');
    const finalizedRow = {
      ...makeRow(102, activeCompany.id, 'Pegawai Final'),
      payroll_item_id: 902,
      status: 'finalized' as const,
    };
    const otherCompanyRow = makeRow(201, 2, 'Nama Perusahaan Lain');
    const workspace: PayrollWorkspaceData = {
      period: '2026-01',
      period_date: '2026-01-01',
      cutoff_start_date: '2025-12-21',
      cutoff_end_date: '2026-01-22',
      cutoff_day: 22,
      period_start_day: 21,
      effective_work_days: 20,
      company: activeCompany,
      payroll_run: null,
      rows: [companyRow, finalizedRow, otherCompanyRow],
    };
    const saveRow = vi.fn(
      async (_payload: SaveEmployeePayrollPayload) => null
    );

    vi.spyOn(menuCompany, 'useMenuCompany').mockReturnValue({
      company: activeCompany,
      companies: [activeCompany],
      loading: false,
      error: null,
    });
    const workspaceHook = vi
      .spyOn(choResources, 'usePayrollWorkspaceResource')
      .mockReturnValue({
        workspace,
        rows: workspace.rows,
        loading: false,
        mutating: false,
        error: null,
        clearError: vi.fn(),
        saveRow,
        finalizeRow: vi.fn(async () => null),
      });

    render(<ChoInputPayrollPage />);

    expect(await screen.findByText('Nadia Aktif')).toBeInTheDocument();
    expect(screen.getByText('Tunjangan')).toBeInTheDocument();
    expect(screen.getByTestId('payroll-position-allowance-101')).toHaveTextContent(
      '750.000'
    );
    expect(screen.queryByText('Nama Perusahaan Lain')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Pilih Perusahaan')).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('input-payroll-tab-all')
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(
        'Kelola bonus, lembur, potongan, THR, PPh 21, dan finalisasi payroll per periode'
      )
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('input-payroll-table-scroll')).toBeInTheDocument();
    const periodInput = within(
      screen.getByTestId('input-payroll-page')
    ).getByLabelText('Periode Bulan') as HTMLInputElement;
    expect(periodInput.type).toBe('month');
    expect(periodInput.value).toMatch(/^\d{4}-\d{2}$/);
    expect(screen.getByTestId('input-payroll-page')).toHaveClass(
      'landscape:max-[900px]:h-[calc(100dvh-8rem)]'
    );
    expect(screen.getByTestId('input-payroll-table-scroll')).toHaveClass(
      'landscape:max-[900px]:!max-h-[calc(100dvh-8rem)]'
    );
    expect(screen.getByTestId('input-payroll-mobile-summary')).toHaveClass(
      'landscape:max-[900px]:block'
    );
    expect(screen.getByTestId('input-payroll-desktop-summary')).toHaveClass(
      'landscape:max-[900px]:hidden'
    );
    expect(screen.getByTestId('input-payroll-table-area')).toHaveClass(
      'landscape:max-[900px]:pb-32'
    );
    expect(screen.getByTestId('input-payroll-period-cutoff')).toHaveClass(
      'grid-cols-[minmax(0,1fr)_minmax(0,1fr)]'
    );
    expect(screen.getByTestId('input-payroll-mobile-summary')).toHaveClass(
      'fixed',
      'bottom-3',
      'z-20',
      'hidden',
      'landscape:max-[900px]:block'
    );
    expect(workspaceHook).toHaveBeenCalledWith(
      true,
      activeCompany.id,
      expect.stringMatching(/^\d{4}-\d{2}$/)
    );

    const mobileSummaryToggle = screen.getByTestId(
      'input-payroll-mobile-summary-toggle'
    );
    expect(mobileSummaryToggle).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(mobileSummaryToggle);
    expect(mobileSummaryToggle).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByTestId('input-payroll-mobile-summary-details')
    ).not.toBeInTheDocument();
    fireEvent.click(mobileSummaryToggle);
    expect(mobileSummaryToggle).toHaveAttribute('aria-expanded', 'true');

    const summaryWidget = screen.getByTestId('input-payroll-mobile-summary');
    const dragHandle = screen.getByTestId(
      'input-payroll-summary-drag-handle'
    );
    vi.stubGlobal('innerHeight', 360);
    Object.defineProperty(dragHandle, 'setPointerCapture', {
      value: vi.fn(),
    });
    fireEvent(
      dragHandle,
      new MouseEvent('pointerdown', { bubbles: true, clientY: 330 })
    );
    fireEvent(
      dragHandle,
      new MouseEvent('pointerup', { bubbles: true, clientY: 220 })
    );
    expect(summaryWidget).toHaveClass('top-28');
    expect(screen.getByTestId('input-payroll-table-area')).not.toHaveClass(
      'landscape:max-[900px]:pb-32'
    );

    fireEvent(
      dragHandle,
      new MouseEvent('pointerdown', { bubbles: true, clientY: 30 })
    );
    fireEvent(
      dragHandle,
      new MouseEvent('pointerup', { bubbles: true, clientY: 140 })
    );
    expect(summaryWidget).toHaveClass('bottom-3');
    expect(screen.getByTestId('input-payroll-table-area')).toHaveClass(
      'landscape:max-[900px]:pb-32'
    );
    fireEvent.click(screen.getByTestId('input-payroll-summary-dock-toggle'));
    expect(summaryWidget).toHaveClass('top-28');
    fireEvent.click(screen.getByTestId('input-payroll-summary-hide'));
    expect(
      screen.queryByTestId('input-payroll-mobile-summary')
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('input-payroll-show-summary'));
    expect(
      screen.getByTestId('input-payroll-mobile-summary')
    ).toHaveClass('top-28');

    const page = screen.getByTestId('input-payroll-page');
    fireEvent.change(within(page).getByLabelText('Bonus Nadia Aktif'), {
      target: { value: '125000' },
    });
    const saveButton = within(page).getByTestId('save-payroll-row-101');
    expect(saveButton).toHaveAccessibleName('Simpan payroll Nadia Aktif');
    expect(saveButton).toHaveAttribute('title', 'Simpan payroll Nadia Aktif');
    expect(
      within(page).getByTestId('finalize-payroll-row-101')
    ).toHaveAccessibleName('Finalisasi payroll Nadia Aktif');
    expect(
      within(page).getByTestId('finalized-badge-row-102')
    ).toHaveAccessibleName('Payroll sudah final untuk Pegawai Final');
    fireEvent.click(saveButton);

    const confirmation = await screen.findByTestId(
      'input-payroll-confirm-dialog'
    );
    fireEvent.click(
      within(confirmation).getByRole('button', { name: 'Ya, Simpan' })
    );

    await waitFor(() => {
      expect(saveRow).toHaveBeenCalledWith(
        expect.objectContaining({
          company_id: activeCompany.id,
          employee_id: companyRow.employee_id,
          bonus: 125000,
        })
      );
    });
  });
});
