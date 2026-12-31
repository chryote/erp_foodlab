import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { Outlet } from '@/api/client';
import {
  Badge,
  Button,
  CardHeader,
  ConfirmDialog,
  DataTable,
  DataTableSearch,
  Modal,
  SelectInput,
  TextInput,
  type DataTableColumn,
} from '@/components/ui';
import {
  useBrandsQuery,
  useInfiniteKabupatenKotasQuery,
} from '@/lib/cmoResources';
import {
  useCompanyCrudResource,
  useInfiniteOutletsQuery,
  useOutletMutationResource,
} from '@/lib/cfoResources';
import { getActiveCompanyId } from '@/lib/activeCompanyStorage';
import { useDebouncedSearch, useDebouncedValue } from '@/lib/useDebouncedValue';
import { WilayahCombobox } from '@/modules/CPO/WilayahCombobox';

type SortDirection = 'asc' | 'desc';
type OutletSortKey = 'name' | 'code' | 'area' | 'is_active';

interface OutletFormValues {
  companyId: string;
  brandId: string;
  code: string;
  name: string;
  address: string;
  area: string;
  cityId: string;
  cityLabel: string;
  isActive: 'true' | 'false';
}

interface OutletSubmitInput {
  companyId: number;
  brandId: number | null;
  code: string | null;
  name: string;
  address: string | null;
  area: string | null;
  cityId: number | null;
  isActive: boolean;
}

type PendingAction =
  | { kind: 'save'; id?: number; values: OutletSubmitInput }
  | { kind: 'delete'; id: number; label: string };

function getEmptyForm(companyId: number | null): OutletFormValues {
  return {
    companyId: companyId ? String(companyId) : '',
    brandId: '',
    code: '',
    name: '',
    address: '',
    area: '',
    cityId: '',
    cityLabel: '',
    isActive: 'true',
  };
}

export default function CfoOutletPage() {
  const { companyId: routeCompanyId } = useParams();
  const parsedCompanyId = Number(routeCompanyId);
  const selectedCompanyId =
    Number.isSafeInteger(parsedCompanyId) && parsedCompanyId > 0
      ? parsedCompanyId
      : getActiveCompanyId();
  const companyResource = useCompanyCrudResource(true);
  const selectedCompany =
    companyResource.companies.find(
      (company) => company.id === selectedCompanyId
    ) ?? null;
  const outletMutations = useOutletMutationResource(selectedCompany);

  const [search, setSearch] = useState('');
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search);
  const [outletSort, setOutletSort] = useState<{
    key: OutletSortKey;
    direction: SortDirection;
  } | null>(null);
  const [formValues, setFormValues] = useState<OutletFormValues>(() =>
    getEmptyForm(selectedCompanyId)
  );
  const [editingOutlet, setEditingOutlet] = useState<Outlet | null>(null);
  const [mobileFormOpen, setMobileFormOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(
    null
  );
  const [cityOpen, setCityOpen] = useState(false);
  const [citySearch, setCitySearch] = useState('');
  const debouncedCitySearch = useDebouncedValue(citySearch);

  const brandsQuery = useBrandsQuery(true);
  const brandOptions = useMemo(
    () =>
      (brandsQuery.data ?? []).map((brand) => ({
        value: String(brand.id),
        label: brand.name,
      })),
    [brandsQuery.data]
  );

  const citiesQuery = useInfiniteKabupatenKotasQuery(
    null,
    debouncedCitySearch,
    cityOpen
  );
  const cityOptions = useMemo(
    () =>
      (citiesQuery.data?.pages.flatMap((page) => page.data) ?? []).map(
        (city) => ({
          value: String(city.id),
          label: city.name,
        })
      ),
    [citiesQuery.data]
  );

  useEffect(() => {
    if (!editingOutlet) {
      setFormValues((prev) => ({
        ...prev,
        companyId: selectedCompanyId ? String(selectedCompanyId) : '',
      }));
    }
  }, [editingOutlet, selectedCompanyId]);

  const sortParam = outletSort
    ? `${outletSort.direction === 'desc' ? '-' : ''}${outletSort.key}`
    : 'name';

  const outletsQuery = useInfiniteOutletsQuery(
    selectedCompanyId ?? null,
    debouncedSearch,
    sortParam,
    Boolean(selectedCompanyId)
  );

  const outlets = useMemo(
    () => outletsQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [outletsQuery.data]
  );

  const resetForm = () => {
    setEditingOutlet(null);
    setFormValues(getEmptyForm(selectedCompanyId));
    setCityOpen(false);
    setCitySearch('');
    setMobileFormOpen(false);
  };

  const handleOpenEdit = (outlet: Outlet) => {
    setEditingOutlet(outlet);
    setFormValues({
      companyId: String(outlet.company_id),
      brandId: outlet.brand_id != null ? String(outlet.brand_id) : '',
      code: outlet.code ?? '',
      name: outlet.name,
      address: outlet.address ?? '',
      area: outlet.area ?? '',
      cityId: outlet.city_id != null ? String(outlet.city_id) : '',
      cityLabel: outlet.city?.name ?? '',
      isActive: outlet.is_active ? 'true' : 'false',
    });
    setMobileFormOpen(true);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const companyId = Number(formValues.companyId);
    if (!companyId || !formValues.name.trim()) {
      return;
    }

    const parsedBrandId = Number(formValues.brandId);
    const parsedCityId = Number(formValues.cityId);

    setPendingAction({
      kind: 'save',
      id: editingOutlet?.id,
      values: {
        companyId,
        brandId:
          Number.isSafeInteger(parsedBrandId) && parsedBrandId > 0
            ? parsedBrandId
            : null,
        code: formValues.code.trim() || null,
        name: formValues.name.trim(),
        address: formValues.address.trim() || null,
        area: formValues.area.trim() || null,
        cityId:
          Number.isSafeInteger(parsedCityId) && parsedCityId > 0
            ? parsedCityId
            : null,
        isActive: formValues.isActive === 'true',
      },
    });
  };

  const handleConfirmPending = async () => {
    if (!pendingAction) return;

    try {
      if (pendingAction.kind === 'save') {
        if (pendingAction.id) {
          await outletMutations.updateOutlet(
            pendingAction.id,
            pendingAction.values
          );
        } else {
          await outletMutations.createOutlet(pendingAction.values);
        }
        resetForm();
      } else {
        await outletMutations.removeOutlet(pendingAction.id);
        if (editingOutlet?.id === pendingAction.id) {
          resetForm();
        }
      }
      setPendingAction(null);
    } catch {
      setPendingAction(null);
    }
  };

  const columns: DataTableColumn<Outlet>[] = [
    {
      key: 'code',
      header: 'Kode',
      sortable: true,
      render: (row) => (
        <span className="font-mono text-xs text-muted-foreground">
          {row.code || '—'}
        </span>
      ),
    },
    {
      key: 'name',
      header: 'Nama Outlet',
      sortable: true,
      render: (row) => <span className="font-medium">{row.name}</span>,
    },
    {
      key: 'brand_id',
      header: 'Brand',
      render: (row) => (
        <span className="text-sm text-muted-foreground">
          {row.brand?.name || '—'}
        </span>
      ),
    },
    {
      key: 'area',
      header: 'Area',
      sortable: true,
      render: (row) => (
        <span className="text-sm text-muted-foreground">
          {row.area || '—'}
        </span>
      ),
    },
    {
      key: 'city_id',
      header: 'Kota / Kabupaten',
      render: (row) => (
        <span className="text-sm text-muted-foreground">
          {row.city?.name || '—'}
        </span>
      ),
    },
    {
      key: 'address',
      header: 'Alamat',
      render: (row) => (
        <span className="text-sm text-muted-foreground">
          {row.address || '—'}
        </span>
      ),
    },
    {
      key: 'is_active',
      header: 'Status',
      sortable: true,
      render: (row) => (
        <Badge variant={row.is_active ? 'ok' : 'neutral'}>
          {row.is_active ? 'Aktif' : 'Nonaktif'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            type="button"
            variant="secondary"
            className="h-9 w-9 p-0"
            onClick={() => handleOpenEdit(row)}
            aria-label={`Edit ${row.name}`}
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="h-9 w-9 p-0"
            onClick={() =>
              setPendingAction({
                kind: 'delete',
                id: row.id,
                label: row.name,
              })
            }
            aria-label={`Hapus ${row.name}`}
          >
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      ),
    },
  ];

  const formFields = (
    <form onSubmit={handleSubmit} className="space-y-4">
      <SelectInput
        id="outlet-company"
        label="Perusahaan"
        value={formValues.companyId}
        onChange={(event) =>
          setFormValues((prev) => ({ ...prev, companyId: event.target.value }))
        }
        options={companyResource.companies.map((company) => ({
          value: String(company.id),
          label: company.name,
        }))}
        placeholder="Pilih perusahaan..."
        required
      />
      <SelectInput
        id="outlet-brand"
        label="Brand"
        value={formValues.brandId}
        onChange={(event) =>
          setFormValues((prev) => ({ ...prev, brandId: event.target.value }))
        }
        options={brandOptions}
        placeholder="Pilih brand..."
      />
      <TextInput
        id="outlet-code"
        label="Kode Outlet (Opsional)"
        value={formValues.code}
        onChange={(event) =>
          setFormValues((prev) => ({ ...prev, code: event.target.value }))
        }
        placeholder="Mis. OUT-001"
      />
      <TextInput
        id="outlet-name"
        label="Nama Outlet"
        value={formValues.name}
        onChange={(event) =>
          setFormValues((prev) => ({ ...prev, name: event.target.value }))
        }
        placeholder="Mis. Outlet Kotabaru"
        required
      />
      <TextInput
        id="outlet-area"
        label="Area (Opsional)"
        value={formValues.area}
        onChange={(event) =>
          setFormValues((prev) => ({ ...prev, area: event.target.value }))
        }
        placeholder="Mis. Jabodetabek / DIY"
      />
      <WilayahCombobox
        id="outlet-city"
        testId="outlet-city-select"
        label="Kota / Kabupaten (Opsional)"
        value={formValues.cityId}
        selectedLabel={formValues.cityLabel}
        options={cityOptions}
        placeholder="Pilih kota / kabupaten..."
        loading={citiesQuery.isLoading}
        loadingMore={citiesQuery.isFetchingNextPage}
        hasMore={Boolean(citiesQuery.hasNextPage)}
        error={
          citiesQuery.error instanceof Error
            ? citiesQuery.error.message
            : citiesQuery.error
              ? 'Gagal memuat daftar kota.'
              : null
        }
        nextPageError={citiesQuery.isFetchNextPageError}
        onOpenChange={setCityOpen}
        onSearchChange={setCitySearch}
        onLoadMore={() => void citiesQuery.fetchNextPage()}
        onRetry={() => {
          if (citiesQuery.isFetchNextPageError) {
            void citiesQuery.fetchNextPage();
          } else {
            void citiesQuery.refetch();
          }
        }}
        onChange={(value, option) =>
          setFormValues((prev) => ({
            ...prev,
            cityId: value,
            cityLabel: option.label,
          }))
        }
        onClear={() =>
          setFormValues((prev) => ({
            ...prev,
            cityId: '',
            cityLabel: '',
          }))
        }
      />
      <TextInput
        id="outlet-address"
        label="Alamat (Opsional)"
        value={formValues.address}
        onChange={(event) =>
          setFormValues((prev) => ({ ...prev, address: event.target.value }))
        }
        placeholder="Alamat lengkap outlet"
      />
      <SelectInput
        id="outlet-status"
        label="Status"
        value={formValues.isActive}
        onChange={(event) =>
          setFormValues((prev) => ({
            ...prev,
            isActive: event.target.value === 'false' ? 'false' : 'true',
          }))
        }
        options={[
          { value: 'true', label: 'Aktif' },
          { value: 'false', label: 'Nonaktif' },
        ]}
      />
      <div className="flex items-center gap-2 pt-2">
        <Button type="submit" disabled={outletMutations.mutationLoading}>
          {editingOutlet ? 'Simpan Perubahan' : 'Tambah Outlet'}
        </Button>
        {editingOutlet && (
          <Button type="button" variant="secondary" onClick={resetForm}>
            Batal
          </Button>
        )}
      </div>
    </form>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold">Master Outlet</h1>
          <p className="text-sm text-muted-foreground">
            Kelola outlet operasional dan sinkronisasi otomatis ke sistem POS.
          </p>
        </div>
        <Button
          type="button"
          className="lg:hidden"
          onClick={() => {
            resetForm();
            setMobileFormOpen(true);
          }}
        >
          <Plus className="mr-2 h-4 w-4" />
          Tambah Outlet
        </Button>
      </div>

      {outletMutations.error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {outletMutations.error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <div className="hidden rounded-xl border bg-card p-5 lg:block">
          <CardHeader
            title={editingOutlet ? 'Edit Outlet' : 'Tambah Outlet Baru'}
            subtitle={selectedCompany?.name ?? 'Pilih perusahaan'}
          />
          <div className="mt-4">{formFields}</div>
        </div>

        <div className="rounded-xl border bg-card p-5">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardHeader
              title="Daftar Outlet"
              subtitle={`Menampilkan ${outlets.length} outlet`}
            />
            <DataTableSearch
              searchValue={search}
              onSearchChange={setSearch}
              searchLabel="Cari outlet"
              searchPlaceholder="Cari nama, kode, atau alamat..."
              onSearchSubmit={submitSearch}
            />
          </div>

          {outletsQuery.isLoading && outlets.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Memuat data outlet...
            </p>
          ) : (
            <DataTable
              columns={columns}
              data={outlets}
              rowKey={(row) => row.id}
              showSearch={false}
              emptyMessage="Belum ada outlet terdaftar."
              sortKey={outletSort?.key ?? null}
              sortDirection={outletSort?.direction}
              onSort={(key) => {
                if (
                  key !== 'name' &&
                  key !== 'code' &&
                  key !== 'area' &&
                  key !== 'is_active'
                ) {
                  return;
                }
                setOutletSort((current) =>
                  current?.key === key
                    ? {
                        key,
                        direction:
                          current.direction === 'asc' ? 'desc' : 'asc',
                      }
                    : { key, direction: 'asc' }
                );
              }}
              hasMore={Boolean(outletsQuery.hasNextPage)}
              onLoadMore={() => {
                if (outletsQuery.hasNextPage && !outletsQuery.isFetchingNextPage) {
                  void outletsQuery.fetchNextPage();
                }
              }}
              isLoadingMore={outletsQuery.isFetchingNextPage}
            />
          )}
        </div>
      </div>

      <Modal
        isOpen={mobileFormOpen}
        onClose={resetForm}
        title={editingOutlet ? 'Edit Outlet' : 'Tambah Outlet Baru'}
      >
        {formFields}
      </Modal>

      <ConfirmDialog
        isOpen={pendingAction !== null}
        onCancel={() => setPendingAction(null)}
        onConfirm={() => void handleConfirmPending()}
        loading={outletMutations.mutationLoading}
        title={
          pendingAction?.kind === 'delete'
            ? 'Hapus Outlet?'
            : pendingAction?.id
              ? 'Perbarui Outlet?'
              : 'Tambah Outlet?'
        }
        message={
          pendingAction?.kind === 'delete'
            ? `Outlet "${pendingAction.label}" akan dinonaktifkan/dihapus dan disinkronkan ke POS.`
            : 'Perubahan data outlet akan disimpan dan disinkronkan ke POS.'
        }
        confirmLabel={pendingAction?.kind === 'delete' ? 'Hapus' : 'Simpan'}
      />
    </div>
  );
}
