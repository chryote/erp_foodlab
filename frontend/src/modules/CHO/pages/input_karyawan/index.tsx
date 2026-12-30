import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Eye, Maximize2, Pencil, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { Employee, EmployeeType } from '@/api/client';
import { formatDateValue } from '@/lib/dateFormat';
import { cn, resolveDocumentUrl } from '@/lib/utils';
import { formatCapitalIdr } from '@/modules/CFO/CapitalCompanyCrudModal';
import {
  Badge,
  Button,
  CardHeader,
  ConfirmDialog,
  DataTable,
  DataTableSearch,
  Modal,
  type DataTableColumn,
} from '@/components/ui';
import { InputKaryawanCrudModal } from '@/modules/CHO/InputKaryawanCrudModal';
import { useCompanyCrudResource } from '@/lib/cfoResources';
import {
  useChoEnumsResource,
  useEmployeeCrudResource,
  useInfiniteEmployeesQuery,
} from '@/lib/choResources';
import { getActiveCompanyId } from '@/lib/activeCompanyStorage';
import { useDebouncedSearch } from '@/lib/useDebouncedValue';

const EMPLOYEE_TYPE_TABS: Array<{ key: EmployeeType; label: string }> = [
  { key: 'office', label: 'Office' },
  { key: 'outlet', label: 'Outlet' },
];

type SortDirection = 'asc' | 'desc';
type EmployeeSortKey =
  | 'name'
  | 'nik_ktp'
  | 'employee_attendance_code'
  | 'birth_date';

const isImageUrl = (url: string) =>
  /^data:image\/(?:jpeg|png);/i.test(url) ||
  /\.(?:jpe?g|png)(?:[?#].*)?$/i.test(url);

export default function ChoInputKaryawanPage() {
  const { companyId: routeCompanyId } = useParams();
  const parsedCompanyId = Number(routeCompanyId);
  const selectedCompanyId =
    Number.isSafeInteger(parsedCompanyId) && parsedCompanyId > 0
      ? parsedCompanyId
      : getActiveCompanyId();
  const companyResource = useCompanyCrudResource(true);
  const company =
    companyResource.companies.find((item) => item.id === selectedCompanyId) ??
    null;
  const employeeResource = useEmployeeCrudResource(true, company, false);
  const enumsResource = useChoEnumsResource(true);
  const [activeTab, setActiveTab] = useState<EmployeeType>('office');
  const [search, setSearch] = useState('');
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search);
  const [sort, setSort] = useState<{
    key: EmployeeSortKey;
    direction: SortDirection;
  } | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(
    null
  );
  const [isAttendanceQrOpen, setIsAttendanceQrOpen] = useState(false);
  const [previewImage, setPreviewImage] = useState<{
    src: string;
    title: string;
  } | null>(null);
  const [previewZoom, setPreviewZoom] = useState(1);
  const [previewImageError, setPreviewImageError] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Employee | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const sortParam = sort
    ? `${sort.direction === 'desc' ? '-' : ''}${sort.key}`
    : '-id';
  const employeesQuery = useInfiniteEmployeesQuery(
    selectedCompanyId,
    debouncedSearch,
    sortParam,
    true,
    activeTab
  );
  const employees = useMemo(
    () => employeesQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [employeesQuery.data]
  );
  const error =
    companyResource.error ??
    employeeResource.error ??
    (employeesQuery.error instanceof Error
      ? employeesQuery.error.message
      : employeesQuery.error
        ? 'Gagal memuat data karyawan.'
        : null);

  const openImagePreview = (url: string, title: string) => {
    setPreviewImage({ src: resolveDocumentUrl(url), title });
    setPreviewZoom(1);
    setPreviewImageError(false);
  };

  const columns = useMemo<DataTableColumn<Employee>[]>(
    () => [
      {
        key: 'name',
        header: 'Nama Karyawan',
        sortable: true,
        render: (row) => row.name,
      },
      {
        key: 'employee_position_id',
        header: 'Jabatan',
        render: (row) => row.employee_position?.name ?? '-',
      },
      {
        key: 'employment_status_id',
        header: 'Status',
        render: (row) => row.employment_status?.name ?? '-',
      },
      ...(activeTab === 'outlet'
        ? [
            {
              key: 'daily_payroll_amount',
              header: 'Nominal Payroll Harian',
              render: (row: Employee) =>
                formatCapitalIdr(row.daily_payroll_amount ?? 0),
            },
          ]
        : []),
      {
        key: 'documents',
        header: 'Dokumen',
        render: (row) => (
          <Badge variant={(row.documents?.length ?? 0) > 0 ? 'ok' : 'neutral'}>
            {row.documents?.length ?? 0} berkas
          </Badge>
        ),
      },
      {
        key: 'actions',
        header: 'Aksi',
        sticky: true,
        render: (row) => (
          <div className="flex items-center gap-1">
            <Button
              variant="secondary"
              className="h-8 w-8 p-0"
              aria-label={`Lihat detail ${row.name}`}
              title={`Lihat detail ${row.name}`}
              data-testid={`input-karyawan-detail-${row.id}`}
              onClick={() => setSelectedEmployee(row)}
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              variant="secondary"
              className="h-8 w-8 p-0"
              aria-label={`Ubah ${row.name}`}
              title={`Ubah ${row.name}`}
              data-testid={`input-karyawan-edit-${row.id}`}
              onClick={() => {
                setEditingEmployee(row);
                setFormOpen(
                  window.matchMedia('(max-width: 1023px)').matches
                );
              }}
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              variant="secondary"
              className="h-8 w-8 p-0"
              aria-label={`Hapus ${row.name}`}
              title={`Hapus ${row.name}`}
              data-testid={`input-karyawan-delete-${row.id}`}
              onClick={() => setPendingDelete(row)}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        ),
      },
    ],
    [activeTab]
  );

  const handleTabChange = (nextTab: EmployeeType) => {
    if (nextTab === activeTab) {
      return;
    }
    setActiveTab(nextTab);
    setEditingEmployee(null);
    setSelectedEmployee(null);
    setFormOpen(false);
  };

  const confirmDelete = async () => {
    if (!pendingDelete || deleteLoading) return;
    setDeleteLoading(true);
    try {
      if (await employeeResource.removeEmployee(pendingDelete.id)) {
        setPendingDelete(null);
      }
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div
      className="mx-auto flex max-w-340 flex-col [&_[data-testid=employee-company-input-field]]:hidden"
      data-testid="input-karyawan-page"
    >
      <CardHeader
        eyebrow="CHO / Kelola karyawan (SDM)"
        title="Input karyawan"
      />

      <div
        role="tablist"
        aria-label="Tipe Karyawan"
        data-testid="input-karyawan-tabs"
        className="mb-4 flex flex-wrap items-end gap-1 border-b border-border pl-1"
      >
        {EMPLOYEE_TYPE_TABS.map((tab) => {
          const isSelected = tab.key === activeTab;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              data-testid={`input-karyawan-tab-${tab.key}`}
              onClick={() => handleTabChange(tab.key)}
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

      {!companyResource.loading && !selectedCompanyId && (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Pilih perusahaan aktif untuk mengelola data karyawan.
        </p>
      )}
      {selectedCompanyId !== null && selectedCompanyId > 0 && (
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <section
            className="hidden min-w-0 flex-col border-b border-border pb-4 lg:flex lg:h-[calc(100dvh-12rem)] lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:border-b-0 lg:px-1"
            data-testid="input-karyawan-form-section"
          >
            <InputKaryawanCrudModal
              isOpen={true}
              company={company}
              employeeType={activeTab}
              formOnly
              inlineForm
              initialEmployee={editingEmployee}
              onClose={() => undefined}
            />
          </section>

          <section
            className="flex min-w-0 flex-col lg:h-[calc(100dvh-12rem)] lg:min-h-0"
            data-testid="input-karyawan-list-section"
          >
            <CardHeader
              title="Daftar Karyawan"
            />

            {error && (
              <div
                role="alert"
                className="mb-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm text-primary"
              >
                {error}
              </div>
            )}

            <div className="mb-2 flex items-center justify-between gap-3">
              <DataTableSearch
                searchValue={search}
                onSearchChange={setSearch}
                searchLabel="Cari karyawan"
                searchPlaceholder="Cari nama, NIK, kode absensi, tanggal lahir, jabatan, atau status..."
                searchTestId="input-karyawan-search"
                onSearchSubmit={submitSearch}
              />
              <Button
                className="shrink-0 lg:hidden"
                variant="primary"
                data-testid="input-karyawan-open-form-mobile"
                onClick={() => {
                  setEditingEmployee(null);
                  setFormOpen(true);
                }}
              >
                Tambah
              </Button>
            </div>

            {employeesQuery.isLoading ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Memuat data karyawan...
              </p>
            ) : (
              <DataTable
                columns={columns}
                data={employees}
                rowKey={(row) => row.id}
                stickyHeader
                showSearch={false}
                scrollTestId="input-karyawan-table-scroll"
                hasMore={
                  Boolean(employeesQuery.hasNextPage) &&
                  !employeesQuery.isFetchNextPageError
                }
                onLoadMore={() => {
                  if (
                    employeesQuery.hasNextPage &&
                    !employeesQuery.isFetchingNextPage
                  ) {
                    void employeesQuery.fetchNextPage();
                  }
                }}
                isLoadingMore={employeesQuery.isFetchingNextPage}
                loadMoreError={
                  employeesQuery.isFetchNextPageError ? error : null
                }
                onRetryLoadMore={() => {
                  void (employeesQuery.isFetchNextPageError
                    ? employeesQuery.fetchNextPage()
                    : employeesQuery.refetch());
                }}
                sortKey={sort?.key ?? null}
                sortDirection={sort?.direction}
                onSort={(key) => {
                  if (
                    key !== 'name' &&
                    key !== 'nik_ktp' &&
                    key !== 'employee_attendance_code' &&
                    key !== 'birth_date'
                  ) {
                    return;
                  }
                  setSort((current) =>
                    current?.key === key
                      ? {
                          key,
                          direction:
                            current.direction === 'asc' ? 'desc' : 'asc',
                        }
                      : { key, direction: 'asc' }
                  );
                }}
                emptyMessage={
                  debouncedSearch.trim()
                    ? 'Tidak ada karyawan yang cocok dengan pencarian.'
                    : 'Belum ada data karyawan pada perusahaan ini.'
                }
                emptyTestId="input-karyawan-empty"
              />
            )}
          </section>
        </div>
      )}

      <InputKaryawanCrudModal
        isOpen={formOpen}
        company={company}
        employeeType={activeTab}
        formOnly
        initialEmployee={editingEmployee}
        onClose={() => {
          setFormOpen(false);
          setEditingEmployee(null);
        }}
      />

      <Modal
        isOpen={selectedEmployee !== null}
        title={selectedEmployee?.name ?? 'Detail Karyawan'}
        subtitle={
          selectedEmployee
            ? `${selectedEmployee.employee_position?.name ?? 'Karyawan'} • ${company?.name ?? selectedEmployee.company?.name ?? ''}`
            : undefined
        }
        testId="input-karyawan-detail-modal"
        maxWidthClass="max-w-4xl"
        onClose={() => {
          setSelectedEmployee(null);
          setIsAttendanceQrOpen(false);
        }}
      >
        {selectedEmployee && (
          <div className="flex flex-col gap-4 text-sm">
            {selectedEmployee.photo_url && (
              <button
                type="button"
                aria-label={`Pratinjau foto ${selectedEmployee.name}`}
                title={`Pratinjau foto ${selectedEmployee.name}`}
                className="w-fit rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => {
                  const photoUrl = selectedEmployee.photo_url;
                  if (photoUrl) {
                    openImagePreview(
                      photoUrl,
                      `Foto ${selectedEmployee.name}`
                    );
                  }
                }}
              >
                <img
                  src={resolveDocumentUrl(selectedEmployee.photo_url)}
                  alt={selectedEmployee.name}
                  className="size-20 rounded-lg border border-border object-cover"
                />
              </button>
            )}
            <div className="grid gap-3">
              {[
                selectedEmployee.employee_type === 'outlet'
                  ? [
                      'Nominal Payroll Harian',
                      formatCapitalIdr(selectedEmployee.daily_payroll_amount ?? 0),
                    ]
                  : [
                      'Absensi Payroll',
                      selectedEmployee.is_full_attendance
                        ? 'Absensi Penuh Otomatis (25 Hari)'
                        : 'Sesuai Rekap Absensi',
                    ],
                ['NIK KTP', selectedEmployee.nik_ktp],
                ['Nama Panggilan', selectedEmployee.nickname],
                [
                  'Tempat, Tanggal Lahir',
                  [
                    selectedEmployee.birth_place,
                    formatDateValue(selectedEmployee.birth_date),
                  ]
                    .filter(Boolean)
                    .join(', '),
                ],
                [
                  'Jenis Kelamin',
                  enumsResource.enums.jenis_kelamin.find(
                    (item) => item.value === selectedEmployee.gender
                  )?.nama ?? selectedEmployee.gender,
                ],
                [
                  'Agama',
                  enumsResource.enums.agama.find(
                    (item) => item.value === selectedEmployee.religion
                  )?.nama ?? selectedEmployee.religion,
                ],
                ['Telepon', selectedEmployee.phone],
                ['Email', selectedEmployee.email],
                ['Alamat KTP', selectedEmployee.ktp_address],
                ['Alamat Domisili', selectedEmployee.domicile_address],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="grid gap-1 border-b border-border/60 pb-2 last:border-b-0 last:pb-0 sm:grid-cols-[180px_minmax(0,1fr)]"
                >
                  <span className="text-xs font-medium text-muted-foreground">
                    {label}
                  </span>
                  <span className="font-medium">{value || '-'}</span>
                </div>
              ))}
            </div>
            <div className="grid gap-1 border-b border-border/60 pb-2 last:border-b-0 last:pb-0 sm:grid-cols-[180px_minmax(0,1fr)]">
              <span className="text-xs font-medium text-muted-foreground">
                Kode Presensi
              </span>
              <Button
                type="button"
                variant="secondary"
                className="w-fit"
                disabled={!selectedEmployee.employee_attendance_code}
                data-testid="input-karyawan-show-attendance-qr"
                onClick={() => setIsAttendanceQrOpen(true)}
              >
                Tampilkan QR Presensi
              </Button>
            </div>
            <section>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Dokumen Karyawan
              </h3>
              {(selectedEmployee.documents ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Belum ada dokumen terlampir.
                </p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {selectedEmployee.documents?.map((document) => {
                    const documentName =
                      enumsResource.enums.jenis_dokumen.find(
                        (item) => item.value === document.document_type
                      )?.nama ?? document.document_type;
                    return (
                      <li
                        key={document.id}
                        className="flex items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                      >
                        <Badge variant="ok">{documentName}</Badge>
                        {isImageUrl(document.file_url) ? (
                          <button
                            type="button"
                            className="text-primary hover:underline"
                            onClick={() =>
                              openImagePreview(
                                document.file_url,
                                `${documentName} - ${selectedEmployee.name}`
                              )
                            }
                          >
                            Lihat Berkas
                          </button>
                        ) : (
                          <a
                            href={resolveDocumentUrl(document.file_url)}
                            target="_blank"
                            rel="noreferrer"
                            className="text-primary hover:underline"
                          >
                            Lihat Berkas
                          </a>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={isAttendanceQrOpen && selectedEmployee !== null}
        title={`QR Presensi ${selectedEmployee?.name ?? 'Karyawan'}`}
        subtitle="Gunakan QR ini pada halaman presensi."
        testId="input-karyawan-presence-qr-modal"
        maxWidthClass="max-w-sm"
        onClose={() => setIsAttendanceQrOpen(false)}
      >
        {selectedEmployee?.employee_attendance_code && (
          <div className="flex flex-col items-center gap-4">
            <div
              data-testid="input-karyawan-presence-qr-box"
              className="flex aspect-square items-center justify-center rounded-xl border border-border bg-white p-3"
            >
              <QRCodeSVG
                data-testid="input-karyawan-presence-qr-code"
                value={selectedEmployee.employee_attendance_code}
                size={192}
                level="M"
                includeMargin={false}
                title={`QR Presensi ${selectedEmployee.name}`}
              />
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={previewImage !== null}
        title={previewImage?.title ?? 'Pratinjau Gambar'}
        subtitle={`${Math.round(previewZoom * 100)}%`}
        testId="input-karyawan-image-preview-modal"
        maxWidthClass="max-w-5xl"
        bodyClassName="min-h-0 overflow-hidden"
        onClose={() => setPreviewImage(null)}
      >
        {previewImage &&
          (previewImageError ? (
            <div className="flex flex-col gap-2">
              <p role="alert" className="text-sm text-destructive">
                Gambar tidak dapat dimuat.
              </p>
              <a
                href={previewImage.src}
                target="_blank"
                rel="noreferrer"
                className="w-fit text-sm text-primary hover:underline"
              >
                Buka berkas
              </a>
            </div>
          ) : (
            <div className="flex min-h-0 flex-col gap-3">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button
                  variant="secondary"
                  aria-label="Perkecil gambar"
                  title="Perkecil gambar"
                  disabled={previewZoom <= 0.5}
                  onClick={() =>
                    setPreviewZoom((zoom) => Math.max(0.5, zoom - 0.25))
                  }
                >
                  <ZoomOut className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  variant="secondary"
                  aria-label="Skala pas"
                  title="Skala pas"
                  onClick={() => setPreviewZoom(1)}
                >
                  <Maximize2 className="h-4 w-4" aria-hidden="true" />
                  Skala pas
                </Button>
                <Button
                  variant="secondary"
                  aria-label="Perbesar gambar"
                  title="Perbesar gambar"
                  disabled={previewZoom >= 3}
                  onClick={() =>
                    setPreviewZoom((zoom) => Math.min(3, zoom + 0.25))
                  }
                >
                  <ZoomIn className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
              <div className="flex h-[min(60vh,600px)] min-h-0 items-center justify-center overflow-auto rounded-lg bg-black/5 p-2">
                <img
                  src={previewImage.src}
                  alt={previewImage.title}
                  className="max-h-full max-w-full object-contain transition-transform"
                  style={{ transform: `scale(${previewZoom})` }}
                  onError={() => setPreviewImageError(true)}
                />
              </div>
            </div>
          ))}
      </Modal>

      <ConfirmDialog
        isOpen={pendingDelete !== null}
        title="Konfirmasi Hapus Karyawan"
        message={
          pendingDelete
            ? `Apakah Anda yakin ingin menghapus data ${pendingDelete.name}?`
            : ''
        }
        loading={deleteLoading}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
