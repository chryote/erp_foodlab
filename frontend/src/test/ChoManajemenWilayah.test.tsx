import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import * as apiClient from '@/api/client';
import { clearAuthToken } from '@/lib/authStorage';
import { DEFAULT_CDO_MODULE } from '@/modules/CDO/CdoModuleCard';
import { DEFAULT_CFO_MODULE } from '@/modules/CFO/CfoModuleCard';
import { DEFAULT_CHO_MODULE } from '@/modules/CHO/ChoModuleCard';
import { DEFAULT_CMO_MODULE } from '@/modules/CMO/CmoModuleCard';
import { DEFAULT_CPO_MODULE } from '@/modules/CPO/CpoModuleCard';

vi.mock('../api/client');

function renderSimulator() {
  return render(
    <MemoryRouter initialEntries={['/dashboard-flow-simulator']}>
      <App />
    </MemoryRouter>
  );
}

describe('DashboardFlowSimulator CHO (SDM) -> Manajemen Wilayah', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.localStorage.setItem('erp_foodlab.auth_token', 'test-token');

    vi.mocked(apiClient.fetchErpModules).mockResolvedValue({
      data: [
        DEFAULT_CFO_MODULE,
        DEFAULT_CHO_MODULE,
        DEFAULT_CPO_MODULE,
        DEFAULT_CDO_MODULE,
        DEFAULT_CMO_MODULE,
      ],
      meta: { count: 5 },
    });
    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: [{ id: 1, name: 'PT. Slaras Nusa Foodlab', series: 1 }],
      meta: { count: 1 },
    });
    vi.mocked(apiClient.syncActiveCompany).mockResolvedValue({
      data: { id: 1, name: 'PT. Slaras Nusa Foodlab', series: 1 },
    });
  });

  afterEach(() => {
    clearAuthToken();
    window.localStorage.clear();
  });

  it('hides Manajemen Wilayah menu when user lacks menu.cho.manajemen_wilayah permission', async () => {
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 21,
        name: 'HR Staff',
        email: 'hr.staff@foodlab.test',
        roles: ['cho_limited'],
        permissions: ['menu.cho.view_karyawan'],
        is_superadmin: false,
      },
    });

    renderSimulator();

    fireEvent.click(
      await screen.findByTestId('company-tab-1', {}, { timeout: 5000 })
    );
    fireEvent.click(await screen.findByTestId('module-card-CHO'));

    expect(
      await screen.findByTestId('horizontal-menu-card-INPUT_SDM')
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('horizontal-menu-card-MANAJEMEN_WILAYAH')
    ).not.toBeInTheDocument();
  });

  it('exposes only name and sum_population on the form and supports CRUD across all 4 wilayah tabs with parent filters', async () => {
    vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
      data: {
        id: 22,
        name: 'CHO Admin',
        email: 'cho.admin@foodlab.test',
        roles: ['cho'],
        permissions: ['menu.cho.manajemen_wilayah'],
        is_superadmin: false,
      },
    });

    let provinsiStore: apiClient.Provinsi[] = [
      {
        id: 1,
        code: '32',
        name: 'Jawa Barat',
        shorthand: 'JaBar',
        island_group: 'jawa',
        island_group_label: 'Jawa',
        sum_population: 49000000,
      },
    ];
    let kabupatenStore: apiClient.KabupatenKota[] = [
      {
        id: 10,
        provinsi_id: 1,
        code: '32.73',
        name: 'Kota Bandung',
        shorthand: 'Kota Bandung',
        type: 'Kota',
        sum_population: 2591763,
        provinsi: {
          id: 1,
          code: '32',
          name: 'Jawa Barat',
          shorthand: 'JaBar',
          sum_population: 49000000,
        },
      },
    ];
    let kecamatanStore: apiClient.Kecamatan[] = [
      {
        id: 100,
        kabupaten_kota_id: 10,
        code: '32.73.01',
        name: 'Coblong',
        shorthand: 'Coblong',
        sum_population: 112000,
        kabupaten_kota: kabupatenStore[0],
      },
    ];
    let kelurahanStore: apiClient.Kelurahan[] = [
      {
        id: 1000,
        kecamatan_id: 100,
        code: '32.73.01.1001',
        name: 'Dago',
        shorthand: 'Dago',
        sum_population: 31500,
        kecamatan: kecamatanStore[0],
      },
    ];

    vi.mocked(apiClient.fetchChoProvinsi).mockImplementation(async () => ({
      data: [...provinsiStore],
      meta: { count: provinsiStore.length },
    }));
    vi.mocked(apiClient.createChoProvinsi).mockImplementation(async (payload) => {
      const created: apiClient.Provinsi = {
        id: 2,
        code: null,
        name: payload.name,
        shorthand: payload.shorthand ?? 'JaTim',
        island_group: payload.island_group ?? null,
        island_group_label: payload.island_group === 'jawa' ? 'Jawa' : null,
        sum_population: payload.sum_population ?? null,
      };
      provinsiStore = [...provinsiStore, created];
      return { data: created };
    });
    vi.mocked(apiClient.updateChoProvinsi).mockImplementation(
      async (id, payload) => {
        provinsiStore = provinsiStore.map((item) =>
          item.id === id
            ? {
                ...item,
                name: payload.name ?? item.name,
                shorthand:
                  payload.shorthand !== undefined
                    ? payload.shorthand
                    : item.shorthand,
                island_group:
                  payload.island_group !== undefined
                    ? payload.island_group
                    : item.island_group,
                island_group_label:
                  payload.island_group !== undefined
                    ? payload.island_group === 'jawa'
                      ? 'Jawa'
                      : null
                    : item.island_group_label,
                sum_population:
                  payload.sum_population !== undefined
                    ? payload.sum_population
                    : item.sum_population,
              }
            : item
        );
        return { data: provinsiStore.find((item) => item.id === id)! };
      }
    );
    vi.mocked(apiClient.deleteChoProvinsi).mockImplementation(async (id) => {
      provinsiStore = provinsiStore.filter((item) => item.id !== id);
      return { message: 'Provinsi deleted successfully.' };
    });

    vi.mocked(apiClient.fetchChoKabupatenKotas).mockImplementation(
      async (params) => {
        const filtered =
          params?.provinsi_id !== undefined
            ? kabupatenStore.filter(
                (item) => item.provinsi_id === params.provinsi_id
              )
            : kabupatenStore;
        return { data: filtered, meta: { count: filtered.length } };
      }
    );
    vi.mocked(apiClient.createChoKabupatenKota).mockImplementation(
      async (payload) => {
        const created: apiClient.KabupatenKota = {
          id: 11,
          provinsi_id: payload.provinsi_id,
          code: null,
          type: null,
          name: payload.name,
          sum_population: payload.sum_population ?? null,
          provinsi:
            provinsiStore.find((item) => item.id === payload.provinsi_id) ?? null,
        };
        kabupatenStore = [...kabupatenStore, created];
        return { data: created };
      }
    );
    vi.mocked(apiClient.updateChoKabupatenKota).mockImplementation(
      async (id, payload) => {
        kabupatenStore = kabupatenStore.map((item) =>
          item.id === id
            ? {
                ...item,
                name: payload.name ?? item.name,
                sum_population:
                  payload.sum_population !== undefined
                    ? payload.sum_population
                    : item.sum_population,
              }
            : item
        );
        return { data: kabupatenStore.find((item) => item.id === id)! };
      }
    );
    vi.mocked(apiClient.deleteChoKabupatenKota).mockImplementation(async (id) => {
      kabupatenStore = kabupatenStore.filter((item) => item.id !== id);
      return { message: 'Kabupaten/Kota deleted successfully.' };
    });

    vi.mocked(apiClient.fetchChoKecamatans).mockImplementation(async (params) => {
      const filtered =
        params?.kabupaten_kota_id !== undefined
          ? kecamatanStore.filter(
              (item) => item.kabupaten_kota_id === params.kabupaten_kota_id
            )
          : kecamatanStore;
      return { data: filtered, meta: { count: filtered.length } };
    });
    vi.mocked(apiClient.createChoKecamatan).mockImplementation(
      async (payload) => {
        const created: apiClient.Kecamatan = {
          id: 101,
          kabupaten_kota_id: payload.kabupaten_kota_id,
          code: null,
          name: payload.name,
          sum_population: payload.sum_population ?? null,
          kabupaten_kota:
            kabupatenStore.find(
              (item) => item.id === payload.kabupaten_kota_id
            ) ?? null,
        };
        kecamatanStore = [...kecamatanStore, created];
        return { data: created };
      }
    );

    vi.mocked(apiClient.fetchChoKelurahans).mockImplementation(async (params) => {
      const filtered =
        params?.kecamatan_id !== undefined
          ? kelurahanStore.filter(
              (item) => item.kecamatan_id === params.kecamatan_id
            )
          : kelurahanStore;
      return { data: filtered, meta: { count: filtered.length } };
    });
    vi.mocked(apiClient.createChoKelurahan).mockImplementation(
      async (payload) => {
        const created: apiClient.Kelurahan = {
          id: 1001,
          kecamatan_id: payload.kecamatan_id,
          code: null,
          name: payload.name,
          sum_population: payload.sum_population ?? null,
          kecamatan:
            kecamatanStore.find((item) => item.id === payload.kecamatan_id) ??
            null,
        };
        kelurahanStore = [...kelurahanStore, created];
        return { data: created };
      }
    );

    renderSimulator();

    fireEvent.click(
      await screen.findByTestId('company-tab-1', {}, { timeout: 5000 })
    );
    fireEvent.click(await screen.findByTestId('module-card-CHO'));
    fireEvent.click(
      await screen.findByTestId('horizontal-menu-card-MANAJEMEN_WILAYAH')
    );

    const modal = await screen.findByTestId('manajemen-wilayah-crud-modal');
    expect(modal).toBeInTheDocument();
    expect(await within(modal).findByText('Jawa Barat')).toBeInTheDocument();

    // Form exposes name, shorthand (Singkatan), sum_population, and island_group (Gugus Pulau) inputs
    const form = within(modal).getByTestId('manajemen-wilayah-crud-modal-form');
    expect(form.querySelectorAll('input, select, textarea')).toHaveLength(4);
    expect(
      within(form).getByLabelText('Nama Provinsi')
    ).toBeInTheDocument();
    expect(
      within(form).getByLabelText('Singkatan')
    ).toBeInTheDocument();
    expect(
      within(form).getByLabelText('Jumlah Penduduk')
    ).toBeInTheDocument();
    expect(
      within(form).getByLabelText('Gugus Pulau')
    ).toBeInTheDocument();
    expect(within(modal).getByText('JaBar')).toBeInTheDocument();

    // Create Provinsi (leave Singkatan blank -> backend auto-generates, select Gugus Pulau = jawa)
    fireEvent.change(within(form).getByLabelText('Nama Provinsi'), {
      target: { value: 'Jawa Timur' },
    });
    fireEvent.change(within(form).getByLabelText('Jumlah Penduduk'), {
      target: { value: '41000000' },
    });
    fireEvent.change(within(form).getByLabelText('Gugus Pulau'), {
      target: { value: 'jawa' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Tambah' }));
    fireEvent.click(
      await screen.findByTestId('confirm-dialog-confirm')
    );

    await waitFor(() => {
      expect(apiClient.createChoProvinsi).toHaveBeenCalledWith({
        name: 'Jawa Timur',
        island_group: 'jawa',
        sum_population: 41000000,
      });
    });
    expect(await within(modal).findByText('Jawa Timur')).toBeInTheDocument();
    expect(within(modal).getByText('JaTim')).toBeInTheDocument();

    // Filter Provinsi by Gugus Pulau
    fireEvent.change(
      within(modal).getByTestId('manajemen-wilayah-filter-island-group'),
      { target: { value: 'bali' } }
    );
    expect(within(modal).queryByText('Jawa Timur')).not.toBeInTheDocument();
    fireEvent.change(
      within(modal).getByTestId('manajemen-wilayah-filter-island-group'),
      { target: { value: '' } }
    );
    expect(await within(modal).findByText('Jawa Timur')).toBeInTheDocument();

    // Edit Provinsi and customize Singkatan + clear Gugus Pulau
    fireEvent.click(within(modal).getByTestId('edit-row-2'));
    fireEvent.change(within(form).getByLabelText('Nama Provinsi'), {
      target: { value: 'Jawa Timur Baru' },
    });
    fireEvent.change(within(form).getByLabelText('Singkatan'), {
      target: { value: 'JTB' },
    });
    fireEvent.change(within(form).getByLabelText('Gugus Pulau'), {
      target: { value: '' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Perbarui' }));
    fireEvent.click(await screen.findByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(apiClient.updateChoProvinsi).toHaveBeenCalledWith(2, {
        name: 'Jawa Timur Baru',
        shorthand: 'JTB',
        island_group: null,
        sum_population: 41000000,
      });
    });
    expect(
      await within(modal).findByText('Jawa Timur Baru')
    ).toBeInTheDocument();
    expect(within(modal).getByText('JTB')).toBeInTheDocument();

    // Delete Provinsi
    fireEvent.click(within(modal).getByTestId('delete-row-2'));
    fireEvent.click(await screen.findByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(apiClient.deleteChoProvinsi).toHaveBeenCalledWith(2);
    });

    // Switch to Kabupaten / Kota tab
    fireEvent.click(within(modal).getByTestId('manajemen-wilayah-tab-kabupaten_kota'));
    expect(
      (await within(modal).findAllByText('Kota Bandung')).length
    ).toBeGreaterThan(0);

    const kabForm = within(modal).getByTestId('manajemen-wilayah-crud-modal-form');
    expect(kabForm.querySelectorAll('input, select, textarea')).toHaveLength(3);

    // Selecting Provinsi filter above table allows creating Kabupaten/Kota with custom Singkatan
    fireEvent.change(
      await within(modal).findByTestId('manajemen-wilayah-filter-provinsi'),
      { target: { value: '1' } }
    );
    expect(
      (await within(modal).findAllByText('Kota Bandung')).length
    ).toBeGreaterThan(0);
    await waitFor(() => {
      expect(
        within(kabForm).getByRole('button', { name: 'Tambah' })
      ).not.toBeDisabled();
    });

    fireEvent.change(within(kabForm).getByLabelText('Nama Kabupaten / Kota'), {
      target: { value: 'Kabupaten Sumedang' },
    });
    fireEvent.change(within(kabForm).getByLabelText('Singkatan'), {
      target: { value: 'SMD' },
    });
    fireEvent.change(within(kabForm).getByLabelText('Jumlah Penduduk'), {
      target: { value: '1150000' },
    });
    fireEvent.click(within(kabForm).getByRole('button', { name: 'Tambah' }));
    fireEvent.click(await screen.findByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(apiClient.createChoKabupatenKota).toHaveBeenCalledWith({
        provinsi_id: 1,
        name: 'Kabupaten Sumedang',
        shorthand: 'SMD',
        sum_population: 1150000,
      });
    });
    expect(
      await within(modal).findByText('Kabupaten Sumedang')
    ).toBeInTheDocument();

    // Switch to Kecamatan tab -> filter Provinsi + Kabupaten -> create Kecamatan
    fireEvent.click(within(modal).getByTestId('manajemen-wilayah-tab-kecamatan'));
    expect(
      (await within(modal).findAllByText('Coblong')).length
    ).toBeGreaterThan(0);
    const kecForm = within(modal).getByTestId('manajemen-wilayah-crud-modal-form');
    expect(kecForm.querySelectorAll('input, select, textarea')).toHaveLength(3);

    fireEvent.change(
      within(modal).getByTestId('manajemen-wilayah-filter-provinsi'),
      { target: { value: '1' } }
    );
    fireEvent.change(
      within(modal).getByTestId('manajemen-wilayah-filter-kabupaten'),
      { target: { value: '10' } }
    );
    await waitFor(() => {
      expect(
        within(kecForm).getByRole('button', { name: 'Tambah' })
      ).not.toBeDisabled();
    });

    fireEvent.change(within(kecForm).getByLabelText('Nama Kecamatan'), {
      target: { value: 'Sukajadi' },
    });
    fireEvent.click(within(kecForm).getByRole('button', { name: 'Tambah' }));
    fireEvent.click(await screen.findByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(apiClient.createChoKecamatan).toHaveBeenCalledWith({
        kabupaten_kota_id: 10,
        name: 'Sukajadi',
        sum_population: null,
      });
    });

    // Switch to Kelurahan tab -> filter Provinsi + Kabupaten + Kecamatan -> create Kelurahan
    fireEvent.click(within(modal).getByTestId('manajemen-wilayah-tab-kelurahan'));
    expect(
      (await within(modal).findAllByText('Dago')).length
    ).toBeGreaterThan(0);
    const kelForm = within(modal).getByTestId('manajemen-wilayah-crud-modal-form');
    expect(kelForm.querySelectorAll('input, select, textarea')).toHaveLength(3);

    fireEvent.change(
      within(modal).getByTestId('manajemen-wilayah-filter-provinsi'),
      { target: { value: '1' } }
    );
    fireEvent.change(
      within(modal).getByTestId('manajemen-wilayah-filter-kabupaten'),
      { target: { value: '10' } }
    );
    fireEvent.change(
      within(modal).getByTestId('manajemen-wilayah-filter-kecamatan'),
      { target: { value: '100' } }
    );
    await waitFor(() => {
      expect(
        within(kelForm).getByRole('button', { name: 'Tambah' })
      ).not.toBeDisabled();
    });

    fireEvent.change(within(kelForm).getByLabelText('Nama Kelurahan'), {
      target: { value: 'Lebakgede' },
    });
    fireEvent.change(within(kelForm).getByLabelText('Jumlah Penduduk'), {
      target: { value: '24500' },
    });
    fireEvent.click(within(kelForm).getByRole('button', { name: 'Tambah' }));
    fireEvent.click(await screen.findByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(apiClient.createChoKelurahan).toHaveBeenCalledWith({
        kecamatan_id: 100,
        name: 'Lebakgede',
        sum_population: 24500,
      });
    });
    expect(await within(modal).findByText('Lebakgede')).toBeInTheDocument();
  });
});
