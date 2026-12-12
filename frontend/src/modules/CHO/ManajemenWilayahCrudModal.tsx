import React, { useEffect, useMemo, useState } from 'react';
import type {
  IslandGroup,
  KabupatenKota,
  Kecamatan,
  Kelurahan,
  Provinsi,
} from '@/api/client';
import {
  type CrudComputedColumnConfig,
  type CrudFieldConfig,
  CrudModal,
  SelectInput,
  TextInput,
} from '@/components/ui';
import {
  type ManajemenWilayahLevel,
  useManajemenWilayahCrudResource,
} from '@/lib/choResources';
import { useDebouncedSearch } from '@/lib/useDebouncedValue';
import { cn } from '@/lib/utils';

export const MANAJEMEN_WILAYAH_TABS: Array<{
  key: ManajemenWilayahLevel;
  label: string;
}> = [
  { key: 'provinsi', label: 'Provinsi' },
  { key: 'kabupaten_kota', label: 'Kabupaten / Kota' },
  { key: 'kecamatan', label: 'Kecamatan' },
  { key: 'kelurahan', label: 'Kelurahan' },
];

export interface ManajemenWilayahCrudModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function formatPopulation(value?: number | null): string {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return '-';
  }
  return Number(value).toLocaleString('id-ID');
}

function parseWilayahFormValues(
  values: Record<string, string>,
  mode: 'create' | 'update'
): {
  name: string;
  shorthand?: string | null;
  sum_population: number | null;
} | null {
  const name = (values.name ?? '').trim();
  if (!name) {
    return null;
  }

  const rawShorthand = (values.shorthand ?? '').trim();
  const rawPop = (values.sum_population ?? '').trim();
  let sumPopulation: number | null = null;
  if (rawPop !== '') {
    const parsedPop = Number(rawPop);
    if (!Number.isInteger(parsedPop) || parsedPop < 0) {
      return null;
    }
    sumPopulation = parsedPop;
  }

  if (mode === 'create') {
    return rawShorthand
      ? { name, shorthand: rawShorthand, sum_population: sumPopulation }
      : { name, sum_population: sumPopulation };
  }

  return {
    name,
    shorthand: rawShorthand || null,
    sum_population: sumPopulation,
  };
}

function createWilayahFields<
  T extends {
    id: number;
    name: string;
    shorthand?: string | null;
    sum_population?: number | null;
  },
>(nameLabel: string, namePlaceholder: string): CrudFieldConfig<T>[] {
  return [
    {
      key: 'name',
      label: nameLabel,
      placeholder: namePlaceholder,
    },
    {
      key: 'shorthand',
      label: 'Singkatan',
      optional: true,
      placeholder: 'Otomatis jika kosong (mis. JaBar)',
      renderValue: (row) => row.shorthand || '-',
    },
    {
      key: 'sum_population',
      label: 'Jumlah Penduduk',
      type: 'number',
      min: 0,
      step: 1,
      optional: true,
      placeholder: 'Contoh: 2591763',
      renderValue: (row) => formatPopulation(row.sum_population),
    },
  ];
}

export const ManajemenWilayahCrudModal: React.FC<
  ManajemenWilayahCrudModalProps
> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] =
    useState<ManajemenWilayahLevel>('provinsi');
  const [selectedIslandGroup, setSelectedIslandGroup] =
    useState<IslandGroup | null>(null);
  const [selectedProvinsiId, setSelectedProvinsiId] = useState<number | null>(
    null
  );
  const [selectedKabupatenId, setSelectedKabupatenId] = useState<number | null>(
    null
  );
  const [selectedKecamatanId, setSelectedKecamatanId] = useState<number | null>(
    null
  );
  const [search, setSearch] = useState('');
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search, 300);

  const {
    allProvinsi,
    islandGroupOptions,
    provinsiList,
    kabupatenList,
    kecamatanList,
    kelurahanList,
    loading,
    error,
    setError,
    clearError,
    createProvinsi,
    updateProvinsi,
    removeProvinsi,
    createKabupatenKota,
    updateKabupatenKota,
    removeKabupatenKota,
    createKecamatan,
    updateKecamatan,
    removeKecamatan,
    createKelurahan,
    updateKelurahan,
    removeKelurahan,
  } = useManajemenWilayahCrudResource(isOpen, {
    activeTab,
    islandGroup: selectedIslandGroup,
    provinsiId: selectedProvinsiId,
    kabupatenKotaId: selectedKabupatenId,
    kecamatanId: selectedKecamatanId,
    search: debouncedSearch,
  });

  useEffect(() => {
    if (!isOpen) {
      setActiveTab('provinsi');
      setSelectedIslandGroup(null);
      setSelectedProvinsiId(null);
      setSelectedKabupatenId(null);
      setSelectedKecamatanId(null);
      setSearch('');
      clearError();
    }
  }, [isOpen, clearError]);

  const islandGroupSelectOptions = useMemo(
    () =>
      islandGroupOptions.map((opt) => ({
        value: opt.value,
        label: opt.nama,
      })),
    [islandGroupOptions]
  );

  const islandGroupLabelByValue = useMemo(
    () => new Map(islandGroupOptions.map((opt) => [opt.value, opt.nama])),
    [islandGroupOptions]
  );

  const provinsiFields = useMemo<CrudFieldConfig<Provinsi>[]>(
    () => [
      ...createWilayahFields<Provinsi>('Nama Provinsi', 'Contoh: Jawa Barat'),
      {
        key: 'island_group',
        label: 'Gugus Pulau',
        type: 'select',
        optional: true,
        placeholder: 'Pilih Gugus Pulau...',
        options: islandGroupSelectOptions,
        renderValue: (row) =>
          row.island_group_label ??
          islandGroupLabelByValue.get(row.island_group ?? '') ??
          '-',
      },
    ],
    [islandGroupSelectOptions, islandGroupLabelByValue]
  );

  const kabupatenFields = useMemo(
    () =>
      createWilayahFields<KabupatenKota>(
        'Nama Kabupaten / Kota',
        'Contoh: Kota Bandung'
      ),
    []
  );

  const kecamatanFields = useMemo(
    () => createWilayahFields<Kecamatan>('Nama Kecamatan', 'Contoh: Coblong'),
    []
  );

  const kelurahanFields = useMemo(
    () => createWilayahFields<Kelurahan>('Nama Kelurahan', 'Contoh: Dago'),
    []
  );

  const kabupatenComputedColumns = useMemo<
    CrudComputedColumnConfig<KabupatenKota>[]
  >(
    () => [
      {
        key: 'provinsi_name',
        label: 'Provinsi',
        render: (row) =>
          row.provinsi?.name ??
          allProvinsi.find((p) => p.id === row.provinsi_id)?.name ??
          '-',
      },
    ],
    [allProvinsi]
  );

  const kecamatanComputedColumns = useMemo<
    CrudComputedColumnConfig<Kecamatan>[]
  >(
    () => [
      {
        key: 'kabupaten_kota_name',
        label: 'Kabupaten / Kota',
        render: (row) =>
          row.kabupaten_kota?.name ??
          kabupatenList.find((k) => k.id === row.kabupaten_kota_id)?.name ??
          '-',
      },
    ],
    [kabupatenList]
  );

  const kelurahanComputedColumns = useMemo<
    CrudComputedColumnConfig<Kelurahan>[]
  >(
    () => [
      {
        key: 'kecamatan_name',
        label: 'Kecamatan',
        render: (row) =>
          row.kecamatan?.name ??
          kecamatanList.find((k) => k.id === row.kecamatan_id)?.name ??
          '-',
      },
    ],
    [kecamatanList]
  );

  const tabsBar = (
    <div
      role="tablist"
      aria-label="Manajemen Wilayah Tabs"
      data-testid="manajemen-wilayah-tabs"
      className="flex flex-wrap items-end gap-1 border-b border-border pl-1"
    >
      {MANAJEMEN_WILAYAH_TABS.map((tab) => {
        const isSelected = tab.key === activeTab;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={isSelected}
            data-testid={`manajemen-wilayah-tab-${tab.key}`}
            onClick={() => {
              clearError();
              setSearch('');
              setActiveTab(tab.key);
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
  );

  const provinsiOptions = useMemo(
    () =>
      allProvinsi.map((item) => ({
        value: String(item.id),
        label: item.name,
      })),
    [allProvinsi]
  );

  const kabupatenOptions = useMemo(
    () =>
      kabupatenList.map((item) => ({
        value: String(item.id),
        label: item.name,
      })),
    [kabupatenList]
  );

  const kecamatanOptions = useMemo(
    () =>
      kecamatanList.map((item) => ({
        value: String(item.id),
        label: item.name,
      })),
    [kecamatanList]
  );

  const parentFilterBar = (
    <div
      data-testid="manajemen-wilayah-filter-bar"
      className="flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-3"
    >
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {activeTab === 'provinsi' && (
          <SelectInput
            id="manajemen-wilayah-filter-island-group"
            data-testid="manajemen-wilayah-filter-island-group"
            label="Gugus Pulau"
            placeholder="Semua Gugus Pulau..."
            options={islandGroupSelectOptions}
            value={selectedIslandGroup ?? ''}
            onChange={(e) => {
              clearError();
              setSelectedIslandGroup(
                e.target.value ? (e.target.value as IslandGroup) : null
              );
            }}
          />
        )}

        {activeTab !== 'provinsi' && (
          <SelectInput
            id="manajemen-wilayah-filter-provinsi"
            data-testid="manajemen-wilayah-filter-provinsi"
            label="Provinsi"
            placeholder="Semua / Pilih Provinsi..."
            options={provinsiOptions}
            value={selectedProvinsiId !== null ? String(selectedProvinsiId) : ''}
            onChange={(e) => {
              clearError();
              const nextId = e.target.value ? Number(e.target.value) : null;
              setSelectedProvinsiId(nextId);
              setSelectedKabupatenId(null);
              setSelectedKecamatanId(null);
            }}
          />
        )}

        {(activeTab === 'kecamatan' || activeTab === 'kelurahan') && (
          <SelectInput
            id="manajemen-wilayah-filter-kabupaten"
            data-testid="manajemen-wilayah-filter-kabupaten"
            label="Kabupaten / Kota"
            placeholder={
              selectedProvinsiId === null
                ? 'Pilih Provinsi dahulu...'
                : 'Semua / Pilih Kabupaten / Kota...'
            }
            options={kabupatenOptions}
            disabled={selectedProvinsiId === null}
            value={selectedKabupatenId !== null ? String(selectedKabupatenId) : ''}
            onChange={(e) => {
              clearError();
              const nextId = e.target.value ? Number(e.target.value) : null;
              setSelectedKabupatenId(nextId);
              setSelectedKecamatanId(null);
            }}
          />
        )}

        {activeTab === 'kelurahan' && (
          <SelectInput
            id="manajemen-wilayah-filter-kecamatan"
            data-testid="manajemen-wilayah-filter-kecamatan"
            label="Kecamatan"
            placeholder={
              selectedKabupatenId === null
                ? 'Pilih Kabupaten / Kota dahulu...'
                : 'Semua / Pilih Kecamatan...'
            }
            options={kecamatanOptions}
            disabled={selectedKabupatenId === null}
            value={selectedKecamatanId !== null ? String(selectedKecamatanId) : ''}
            onChange={(e) => {
              clearError();
              const nextId = e.target.value ? Number(e.target.value) : null;
              setSelectedKecamatanId(nextId);
            }}
          />
        )}

        <TextInput
          id="manajemen-wilayah-search"
          data-testid="manajemen-wilayah-search"
          label="Cari Wilayah"
          placeholder="Ketik nama wilayah..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              submitSearch();
            }
          }}
        />
      </div>

      {((activeTab === 'kabupaten_kota' && selectedProvinsiId === null) ||
        (activeTab === 'kecamatan' && selectedKabupatenId === null) ||
        (activeTab === 'kelurahan' && selectedKecamatanId === null)) && (
        <p
          data-testid="manajemen-wilayah-parent-hint"
          className="text-xs text-muted-foreground"
        >
          {activeTab === 'kabupaten_kota'
            ? 'Pilih Provinsi terlebih dahulu untuk menambah Kabupaten / Kota baru.'
            : activeTab === 'kecamatan'
              ? 'Pilih Provinsi dan Kabupaten / Kota terlebih dahulu untuk menambah Kecamatan baru.'
              : 'Pilih Provinsi, Kabupaten / Kota, dan Kecamatan terlebih dahulu untuk menambah Kelurahan baru.'}
        </p>
      )}
    </div>
  );

  const commonCrudProps = {
    isOpen,
    title: 'Manajemen Wilayah',
    subtitle:
      'Kelola data Provinsi, Kabupaten / Kota, Kecamatan, dan Kelurahan beserta jumlah penduduk',
    testId: 'manajemen-wilayah-crud-modal',
    tabs: tabsBar,
    summary: parentFilterBar,
    layout: 'split' as const,
    labelPlacement: 'left' as const,
    modalSize: 'expanded' as const,
    pageSize: 10,
    loading,
    error,
    onClose,
  };

  const handleInvalidPopulation = () => {
    setError('Jumlah penduduk harus berupa bilangan bulat non-negatif.');
  };

  if (activeTab === 'kabupaten_kota') {
    return (
      <CrudModal
        {...commonCrudProps}
        resetKey={`kabupaten_kota-${selectedProvinsiId ?? ''}`}
        fields={kabupatenFields}
        computedColumns={kabupatenComputedColumns}
        emptyMessage="Belum ada data kabupaten/kota."
        items={kabupatenList}
        onCreate={async (values) => {
          if (selectedProvinsiId === null) {
            setError(
              'Pilih Provinsi terlebih dahulu sebelum menambah Kabupaten / Kota.'
            );
            return;
          }
          const parsed = parseWilayahFormValues(values, 'create');
          if (!parsed) {
            handleInvalidPopulation();
            return;
          }
          await createKabupatenKota({
            provinsi_id: selectedProvinsiId,
            ...parsed,
          });
        }}
        onUpdate={async (id, values) => {
          const parsed = parseWilayahFormValues(values, 'update');
          if (!parsed) {
            handleInvalidPopulation();
            return;
          }
          const existing = kabupatenList.find((item) => item.id === id);
          const parentId = existing?.provinsi_id ?? selectedProvinsiId;
          if (!parentId) {
            setError('Provinsi induk tidak ditemukan untuk pembaruan data.');
            return;
          }
          await updateKabupatenKota(id, {
            provinsi_id: parentId,
            ...parsed,
          });
        }}
        onDelete={async (id) => {
          await removeKabupatenKota(id);
        }}
      />
    );
  }

  if (activeTab === 'kecamatan') {
    return (
      <CrudModal
        {...commonCrudProps}
        resetKey={`kecamatan-${selectedKabupatenId ?? ''}`}
        fields={kecamatanFields}
        computedColumns={kecamatanComputedColumns}
        emptyMessage="Belum ada data kecamatan."
        items={kecamatanList}
        onCreate={async (values) => {
          if (selectedKabupatenId === null) {
            setError(
              'Pilih Kabupaten / Kota terlebih dahulu sebelum menambah Kecamatan.'
            );
            return;
          }
          const parsed = parseWilayahFormValues(values, 'create');
          if (!parsed) {
            handleInvalidPopulation();
            return;
          }
          await createKecamatan({
            kabupaten_kota_id: selectedKabupatenId,
            ...parsed,
          });
        }}
        onUpdate={async (id, values) => {
          const parsed = parseWilayahFormValues(values, 'update');
          if (!parsed) {
            handleInvalidPopulation();
            return;
          }
          const existing = kecamatanList.find((item) => item.id === id);
          const parentId = existing?.kabupaten_kota_id ?? selectedKabupatenId;
          if (!parentId) {
            setError(
              'Kabupaten / Kota induk tidak ditemukan untuk pembaruan data.'
            );
            return;
          }
          await updateKecamatan(id, {
            kabupaten_kota_id: parentId,
            ...parsed,
          });
        }}
        onDelete={async (id) => {
          await removeKecamatan(id);
        }}
      />
    );
  }

  if (activeTab === 'kelurahan') {
    return (
      <CrudModal
        {...commonCrudProps}
        resetKey={`kelurahan-${selectedKecamatanId ?? ''}`}
        fields={kelurahanFields}
        computedColumns={kelurahanComputedColumns}
        emptyMessage="Belum ada data kelurahan."
        items={kelurahanList}
        onCreate={async (values) => {
          if (selectedKecamatanId === null) {
            setError(
              'Pilih Kecamatan terlebih dahulu sebelum menambah Kelurahan.'
            );
            return;
          }
          const parsed = parseWilayahFormValues(values, 'create');
          if (!parsed) {
            handleInvalidPopulation();
            return;
          }
          await createKelurahan({
            kecamatan_id: selectedKecamatanId,
            ...parsed,
          });
        }}
        onUpdate={async (id, values) => {
          const parsed = parseWilayahFormValues(values, 'update');
          if (!parsed) {
            handleInvalidPopulation();
            return;
          }
          const existing = kelurahanList.find((item) => item.id === id);
          const parentId = existing?.kecamatan_id ?? selectedKecamatanId;
          if (!parentId) {
            setError('Kecamatan induk tidak ditemukan untuk pembaruan data.');
            return;
          }
          await updateKelurahan(id, {
            kecamatan_id: parentId,
            ...parsed,
          });
        }}
        onDelete={async (id) => {
          await removeKelurahan(id);
        }}
      />
    );
  }

  return (
    <CrudModal
      {...commonCrudProps}
      resetKey="provinsi"
      fields={provinsiFields}
      emptyMessage="Belum ada data provinsi."
      items={provinsiList}
      onCreate={async (values) => {
        const parsed = parseWilayahFormValues(values, 'create');
        if (!parsed) {
          handleInvalidPopulation();
          return;
        }
        const rawIsland = (values.island_group ?? '').trim();
        await createProvinsi(
          rawIsland
            ? { ...parsed, island_group: rawIsland as IslandGroup }
            : parsed
        );
      }}
      onUpdate={async (id, values) => {
        const parsed = parseWilayahFormValues(values, 'update');
        if (!parsed) {
          handleInvalidPopulation();
          return;
        }
        const rawIsland = (values.island_group ?? '').trim();
        await updateProvinsi(id, {
          ...parsed,
          island_group: rawIsland ? (rawIsland as IslandGroup) : null,
        });
      }}
      onDelete={async (id) => {
        await removeProvinsi(id);
      }}
    />
  );
};
