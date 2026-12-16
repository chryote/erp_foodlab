import { createRef } from 'react';
import {
  act,
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  CascadingHorizontalMenu,
  CrudModal,
  DataTable,
  HorizontalMenu,
  HorizontalMenuCard,
  ModuleLauncherCard,
  PageHeader,
  SummaryBanner,
  ThemeToggle,
} from '@/components/ui';
import { initializeTheme } from '@/lib/theme';

describe('Reusable UI Components (src/components/ui)', () => {
  it('forwards Button refs to the native button element', () => {
    const buttonRef = createRef<HTMLButtonElement>();

    render(
      <Button ref={buttonRef} variant="primary">
        Ref target
      </Button>
    );

    expect(buttonRef.current).toBe(screen.getByRole('button', { name: 'Ref target' }));
  });

  it('renders ModuleLauncherCard with text-only title and compact 50% smaller height', () => {
    const onClick = vi.fn();
    render(
      <ModuleLauncherCard
        code="CFO"
        title="CFO (Keuangan)"
        accent="cfo"
        isSelected={true}
        onClick={onClick}
      />
    );

    const button = screen.getByTestId('module-card-CFO');
    expect(button).toHaveTextContent('CFO (Keuangan)');
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button.querySelector('svg')).toBeNull();

    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders reusable Card, CardHeader, Button, Badge, and DataTable', () => {
    const rows = [{ id: 'DOC-1', name: 'Laporan Kas', status: 'Verified' }];
    render(
      <Card>
        <CardHeader
          eyebrow="MODUL"
          title="Ringkasan"
          actions={<Button variant="primary">Tambah</Button>}
        />
        <DataTable
          columns={[
            { key: 'id', header: 'ID', render: (r) => r.id },
            { key: 'name', header: 'Nama', render: (r) => r.name },
            {
              key: 'status',
              header: 'Status',
              render: (r) => <Badge variant="ok">{r.status}</Badge>,
            },
          ]}
          data={rows}
          rowKey={(r) => r.id}
        />
      </Card>
    );

    expect(screen.getByText('Ringkasan')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tambah' })).toBeInTheDocument();
    expect(screen.getByText('Laporan Kas')).toBeInTheDocument();
    expect(screen.getByText('Verified')).toBeInTheDocument();
  });

  it.each([false, true])(
    'shows only the loading state for an empty table (stickyHeader=%s)',
    (stickyHeader) => {
      const rows: Array<{ id: number; name: string }> = [];
      render(
        <DataTable
          columns={[{ key: 'name', header: 'Nama', render: (row) => row.name }]}
          data={rows}
          rowKey={(row) => row.id}
          stickyHeader={stickyHeader}
          isLoading
          loadingMessage="Memuat daftar..."
          emptyMessage="Belum ada data."
        />
      );

      expect(screen.getByRole('status')).toHaveTextContent('Memuat daftar...');
      expect(screen.queryByText('Belum ada data.')).not.toBeInTheDocument();
    }
  );

  it('renders reusable HorizontalMenuCard and HorizontalMenu with text-only items', () => {
    const onSelect = vi.fn();
    const items = [
      { code: 'INPUT_MODAL', title: 'Input Modal' },
      { code: 'NERACA', title: 'Neraca' },
    ];

    render(
      <>
        <HorizontalMenuCard
          code="STANDALONE"
          title="Standalone Menu"
          isSelected={true}
        />
        <HorizontalMenu
          items={items}
          selectedCode="INPUT_MODAL"
          onSelect={onSelect}
        />
      </>
    );

    const standalone = screen.getByTestId('horizontal-menu-card-STANDALONE');
    expect(standalone).toHaveTextContent('Standalone Menu');
    expect(standalone).toHaveAttribute('aria-pressed', 'true');

    const modalCard = screen.getByTestId('horizontal-menu-card-INPUT_MODAL');
    const neracaCard = screen.getByTestId('horizontal-menu-card-NERACA');
    expect(modalCard).toHaveAttribute('aria-pressed', 'true');
    expect(neracaCard).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(neracaCard);
    expect(onSelect).toHaveBeenCalledWith({ code: 'NERACA', title: 'Neraca' });
  });

  it('renders CascadingHorizontalMenu and expands child submenu row on selection', () => {
    const items = [
      {
        code: 'INPUT_MODAL',
        title: 'Input Modal',
        children: [
          { code: 'PERUSAHAAN', title: 'Perusahaan' },
          {
            code: 'DAFTAR_KAPITAL_PERUSAHAAN',
            title: 'Daftar Kapital Perusahaan',
          },
        ],
      },
      { code: 'NERACA', title: 'Neraca' },
    ];

    render(<CascadingHorizontalMenu items={items} />);

    expect(
      screen.queryByTestId('horizontal-submenu-INPUT_MODAL')
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('horizontal-menu-card-INPUT_MODAL'));

    expect(
      screen.getByTestId('horizontal-submenu-INPUT_MODAL')
    ).toBeInTheDocument();
    expect(screen.getByText('Perusahaan')).toBeInTheDocument();
    expect(screen.getByText('Daftar Kapital Perusahaan')).toBeInTheDocument();
  });

  it('renders reusable CrudModal and triggers create, update, delete, filter, and pagination', async () => {
    const onCreate = vi.fn();
    const onUpdate = vi.fn();
    const onDelete = vi.fn();
    const onClose = vi.fn();
    const onRowAction = vi.fn();

    render(
      <CrudModal
        isOpen={true}
        title="Manajemen Perusahaan"
        pageSize={2}
        fields={[{ key: 'name', label: 'Nama Perusahaan' }]}
        rowActions={[
          {
            key: 'stakeholder',
            label: 'Input Pemegang Saham',
            testId: (row) => `stakeholder-row-${row.id}`,
            onClick: onRowAction,
          },
        ]}
        items={[
          { id: 10, name: 'PT. Contoh Satu' },
          { id: 11, name: 'PT. Contoh Dua' },
          { id: 12, name: 'PT. Contoh Tiga' },
        ]}
        onClose={onClose}
        onCreate={onCreate}
        onUpdate={onUpdate}
        onDelete={onDelete}
      />
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('PT. Contoh Satu')).toBeInTheDocument();
    expect(screen.getByText('PT. Contoh Dua')).toBeInTheDocument();
    expect(screen.queryByText('PT. Contoh Tiga')).not.toBeInTheDocument();
    expect(screen.getByTestId('crud-modal-pagination-info')).toHaveTextContent(
      'Halaman 1 dari 2 (3 data)'
    );

    // Custom reusable row action button in Aksi column (horizontal, Edit/Hapus smaller)
    const actionsRow = screen.getByTestId('actions-row-10');
    expect(actionsRow).toHaveClass('flex-nowrap', 'whitespace-nowrap');
    expect(screen.getByTestId('edit-row-10')).toHaveClass('h-7', 'text-xs');
    expect(screen.getByTestId('delete-row-10')).toHaveClass('h-7', 'text-xs');
    expect(screen.getByTestId('stakeholder-row-10')).not.toHaveClass('h-7');
    fireEvent.click(screen.getByTestId('stakeholder-row-10'));
    expect(onRowAction).toHaveBeenCalledWith({
      id: 10,
      name: 'PT. Contoh Satu',
    });

    // Navigate to page 2
    fireEvent.click(screen.getByTestId('crud-modal-pagination-next'));
    expect(screen.getByText('PT. Contoh Tiga')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('crud-modal-pagination-prev'));

    const nameInput = screen.getByLabelText('Nama Perusahaan');
    fireEvent.change(nameInput, { target: { value: 'PT. Contoh Empat' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tambah' }));
    expect(onCreate).not.toHaveBeenCalled();
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('confirm-dialog-cancel'));
    expect(onCreate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Tambah' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() => {
      expect(onCreate).toHaveBeenCalledWith({
        name: 'PT. Contoh Empat',
      });
    });

    fireEvent.click(screen.getByTestId('edit-row-10'));
    fireEvent.change(nameInput, { target: { value: 'PT. Contoh Satu Revisi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Perbarui' }));
    expect(onUpdate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('confirm-dialog-cancel'));
    expect(onUpdate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Perbarui' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() => {
      expect(onUpdate).toHaveBeenCalledWith(10, {
        name: 'PT. Contoh Satu Revisi',
      });
    });

    fireEvent.click(screen.getByTestId('delete-row-10'));
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('confirm-dialog-cancel'));
    expect(onDelete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('delete-row-10'));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    expect(onDelete).toHaveBeenCalledWith(10);
  });

  it('renders CrudModal as a page with lazy-load rows and no pagination', () => {
    render(
      <CrudModal
        isOpen
        pageMode
        title="Master Packing"
        fields={[{ key: 'name', label: 'Nama Item', sortable: true }]}
        items={[]}
        displayItems={[
          { id: 1, name: 'Item pertama' },
          { id: 2, name: 'Item kedua' },
        ]}
        hasMore
        onLoadMore={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByTestId('crud-modal-page')).toBeInTheDocument();
    expect(screen.getByText('Item pertama')).toBeInTheDocument();
    expect(screen.getByText('Item kedua')).toBeInTheDocument();
    expect(screen.getByTestId('crud-modal-table-panel')).toBeInTheDocument();
    expect(
      screen.getByTestId('crud-modal-table-scroll-sentinel')
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('crud-modal-pagination-info')
    ).not.toBeInTheDocument();
  });

  it('uses icon actions and a sticky action column in page mode', () => {
    render(
      <CrudModal
        isOpen
        pageMode
        hideRowNumber
        title="Master"
        fields={[{ key: 'name', label: 'Nama' }]}
        items={[{ id: 1, name: 'Contoh' }]}
        onClose={vi.fn()}
      />
    );

    expect(screen.queryByRole('columnheader', { name: 'No' })).not.toBeInTheDocument();
    expect(screen.getByTestId('edit-row-1')).toHaveClass('h-9', 'w-9', 'p-0');
    expect(screen.getByTestId('delete-row-1')).toHaveClass('h-9', 'w-9', 'p-0');
    expect(screen.getByTestId('edit-row-1').querySelector('svg')).toBeInTheDocument();
    expect(screen.getByTestId('delete-row-1').querySelector('svg')).toBeInTheDocument();
    expect(screen.getByTestId('edit-row-1').closest('td')).toHaveClass(
      'sticky',
      'right-0'
    );
    expect(screen.getByTestId('crud-modal-form-panel')).not.toHaveClass(
      'rounded-xl',
      'border',
      'bg-muted/25'
    );
  });

  it('closes the mobile edit form when cancelling an edit', () => {
    const originalWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: 390,
    });

    render(
      <CrudModal
        isOpen
        pageMode
        title="Master"
        fields={[{ key: 'name', label: 'Nama' }]}
        items={[{ id: 1, name: 'Contoh' }]}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('edit-row-1'));
    expect(screen.getByTestId('crud-modal-mobile-form-backdrop')).toBeInTheDocument();
    fireEvent.click(
      within(screen.getByTestId('crud-modal-mobile-form')).getByRole('button', {
        name: 'Batal',
      })
    );
    expect(
      screen.queryByTestId('crud-modal-mobile-form-backdrop')
    ).not.toBeInTheDocument();

    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: originalWidth,
    });
  });

  it('renders reusable CrudModal with select and number fields', async () => {
    const onCreate = vi.fn();
    const onUpdate = vi.fn();
    const onDelete = vi.fn();
    const onClose = vi.fn();

    render(
      <CrudModal
        isOpen={true}
        title="Daftar Kapital Perusahaan"
        fields={[
          {
            key: 'company_id',
            label: 'Perusahaan',
            type: 'select',
            placeholder: 'Pilih Perusahaan...',
            options: [
              { value: '1', label: 'PT. Slaras Nusa Foodlab (Rian)' },
              { value: '2', label: 'PT. Pangan Nusantara (Siti Aminah)' },
            ],
          },
          {
            key: 'capital',
            label: 'Kapital (Rp)',
            type: 'decimal',
            placeholder: 'Contoh: 250.000.000',
          },
        ]}
        items={[{ id: 100, company_id: 1, capital: 250000000.5 }]}
        computedColumns={[
          {
            key: 'share_percent',
            label: 'Porsi Kapital (%)',
            render: () => '100%',
          },
        ]}
        summary={
          <SummaryBanner
            label="Total Kapital Seluruh Perusahaan"
            value="Rp 250.000.000,50"
          />
        }
        onClose={onClose}
        onCreate={onCreate}
        onUpdate={onUpdate}
        onDelete={onDelete}
      />
    );

    expect(
      screen.getByText('Total Kapital Seluruh Perusahaan')
    ).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();

    expect(
      screen.getAllByText('PT. Slaras Nusa Foodlab (Rian)').length
    ).toBeGreaterThanOrEqual(1);

    const capitalInput = screen.getByLabelText(
      'Kapital (Rp)'
    ) as HTMLInputElement;
    fireEvent.change(screen.getByLabelText('Perusahaan'), {
      target: { value: '2' },
    });

    // Simulate character-by-character typing: 5 -> 50 -> 500 -> 5.000 -> 50.000 -> 500.000.000
    for (const typed of [
      '5',
      '50',
      '500',
      '5000',
      '5.0000',
      '50.0000',
      '500.0000',
      '5.000.0000',
      '50.000.0000',
    ]) {
      fireEvent.change(capitalInput, { target: { value: typed } });
    }
    expect(capitalInput.value).toBe('500.000.000');

    fireEvent.change(capitalInput, {
      target: { value: '350000000,75' },
    });
    // Auto-formatted display value uses dot thousand separators
    expect(capitalInput.value).toBe('350.000.000,75');

    fireEvent.click(screen.getByRole('button', { name: 'Tambah' }));
    expect(onCreate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(onCreate).toHaveBeenCalledWith({
        company_id: '2',
        capital: '350000000.75',
      });
    });
  });

  it('renders CrudModal in readOnly mode without form and without Edit/Hapus buttons', () => {
    const onDetail = vi.fn();

    render(
      <CrudModal
        isOpen={true}
        title="Daftar Kapital Perusahaan"
        readOnly={true}
        fields={[
          { key: 'company_name', label: 'Perusahaan' },
          { key: 'stakeholder_name', label: 'Nama Pemegang Saham' },
          { key: 'capital', label: 'Kapital (Rp)' },
        ]}
        rowActions={[
          {
            key: 'detail',
            label: 'Detail',
            testId: (row) => `detail-row-${row.id}`,
            onClick: onDetail,
          },
        ]}
        items={[
          {
            id: 1,
            company_name: 'PT. Slaras Nusa Foodlab',
            stakeholder_name: 'Rian, Budi',
            capital: 400000000,
          },
        ]}
        onClose={vi.fn()}
      />
    );

    expect(
      screen.queryByRole('button', { name: 'Tambah' })
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId('edit-row-1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('delete-row-1')).not.toBeInTheDocument();

    const detailButton = screen.getByTestId('detail-row-1');
    expect(detailButton).toHaveTextContent('Detail');
    fireEvent.click(detailButton);
    expect(onDetail).toHaveBeenCalledWith({
      id: 1,
      company_name: 'PT. Slaras Nusa Foodlab',
      stakeholder_name: 'Rian, Budi',
      capital: 400000000,
    });
  });

  it('renders PageHeader tiered tabs with primary series tabs and secondary company tabs', () => {
    const onSelectSeries = vi.fn();
    const onSelectCompany = vi.fn();

    render(
      <PageHeader
        eyebrow="ENTERPRISE RESOURCE PLANNING"
        title="PT. Slaras Nusa Foodlab"
        companies={[
          { id: 1, name: 'PT. Slaras Nusa Foodlab', series: 1 },
          { id: 2, name: 'PT. Agro Pangan', series: 1 },
          { id: 3, name: 'PT. Dairy Nusantara', series: 2 },
        ]}
        onSelectSeries={onSelectSeries}
        onSelectCompany={onSelectCompany}
      />
    );

    expect(screen.getByTestId('series-tab-1')).toHaveTextContent('Seri 1');
    expect(screen.getByTestId('series-tab-2')).toHaveTextContent('Seri 2');

    // Seri 1 companies are shown by default
    expect(screen.getByTestId('company-tab-1')).toHaveTextContent(
      'PT. Slaras Nusa Foodlab'
    );
    expect(screen.getByTestId('company-tab-2')).toHaveTextContent(
      'PT. Agro Pangan'
    );
    expect(screen.queryByTestId('company-tab-3')).not.toBeInTheDocument();

    // Select second company in Seri 1
    fireEvent.click(screen.getByTestId('company-tab-2'));
    expect(onSelectCompany).toHaveBeenCalledWith({
      id: 2,
      name: 'PT. Agro Pangan',
      series: 1,
    });

    // Switch primary tab to Seri 2
    fireEvent.click(screen.getByTestId('series-tab-2'));
    expect(onSelectSeries).toHaveBeenCalledWith(2);
    expect(screen.getByTestId('company-tab-3')).toHaveTextContent(
      'PT. Dairy Nusantara'
    );
    expect(screen.queryByTestId('company-tab-1')).not.toBeInTheDocument();
  });

  it('toggles and persists the global theme from PageHeader', () => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    render(<PageHeader title="Dashboard" />);

    const toggle = screen.getByTestId('theme-toggle');
    expect(toggle).toHaveAttribute('aria-label', 'Switch to dark mode');
    fireEvent.click(toggle);

    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(window.localStorage.getItem('erp_foodlab.theme')).toBe('dark');
    expect(toggle).toHaveAttribute('aria-label', 'Switch to light mode');

    document.documentElement.removeAttribute('data-theme');
    initializeTheme();
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');

    fireEvent.click(toggle);
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(window.localStorage.getItem('erp_foodlab.theme')).toBe('light');
  });

  it('synchronizes all theme toggles through shared global state', () => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    render(
      <>
        <ThemeToggle />
        <ThemeToggle />
      </>
    );

    const toggles = screen.getAllByTestId('theme-toggle');
    fireEvent.click(toggles[0]);

    toggles.forEach((toggle) => {
      expect(toggle).toHaveAttribute('aria-label', 'Switch to light mode');
      expect(toggle).toHaveAttribute('aria-pressed', 'true');
    });

    fireEvent.click(toggles[1]);
    toggles.forEach((toggle) => {
      expect(toggle).toHaveAttribute('aria-label', 'Switch to dark mode');
      expect(toggle).toHaveAttribute('aria-pressed', 'false');
    });

    act(() => {
      window.localStorage.setItem('erp_foodlab.theme', 'dark');
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'erp_foodlab.theme',
          newValue: 'dark',
        })
      );
    });
    toggles.forEach((toggle) => {
      expect(toggle).toHaveAttribute('aria-label', 'Switch to light mode');
      expect(toggle).toHaveAttribute('aria-pressed', 'true');
    });
  });

  it('keeps secondary company tabs unselected when selectedCompanyId is null', () => {
    const onSelectSeries = vi.fn();
    const onSelectCompany = vi.fn();

    render(
      <PageHeader
        eyebrow="ENTERPRISE RESOURCE PLANNING"
        title="PT. Slaras Nusa Foodlab"
        selectedCompanyId={null}
        companies={[
          { id: 1, name: 'PT. Slaras Nusa Foodlab', series: 1 },
          { id: 2, name: 'PT. Dairy Nusantara', series: 2 },
        ]}
        onSelectSeries={onSelectSeries}
        onSelectCompany={onSelectCompany}
      />
    );

    expect(screen.getByTestId('company-tab-1')).toHaveAttribute(
      'aria-selected',
      'false'
    );

    fireEvent.click(screen.getByTestId('series-tab-2'));
    expect(onSelectSeries).toHaveBeenCalledWith(2);
    expect(onSelectCompany).not.toHaveBeenCalled();
    expect(screen.getByTestId('company-tab-2')).toHaveAttribute(
      'aria-selected',
      'false'
    );

    fireEvent.click(screen.getByTestId('company-tab-2'));
    expect(onSelectCompany).toHaveBeenCalledWith({
      id: 2,
      name: 'PT. Dairy Nusantara',
      series: 2,
    });
  });

  it('renders CrudModal in split vertical layout with expanded modal size', async () => {
    const onCreate = vi.fn();

    render(
      <CrudModal
        isOpen={true}
        title="Split Layout CRUD"
        testId="split-crud-modal"
        layout="split"
        labelPlacement="left"
        modalSize="expanded"
        fields={[{ key: 'name', label: 'Nama Item' }]}
        items={[{ id: 1, name: 'Item Pertama' }]}
        onClose={vi.fn()}
        onCreate={onCreate}
      />
    );

    const dialog = screen.getByTestId('split-crud-modal');
    expect(dialog).toHaveClass('max-w-[95vw]', 'h-[92vh]', 'max-h-[92vh]');

    const splitLayout = screen.getByTestId('split-crud-modal-split-layout');
    const formPanel = screen.getByTestId('split-crud-modal-form-panel');
    const tablePanel = screen.getByTestId('split-crud-modal-table-panel');
    const form = screen.getByTestId('split-crud-modal-form');

    expect(splitLayout).toContainElement(formPanel);
    expect(splitLayout).toContainElement(tablePanel);
    expect(formPanel).toContainElement(form);
    expect(form).toHaveClass('flex-col');
    expect(
      screen.getByTestId('split-crud-modal-name-input-field')
    ).toHaveClass('sm:grid-cols-[140px_minmax(0,1fr)]');
    expect(tablePanel).toHaveTextContent('Item Pertama');

    fireEvent.change(screen.getByLabelText('Nama Item'), {
      target: { value: 'Item Kedua' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tambah' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(onCreate).toHaveBeenCalledWith({ name: 'Item Kedua' });
    });
  });
});
