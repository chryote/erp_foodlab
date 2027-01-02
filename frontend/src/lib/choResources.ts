import { useCallback, useMemo, useRef, useState } from 'react';
import { getApiErrorMessage } from '@/lib/apiErrors';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  ApiRequestError,
  type ChoEnums,
  type Company,
  type Employee,
  type EmployeeAttendance,
  type EmployeeAttendancePayload,
  type EmployeePayload,
  type EmployeePosition,
  type EmployeePositionPayload,
  type EmployeeShift,
  type EmployeeShiftAssignment,
  type EmployeeShiftAssignmentPayload,
  type EmployeeShiftPayload,
  type EmployeeTeam,
  type EmployeeTeamAssignment,
  type EmployeeTeamAssignmentPayload,
  type EmployeeTeamPayload,
  type EmployeeType,
  type EmploymentStatus,
  type EmploymentStatusPayload,
  type Holiday,
  type HolidayPayload,
  type IslandGroup,
  type KabupatenKota,
  type KabupatenKotaPayload,
  type Kecamatan,
  type KecamatanPayload,
  type Kelurahan,
  type KelurahanPayload,
  type PayrollGrade,
  type PayrollGradePayload,
  type PayrollWorkspaceData,
  type Provinsi,
  type ProvinsiPayload,
  type SaveEmployeePayrollPayload,
  type ScanEmployeeAttendancePayload,
  type ScanEmployeeAttendanceResponse,
  type TaxStatus,
  type TaxStatusPayload,
  createChoKabupatenKota,
  createChoKecamatan,
  createChoKelurahan,
  createChoProvinsi,
  createEmployee,
  createEmployeeAttendance,
  createEmployeePosition,
  createEmployeeShift,
  createEmployeeShiftAssignment,
  createEmployeeTeam,
  createEmployeeTeamAssignment,
  createEmploymentStatus,
  createHoliday,
  createPayrollGrade,
  createTaxStatus,
  deleteChoKabupatenKota,
  deleteChoKecamatan,
  deleteChoKelurahan,
  deleteChoProvinsi,
  deleteEmployee,
  deleteEmployeeAttendance,
  deleteEmployeePosition,
  deleteEmployeeShift,
  deleteEmployeeShiftAssignment,
  deleteEmployeeTeam,
  deleteEmployeeTeamAssignment,
  deleteEmploymentStatus,
  deleteHoliday,
  deletePayrollGrade,
  deleteTaxStatus,
  fetchActiveCompanyEmployees,
  fetchChoEnums,
  fetchChoKabupatenKotas,
  fetchChoKecamatans,
  fetchChoKelurahans,
  fetchChoProvinsi,
  fetchEmployeeAttendances,
  fetchEmployeePositions,
  fetchEmployeeShiftAssignments,
  fetchEmployeeShifts,
  fetchEmployeeTeamAssignments,
  fetchEmployeeTeams,
  fetchEmployees,
  fetchEmploymentStatuses,
  fetchHolidays,
  fetchPayrollGrades,
  fetchPayrollWorkspace,
  fetchTaxStatuses,
  finalizeEmployeePayrollRow,
  saveEmployeePayrollRow,
  scanEmployeeAttendance,
  syncHolidays,
  updateChoKabupatenKota,
  updateChoKecamatan,
  updateChoKelurahan,
  updateChoProvinsi,
  updateEmployee,
  updateEmployeeAttendance,
  updateEmployeePosition,
  updateEmployeeShift,
  updateEmployeeShiftAssignment,
  updateEmployeeTeam,
  updateEmployeeTeamAssignment,
  updateEmploymentStatus,
  updateHoliday,
  updatePayrollGrade,
  updateTaxStatus,
  uploadEmployeeDocument,
} from '@/api/client';

export const DEFAULT_CHO_ENUMS: ChoEnums = {
  agama: [
    { value: 'islam', nama: 'Islam' },
    { value: 'kristen', nama: 'Kristen' },
    { value: 'katolik', nama: 'Katolik' },
    { value: 'hindu', nama: 'Hindu' },
    { value: 'buddha', nama: 'Buddha' },
    { value: 'konghucu', nama: 'Konghucu' },
    { value: 'lainnya', nama: 'Lainnya' },
  ],
  golongan_darah: [
    { value: 'a', nama: 'A' },
    { value: 'b', nama: 'B' },
    { value: 'ab', nama: 'AB' },
    { value: 'o', nama: 'O' },
    { value: 'tidak_tahu', nama: 'Tidak Tahu' },
  ],
  jenis_kelamin: [
    { value: 'laki_laki', nama: 'Laki-laki' },
    { value: 'perempuan', nama: 'Perempuan' },
  ],
  jenis_dokumen: [
    { value: 'ktp', nama: 'KTP', allowed_formats: ['.pdf', '.jpg', '.jpeg', '.png'] },
    { value: 'kk', nama: 'Kartu Keluarga (KK)', allowed_formats: ['.pdf', '.jpg', '.jpeg', '.png'] },
    { value: 'npwp', nama: 'NPWP', allowed_formats: ['.pdf', '.jpg', '.jpeg', '.png'] },
    { value: 'bpjs_kesehatan', nama: 'BPJS Kesehatan', allowed_formats: ['.pdf', '.jpg', '.jpeg', '.png'] },
    { value: 'bpjs_ketenagakerjaan', nama: 'BPJS Ketenagakerjaan', allowed_formats: ['.pdf', '.jpg', '.jpeg', '.png'] },
    { value: 'pas_foto', nama: 'Pas Foto', allowed_formats: ['.jpg', '.jpeg', '.png'] },
    { value: 'cv', nama: 'Curriculum Vitae (CV)', allowed_formats: ['.pdf', '.doc', '.docx'] },
    { value: 'ijazah', nama: 'Ijazah', allowed_formats: ['.pdf', '.jpg', '.jpeg', '.png'] },
    { value: 'transkrip', nama: 'Transkrip Nilai', allowed_formats: ['.pdf', '.jpg', '.jpeg', '.png'] },
    { value: 'kontrak_kerja', nama: 'Kontrak Kerja', allowed_formats: ['.pdf'] },
    { value: 'sertifikat', nama: 'Sertifikat', allowed_formats: ['.pdf', '.jpg', '.jpeg', '.png'] },
  ],
  employee_type: [
    { value: 'office', nama: 'Office' },
    { value: 'outlet', nama: 'Outlet' },
  ],
  island_group: [
    { value: 'sumatera', nama: 'Sumatera' },
    { value: 'jawa', nama: 'Jawa' },
    { value: 'bali', nama: 'Bali' },
    { value: 'lombok', nama: 'Lombok' },
    { value: 'kalimantan', nama: 'Kalimantan' },
    { value: 'sulawesi', nama: 'Sulawesi' },
    { value: 'maluku', nama: 'Maluku' },
    { value: 'papua', nama: 'Papua' },
  ],
};

export const choQueryKeys = {
  enums: ['cho', 'enums'] as const,
  employeePositions: ['cho', 'employee-positions'] as const,
  employmentStatuses: ['cho', 'employment-statuses'] as const,
  payrollGrades: ['cho', 'payroll-grades'] as const,
  taxStatuses: ['cho', 'tax-statuses'] as const,
  employees: ['cho', 'employees'] as const,
  activeCompanyEmployees: (companyId: number | null) =>
    ['cho', 'employees', 'active-company', companyId] as const,
  employeeShifts: ['cho', 'hr', 'employee-shifts'] as const,
  employeeShiftAssignments: ['cho', 'hr', 'employee-shift-assignments'] as const,
  employeeTeams: ['cho', 'employee-teams'] as const,
  employeeTeamAssignments: ['cho', 'employee-team-assignments'] as const,
  employeeAttendances: ['cho', 'hr', 'employee-attendances'] as const,
  holidays: ['cho', 'hr', 'holidays'] as const,
  payrollWorkspace: (companyId: number | null, period: string) =>
    ['cho', 'payroll', 'workspace', companyId, period] as const,
  wilayahProvinsi: ['cho', 'wilayah', 'provinsi'] as const,
  wilayahKabupaten: ['cho', 'wilayah', 'kabupaten-kotas'] as const,
  wilayahKecamatan: ['cho', 'wilayah', 'kecamatans'] as const,
  wilayahKelurahan: ['cho', 'wilayah', 'kelurahans'] as const,
};

export const CHO_LIST_PAGE_SIZE = 10;

type ChoListPage<T> = {
  data: T[];
  meta: { last_page?: number };
};

async function requireChoListPage<T>(
  request: Promise<ChoListPage<T>>,
  resourceName: string
): Promise<ChoListPage<T>> {
  const response = await request;
  if (!response || !Array.isArray(response.data) || !response.meta) {
    throw new Error(`Respons daftar ${resourceName} tidak valid.`);
  }
  return response;
}

function getNextChoListPage<T>(
  response: ChoListPage<T>,
  page: number
): number | undefined {
  if (response.meta.last_page !== undefined) {
    return page < response.meta.last_page ? page + 1 : undefined;
  }
  return response.data.length === CHO_LIST_PAGE_SIZE ? page + 1 : undefined;
}

export function useInfiniteEmployeesQuery(
  companyId: number | null,
  search: string,
  sort: string,
  enabled = true,
  employeeType?: EmployeeType
) {
  return useInfiniteQuery({
    queryKey: [
      ...choQueryKeys.employees,
      'infinite',
      companyId,
      search,
      sort,
      employeeType ?? 'all',
    ],
    queryFn: ({ pageParam }) =>
      requireChoListPage(
        fetchEmployees({
          page: pageParam,
          per_page: CHO_LIST_PAGE_SIZE,
          company_id: companyId ?? undefined,
          employee_type: employeeType,
          search: search.trim() || undefined,
          sort,
        }),
        'karyawan'
      ),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextChoListPage(lastPage, lastPageParam),
    enabled: enabled && companyId !== null,
  });
}

export function useInfiniteEmployeeShiftsQuery(
  companyId: number | null,
  sort: string,
  search = '',
  enabled = true
) {
  return useInfiniteQuery({
    queryKey: [
      ...choQueryKeys.employeeShifts,
      'infinite',
      companyId,
      sort,
      search,
    ],
    queryFn: ({ pageParam }) =>
      requireChoListPage(
        fetchEmployeeShifts({
          page: pageParam,
          per_page: CHO_LIST_PAGE_SIZE,
          company_id: companyId ?? undefined,
          search: search.trim() || undefined,
          sort,
        }),
        'shift'
      ),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextChoListPage(lastPage, lastPageParam),
    enabled: enabled && companyId !== null,
  });
}

export function useInfiniteEmployeeShiftAssignmentsQuery(
  companyId: number | null,
  sort: string,
  enabled = true
) {
  return useInfiniteQuery({
    queryKey: [
      ...choQueryKeys.employeeShiftAssignments,
      'infinite',
      companyId,
      sort,
    ],
    queryFn: ({ pageParam }) =>
      requireChoListPage(
        fetchEmployeeShiftAssignments({
          page: pageParam,
          per_page: CHO_LIST_PAGE_SIZE,
          company_id: companyId ?? undefined,
          sort,
        }),
        'penugasan shift'
      ),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextChoListPage(lastPage, lastPageParam),
    enabled: enabled && companyId !== null,
  });
}

export function useInfiniteEmployeeAttendancesQuery(
  companyId: number | null,
  sort: string,
  enabled = true,
  employeeId?: number,
  dateStart?: string,
  dateEnd?: string
) {
  return useInfiniteQuery({
    queryKey: [
      ...choQueryKeys.employeeAttendances,
      'infinite',
      companyId,
      sort,
      employeeId ?? null,
      dateStart ?? null,
      dateEnd ?? null,
    ],
    queryFn: ({ pageParam }) =>
      requireChoListPage(
        fetchEmployeeAttendances({
          page: pageParam,
          per_page: CHO_LIST_PAGE_SIZE,
          company_id: companyId ?? undefined,
          employee_id: employeeId,
          date_start: dateStart,
          date_end: dateEnd,
          sort,
        }),
        'absensi'
      ),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextChoListPage(lastPage, lastPageParam),
    enabled: enabled && companyId !== null,
  });
}

export function useInfiniteHolidaysQuery(
  year: number,
  month: number | null,
  search: string,
  sort: string,
  enabled = true
) {
  return useInfiniteQuery({
    queryKey: [
      ...choQueryKeys.holidays,
      'infinite',
      year,
      month ?? 'all',
      search,
      sort,
    ],
    queryFn: ({ pageParam }) =>
      requireChoListPage(
        fetchHolidays({
          page: pageParam,
          per_page: CHO_LIST_PAGE_SIZE,
          year,
          month: month ?? undefined,
          search: search.trim() || undefined,
          sort,
        }),
        'hari libur'
      ),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextChoListPage(lastPage, lastPageParam),
    enabled,
  });
}

export function useInfiniteEmployeePositionsQuery(
  search: string,
  sort: string,
  enabled = true
) {
  return useInfiniteQuery({
    queryKey: [...choQueryKeys.employeePositions, 'infinite', search, sort],
    queryFn: ({ pageParam }) =>
      requireChoListPage(
        fetchEmployeePositions({
          page: pageParam,
          per_page: CHO_LIST_PAGE_SIZE,
          search: search.trim() || undefined,
          sort,
        }),
        'jabatan'
      ),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextChoListPage(lastPage, lastPageParam),
    enabled,
  });
}

export function useInfiniteEmploymentStatusesQuery(
  search: string,
  sort: string,
  enabled = true
) {
  return useInfiniteQuery({
    queryKey: [...choQueryKeys.employmentStatuses, 'infinite', search, sort],
    queryFn: ({ pageParam }) =>
      requireChoListPage(
        fetchEmploymentStatuses({
          page: pageParam,
          per_page: CHO_LIST_PAGE_SIZE,
          search: search.trim() || undefined,
          sort,
        }),
        'status karyawan'
      ),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextChoListPage(lastPage, lastPageParam),
    enabled,
  });
}

export function useInfinitePayrollGradesQuery(
  search: string,
  sort: string,
  enabled = true
) {
  return useInfiniteQuery({
    queryKey: [...choQueryKeys.payrollGrades, 'infinite', search, sort],
    queryFn: ({ pageParam }) =>
      requireChoListPage(
        fetchPayrollGrades({
          page: pageParam,
          per_page: CHO_LIST_PAGE_SIZE,
          search: search.trim() || undefined,
          sort,
        }),
        'payroll grade'
      ),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextChoListPage(lastPage, lastPageParam),
    enabled,
  });
}

export function useInfiniteTaxStatusesQuery(
  search: string,
  sort: string,
  enabled = true
) {
  return useInfiniteQuery({
    queryKey: [...choQueryKeys.taxStatuses, 'infinite', search, sort],
    queryFn: ({ pageParam }) =>
      requireChoListPage(
        fetchTaxStatuses({
          page: pageParam,
          per_page: CHO_LIST_PAGE_SIZE,
          search: search.trim() || undefined,
          sort,
        }),
        'status pajak'
      ),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      getNextChoListPage(lastPage, lastPageParam),
    enabled,
  });
}

export interface ApiErrorInfo {
  id: number;
  title: string;
  message: string;
  errors: string[];
  fieldErrors?: Record<string, string[]>;
}

function getErrorMessage(err: unknown, fallback: string): string | null {
  return getApiErrorMessage(err, fallback);
}

function extractApiErrorInfo(
  err: unknown,
  fallback: string,
  id: number
): ApiErrorInfo {
  if (err instanceof ApiRequestError) {
    const fieldErrors = err.errors;
    const flat = fieldErrors
      ? Array.from(new Set(Object.values(fieldErrors).flat().filter(Boolean)))
      : [];
    const isValidation = err.status === 422 || flat.length > 0;
    const humanMessage = getApiErrorMessage(err, fallback);
    return {
      id,
      title: isValidation ? 'Validasi Data Gagal' : 'Permintaan Tidak Dapat Diproses',
      message: isValidation
        ? 'Data ditolak oleh validasi server. Silakan periksa kembali kolom yang bermasalah:'
        : humanMessage ?? fallback,
      errors: flat.length > 0 ? flat : [humanMessage ?? fallback],
      fieldErrors,
    };
  }

  const message = err instanceof Error ? err.message : fallback;
  const maybeRecord = err as { errors?: Record<string, string[]> } | null;
  const fieldErrors =
    maybeRecord && typeof maybeRecord === 'object' && maybeRecord.errors
      ? maybeRecord.errors
      : undefined;
  const flat = fieldErrors
    ? Array.from(new Set(Object.values(fieldErrors).flat().filter(Boolean)))
    : [];
  const isValidation =
    flat.length > 0 || message.includes('422') || /validasi/i.test(message);

  return {
    id,
    title: isValidation ? 'Validasi Backend Gagal' : 'Permintaan API Gagal',
    message: isValidation
      ? 'Data ditolak oleh validasi server. Silakan periksa kembali kolom yang bermasalah:'
      : message,
    errors: flat.length > 0 ? flat : [message],
    fieldErrors,
  };
}

export function useChoEnumsResource(enabled: boolean) {
  const enumsQuery = useQuery<ChoEnums>({
    queryKey: choQueryKeys.enums,
    queryFn: async () => {
      const res = await fetchChoEnums();
      return res?.data ?? DEFAULT_CHO_ENUMS;
    },
    enabled,
  });

  return {
    enums: enumsQuery.data ?? DEFAULT_CHO_ENUMS,
    loading: enumsQuery.isLoading,
  };
}

export function useMasterKaryawanCrudResource(enabled: boolean) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);

  const positionsQuery = useQuery<EmployeePosition[]>({
    queryKey: choQueryKeys.employeePositions,
    queryFn: async () => {
      const res = await fetchEmployeePositions();
      return res?.data ?? [];
    },
    enabled,
  });

  const statusesQuery = useQuery<EmploymentStatus[]>({
    queryKey: choQueryKeys.employmentStatuses,
    queryFn: async () => {
      const res = await fetchEmploymentStatuses();
      return res?.data ?? [];
    },
    enabled,
  });

  const gradesQuery = useQuery<PayrollGrade[]>({
    queryKey: choQueryKeys.payrollGrades,
    queryFn: async () => {
      const res = await fetchPayrollGrades();
      return res?.data ?? [];
    },
    enabled,
  });

  const taxStatusesQuery = useQuery<TaxStatus[]>({
    queryKey: choQueryKeys.taxStatuses,
    queryFn: async () => {
      const res = await fetchTaxStatuses();
      return res?.data ?? [];
    },
    enabled,
  });

  const allPositions = positionsQuery.data ?? [];
  const allStatuses = statusesQuery.data ?? [];
  const allGrades = gradesQuery.data ?? [];
  const allTaxStatuses = taxStatusesQuery.data ?? [];

  const positions = allPositions;
  const statuses = allStatuses;
  const grades = allGrades;
  const taxStatuses = allTaxStatuses;

  const invalidateEmployeeRefs = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: choQueryKeys.employees });
  }, [queryClient]);

  // EmployeePositions mutations
  const createPositionMutation = useMutation({
    mutationFn: async (payload: EmployeePositionPayload) => {
      const res = await createEmployeePosition(payload);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<EmployeePosition[]>(
        choQueryKeys.employeePositions,
        (prev = []) => [created, ...prev]
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.employeePositions,
      });
    },
  });

  const updatePositionMutation = useMutation({
    mutationFn: async (input: {
      id: number;
      payload: EmployeePositionPayload;
    }) => {
      const res = await updateEmployeePosition(input.id, input.payload);
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<EmployeePosition[]>(
        choQueryKeys.employeePositions,
        (prev = []) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.employeePositions,
      });
      invalidateEmployeeRefs();
    },
  });

  const deletePositionMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteEmployeePosition(id);
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<EmployeePosition[]>(
        choQueryKeys.employeePositions,
        (prev = []) => prev.filter((item) => item.id !== deletedId)
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.employeePositions,
      });
      invalidateEmployeeRefs();
    },
  });

  // EmploymentStatuses mutations
  const createStatusMutation = useMutation({
    mutationFn: async (payload: EmploymentStatusPayload) => {
      const res = await createEmploymentStatus(payload);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<EmploymentStatus[]>(
        choQueryKeys.employmentStatuses,
        (prev = []) => [created, ...prev]
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.employmentStatuses,
      });
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: async (input: {
      id: number;
      payload: EmploymentStatusPayload;
    }) => {
      const res = await updateEmploymentStatus(input.id, input.payload);
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<EmploymentStatus[]>(
        choQueryKeys.employmentStatuses,
        (prev = []) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.employmentStatuses,
      });
      invalidateEmployeeRefs();
    },
  });

  const deleteStatusMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteEmploymentStatus(id);
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<EmploymentStatus[]>(
        choQueryKeys.employmentStatuses,
        (prev = []) => prev.filter((item) => item.id !== deletedId)
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.employmentStatuses,
      });
      invalidateEmployeeRefs();
    },
  });

  // PayrollGrades mutations
  const createGradeMutation = useMutation({
    mutationFn: async (payload: PayrollGradePayload) => {
      const res = await createPayrollGrade(payload);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<PayrollGrade[]>(
        choQueryKeys.payrollGrades,
        (prev = []) => [created, ...prev]
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.payrollGrades,
      });
    },
  });

  const updateGradeMutation = useMutation({
    mutationFn: async (input: { id: number; payload: PayrollGradePayload }) => {
      const res = await updatePayrollGrade(input.id, input.payload);
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<PayrollGrade[]>(
        choQueryKeys.payrollGrades,
        (prev = []) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.payrollGrades,
      });
      invalidateEmployeeRefs();
    },
  });

  const deleteGradeMutation = useMutation({
    mutationFn: async (id: number) => {
      await deletePayrollGrade(id);
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<PayrollGrade[]>(
        choQueryKeys.payrollGrades,
        (prev = []) => prev.filter((item) => item.id !== deletedId)
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.payrollGrades,
      });
      invalidateEmployeeRefs();
    },
  });

  // TaxStatuses mutations
  const createTaxStatusMutation = useMutation({
    mutationFn: async (payload: TaxStatusPayload) => {
      const res = await createTaxStatus(payload);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<TaxStatus[]>(
        choQueryKeys.taxStatuses,
        (prev = []) => [created, ...prev]
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.taxStatuses,
      });
    },
  });

  const updateTaxStatusMutation = useMutation({
    mutationFn: async (input: { id: number; payload: TaxStatusPayload }) => {
      const res = await updateTaxStatus(input.id, input.payload);
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<TaxStatus[]>(
        choQueryKeys.taxStatuses,
        (prev = []) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.taxStatuses,
      });
      invalidateEmployeeRefs();
    },
  });

  const deleteTaxStatusMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteTaxStatus(id);
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<TaxStatus[]>(
        choQueryKeys.taxStatuses,
        (prev = []) => prev.filter((item) => item.id !== deletedId)
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.taxStatuses,
      });
      invalidateEmployeeRefs();
    },
  });

  const runMutation = useCallback(
    async <T>(fn: () => Promise<T>, fallbackError: string): Promise<T | null> => {
      setMutationError(null);
      try {
        return await fn();
      } catch (err) {
        setMutationError(getErrorMessage(err, fallbackError));
        return null;
      }
    },
    []
  );

  const createPosition = useCallback(
    (payload: EmployeePositionPayload) =>
      runMutation(
        () => createPositionMutation.mutateAsync(payload),
        'Gagal menambahkan jabatan.'
      ),
    [createPositionMutation, runMutation]
  );

  const updatePosition = useCallback(
    (id: number, payload: EmployeePositionPayload) =>
      runMutation(
        () => updatePositionMutation.mutateAsync({ id, payload }),
        'Gagal memperbarui jabatan.'
      ),
    [updatePositionMutation, runMutation]
  );

  const removePosition = useCallback(
    async (id: number) =>
      (await runMutation(
        () => deletePositionMutation.mutateAsync(id),
        'Gagal menghapus jabatan.'
      )) !== null,
    [deletePositionMutation, runMutation]
  );

  const createStatus = useCallback(
    (payload: EmploymentStatusPayload) =>
      runMutation(
        () => createStatusMutation.mutateAsync(payload),
        'Gagal menambahkan status karyawan.'
      ),
    [createStatusMutation, runMutation]
  );

  const updateStatus = useCallback(
    (id: number, payload: EmploymentStatusPayload) =>
      runMutation(
        () => updateStatusMutation.mutateAsync({ id, payload }),
        'Gagal memperbarui status karyawan.'
      ),
    [updateStatusMutation, runMutation]
  );

  const removeStatus = useCallback(
    async (id: number) =>
      (await runMutation(
        () => deleteStatusMutation.mutateAsync(id),
        'Gagal menghapus status karyawan.'
      )) !== null,
    [deleteStatusMutation, runMutation]
  );

  const createGrade = useCallback(
    (payload: PayrollGradePayload) =>
      runMutation(
        () => createGradeMutation.mutateAsync(payload),
        'Gagal menambahkan payroll grade.'
      ),
    [createGradeMutation, runMutation]
  );

  const updateGrade = useCallback(
    (id: number, payload: PayrollGradePayload) =>
      runMutation(
        () => updateGradeMutation.mutateAsync({ id, payload }),
        'Gagal memperbarui payroll grade.'
      ),
    [updateGradeMutation, runMutation]
  );

  const removeGrade = useCallback(
    async (id: number) =>
      (await runMutation(
        () => deleteGradeMutation.mutateAsync(id),
        'Gagal menghapus payroll grade.'
      )) !== null,
    [deleteGradeMutation, runMutation]
  );

  const createTaxStatusRecord = useCallback(
    (payload: TaxStatusPayload) =>
      runMutation(
        () => createTaxStatusMutation.mutateAsync(payload),
        'Gagal menambahkan status pajak.'
      ),
    [createTaxStatusMutation, runMutation]
  );

  const updateTaxStatusRecord = useCallback(
    (id: number, payload: TaxStatusPayload) =>
      runMutation(
        () => updateTaxStatusMutation.mutateAsync({ id, payload }),
        'Gagal memperbarui status pajak.'
      ),
    [updateTaxStatusMutation, runMutation]
  );

  const removeTaxStatusRecord = useCallback(
    async (id: number) =>
      (await runMutation(
        () => deleteTaxStatusMutation.mutateAsync(id),
        'Gagal menghapus status pajak.'
      )) !== null,
    [deleteTaxStatusMutation, runMutation]
  );

  const loading =
    positionsQuery.isLoading ||
    statusesQuery.isLoading ||
    gradesQuery.isLoading ||
    taxStatusesQuery.isLoading ||
    createPositionMutation.isPending ||
    updatePositionMutation.isPending ||
    deletePositionMutation.isPending ||
    createStatusMutation.isPending ||
    updateStatusMutation.isPending ||
    deleteStatusMutation.isPending ||
    createGradeMutation.isPending ||
    updateGradeMutation.isPending ||
    deleteGradeMutation.isPending ||
    createTaxStatusMutation.isPending ||
    updateTaxStatusMutation.isPending ||
    deleteTaxStatusMutation.isPending;

  const queryError =
    positionsQuery.error ??
    statusesQuery.error ??
    gradesQuery.error ??
    taxStatusesQuery.error;

  return {
    allPositions,
    allStatuses,
    allGrades,
    allTaxStatuses,
    positions,
    statuses,
    grades,
    taxStatuses,
    loading,
    error:
      mutationError ??
      getErrorMessage(queryError, 'Gagal memuat data master karyawan.'),
    clearError: () => setMutationError(null),
    createPosition,
    updatePosition,
    removePosition,
    createStatus,
    updateStatus,
    removeStatus,
    createGrade,
    updateGrade,
    removeGrade,
    createTaxStatus: createTaxStatusRecord,
    updateTaxStatus: updateTaxStatusRecord,
    removeTaxStatus: removeTaxStatusRecord,
  };
}

export function useEmployeeCrudResource(
  enabled: boolean,
  _company: Company | null,
  loadEmployees = true
) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [errorInfo, setErrorInfo] = useState<ApiErrorInfo | null>(null);
  const errorSeqRef = useRef(0);
  const [uploadingDocument, setUploadingDocument] = useState(false);

  const master = useMasterKaryawanCrudResource(enabled);
  const enumsResource = useChoEnumsResource(enabled);

  const employeesQuery = useQuery<Employee[]>({
    queryKey: choQueryKeys.employees,
    queryFn: async () => {
      const res = await fetchEmployees();
      return res?.data ?? [];
    },
    enabled: enabled && loadEmployees,
  });

  const allEmployees = employeesQuery.data ?? [];

  const createMutation = useMutation({
    mutationFn: async (payload: EmployeePayload) => {
      const res = await createEmployee(payload);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<Employee[]>(choQueryKeys.employees, (prev = []) => [
        created,
        ...prev,
      ]);
      void queryClient.invalidateQueries({ queryKey: choQueryKeys.employees });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (input: { id: number; payload: EmployeePayload }) => {
      const res = await updateEmployee(input.id, input.payload);
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<Employee[]>(choQueryKeys.employees, (prev = []) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      void queryClient.invalidateQueries({ queryKey: choQueryKeys.employees });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteEmployee(id);
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<Employee[]>(choQueryKeys.employees, (prev = []) =>
        prev.filter((item) => item.id !== deletedId)
      );
      void queryClient.invalidateQueries({ queryKey: choQueryKeys.employees });
    },
  });

  const recordMutationError = useCallback((err: unknown, fallback: string) => {
    errorSeqRef.current += 1;
    setMutationError(getErrorMessage(err, fallback));
    setErrorInfo(extractApiErrorInfo(err, fallback, errorSeqRef.current));
  }, []);

  const saveEmployee = useCallback(
    async (payload: EmployeePayload): Promise<Employee | null> => {
      setMutationError(null);
      setErrorInfo(null);
      try {
        return await createMutation.mutateAsync(payload);
      } catch (err) {
        recordMutationError(err, 'Gagal menambahkan karyawan.');
        return null;
      }
    },
    [createMutation, recordMutationError]
  );

  const editEmployee = useCallback(
    async (id: number, payload: EmployeePayload): Promise<Employee | null> => {
      setMutationError(null);
      setErrorInfo(null);
      try {
        return await updateMutation.mutateAsync({ id, payload });
      } catch (err) {
        recordMutationError(err, 'Gagal memperbarui karyawan.');
        return null;
      }
    },
    [updateMutation, recordMutationError]
  );

  const removeEmployee = useCallback(
    async (id: number): Promise<boolean> => {
      setMutationError(null);
      setErrorInfo(null);
      try {
        await deleteMutation.mutateAsync(id);
        return true;
      } catch (err) {
        recordMutationError(err, 'Gagal menghapus karyawan.');
        return false;
      }
    },
    [deleteMutation, recordMutationError]
  );

  const uploadDocument = useCallback(
    async (file: File, documentType?: string) => {
      setMutationError(null);
      setErrorInfo(null);
      setUploadingDocument(true);
      try {
        return await uploadEmployeeDocument(file, documentType);
      } catch (err) {
        recordMutationError(err, 'Gagal mengunggah dokumen.');
        return null;
      } finally {
        setUploadingDocument(false);
      }
    },
    [recordMutationError]
  );

  return {
    allEmployees,
    allPositions: master.allPositions,
    allStatuses: master.allStatuses,
    allGrades: master.allGrades,
    allTaxStatuses: master.allTaxStatuses,
    enums: enumsResource.enums,
    loading:
      employeesQuery.isLoading ||
      master.loading ||
      enumsResource.loading ||
      createMutation.isPending ||
      updateMutation.isPending ||
      deleteMutation.isPending ||
      uploadingDocument,
    uploadingDocument,
    error:
      mutationError ??
      getErrorMessage(employeesQuery.error, 'Gagal memuat data karyawan.') ??
      master.error,
    errorInfo,
    clearError: () => {
      setMutationError(null);
      setErrorInfo(null);
    },
    createEmployee: saveEmployee,
    updateEmployee: editEmployee,
    removeEmployee,
    uploadDocument,
  };
}

export function useActiveCompanyEmployeesResource(
  enabled: boolean,
  company: Company | null
) {
  const enumsResource = useChoEnumsResource(enabled);
  const companyId = company?.id ?? null;

  const activeEmployeesQuery = useQuery<Employee[]>({
    queryKey: choQueryKeys.activeCompanyEmployees(companyId),
    queryFn: async () => {
      const res = await fetchActiveCompanyEmployees();
      return res?.data ?? [];
    },
    enabled: enabled && companyId !== null,
  });

  const employees = useMemo(() => {
    const rows = activeEmployeesQuery.data ?? [];
    if (!company) {
      return rows;
    }
    return rows.filter((item) => Number(item.company_id) === company.id);
  }, [activeEmployeesQuery.data, company]);

  return {
    employees,
    enums: enumsResource.enums,
    loading: activeEmployeesQuery.isLoading || enumsResource.loading,
    error: getErrorMessage(
      activeEmployeesQuery.error,
      'Gagal memuat daftar karyawan perusahaan aktif.'
    ),
  };
}

export function useMasterPresensiCrudResource(
  enabled: boolean,
  company: Company | null,
  loadLists = true
) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);

  const shiftsQuery = useQuery<EmployeeShift[]>({
    queryKey: choQueryKeys.employeeShifts,
    queryFn: async () => {
      const res = await fetchEmployeeShifts();
      return res?.data ?? [];
    },
    enabled: enabled && loadLists,
  });

  const assignmentsQuery = useQuery<EmployeeShiftAssignment[]>({
    queryKey: choQueryKeys.employeeShiftAssignments,
    queryFn: async () => {
      const res = await fetchEmployeeShiftAssignments();
      return res?.data ?? [];
    },
    enabled: enabled && loadLists,
  });

  const employeesQuery = useQuery<Employee[]>({
    queryKey: choQueryKeys.employees,
    queryFn: async () => {
      const res = await fetchEmployees();
      return res?.data ?? [];
    },
    enabled,
  });

  const holidaysQuery = useQuery<Holiday[]>({
    queryKey: choQueryKeys.holidays,
    queryFn: async () => {
      const res = await fetchHolidays();
      return res?.data ?? [];
    },
    enabled: enabled && loadLists,
  });

  const allShifts = shiftsQuery.data ?? [];
  const allAssignments = assignmentsQuery.data ?? [];
  const allEmployees = employeesQuery.data ?? [];
  const allHolidays = holidaysQuery.data ?? [];

  const shifts = useMemo(
    () =>
      company
        ? allShifts.filter((s) => Number(s.company_id) === company.id)
        : allShifts,
    [allShifts, company]
  );

  const assignments = useMemo(
    () =>
      company
        ? allAssignments.filter((a) => Number(a.company_id) === company.id)
        : allAssignments,
    [allAssignments, company]
  );

  const invalidateShiftRefs = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: choQueryKeys.employeeShiftAssignments,
    });
    void queryClient.invalidateQueries({
      queryKey: choQueryKeys.employeeAttendances,
    });
  }, [queryClient]);

  const createShiftMutation = useMutation({
    mutationFn: async (payload: EmployeeShiftPayload) => {
      const res = await createEmployeeShift(payload);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<EmployeeShift[]>(
        choQueryKeys.employeeShifts,
        (prev = []) => [created, ...prev]
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.employeeShifts,
      });
    },
  });

  const updateShiftMutation = useMutation({
    mutationFn: async (input: { id: number; payload: EmployeeShiftPayload }) => {
      const res = await updateEmployeeShift(input.id, input.payload);
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<EmployeeShift[]>(
        choQueryKeys.employeeShifts,
        (prev = []) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.employeeShifts,
      });
      invalidateShiftRefs();
    },
  });

  const deleteShiftMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteEmployeeShift(id);
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<EmployeeShift[]>(
        choQueryKeys.employeeShifts,
        (prev = []) => prev.filter((item) => item.id !== deletedId)
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.employeeShifts,
      });
      invalidateShiftRefs();
    },
  });

  const createAssignmentMutation = useMutation({
    mutationFn: async (payload: EmployeeShiftAssignmentPayload) => {
      const res = await createEmployeeShiftAssignment(payload);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<EmployeeShiftAssignment[]>(
        choQueryKeys.employeeShiftAssignments,
        (prev = []) => [created, ...prev]
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.employeeShiftAssignments,
      });
    },
  });

  const updateAssignmentMutation = useMutation({
    mutationFn: async (input: {
      id: number;
      payload: EmployeeShiftAssignmentPayload;
    }) => {
      const res = await updateEmployeeShiftAssignment(input.id, input.payload);
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<EmployeeShiftAssignment[]>(
        choQueryKeys.employeeShiftAssignments,
        (prev = []) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.employeeShiftAssignments,
      });
    },
  });

  const deleteAssignmentMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteEmployeeShiftAssignment(id);
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<EmployeeShiftAssignment[]>(
        choQueryKeys.employeeShiftAssignments,
        (prev = []) => prev.filter((item) => item.id !== deletedId)
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.employeeShiftAssignments,
      });
    },
  });

  const createHolidayMutation = useMutation({
    mutationFn: async (payload: HolidayPayload) => {
      const res = await createHoliday(payload);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<Holiday[]>(
        choQueryKeys.holidays,
        (prev = []) => [...prev, created].sort((a, b) => a.holiday_date.localeCompare(b.holiday_date))
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.holidays,
      });
    },
  });

  const updateHolidayMutation = useMutation({
    mutationFn: async (input: { id: number; payload: HolidayPayload }) => {
      const res = await updateHoliday(input.id, input.payload);
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<Holiday[]>(
        choQueryKeys.holidays,
        (prev = []) =>
          prev
            .map((item) => (item.id === updated.id ? updated : item))
            .sort((a, b) => a.holiday_date.localeCompare(b.holiday_date))
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.holidays,
      });
    },
  });

  const deleteHolidayMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteHoliday(id);
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<Holiday[]>(
        choQueryKeys.holidays,
        (prev = []) => prev.filter((item) => item.id !== deletedId)
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.holidays,
      });
    },
  });

  const syncHolidaysMutation = useMutation({
    mutationFn: async (year: number) => syncHolidays({ year }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.holidays,
      });
    },
  });

  const runMutation = useCallback(
    async <T>(fn: () => Promise<T>, fallbackError: string): Promise<T | null> => {
      setMutationError(null);
      try {
        return await fn();
      } catch (err) {
        setMutationError(getErrorMessage(err, fallbackError));
        return null;
      }
    },
    []
  );

  const createShift = useCallback(
    (payload: EmployeeShiftPayload) =>
      runMutation(
        () => createShiftMutation.mutateAsync(payload),
        'Gagal menambahkan shift kerja.'
      ),
    [createShiftMutation, runMutation]
  );

  const updateShift = useCallback(
    (id: number, payload: EmployeeShiftPayload) =>
      runMutation(
        () => updateShiftMutation.mutateAsync({ id, payload }),
        'Gagal memperbarui shift kerja.'
      ),
    [updateShiftMutation, runMutation]
  );

  const removeShift = useCallback(
    async (id: number) =>
      (await runMutation(
        () => deleteShiftMutation.mutateAsync(id),
        'Gagal menghapus shift kerja.'
      )) !== null,
    [deleteShiftMutation, runMutation]
  );

  const createAssignment = useCallback(
    (payload: EmployeeShiftAssignmentPayload) =>
      runMutation(
        () => createAssignmentMutation.mutateAsync(payload),
        'Gagal menambahkan penugasan shift.'
      ),
    [createAssignmentMutation, runMutation]
  );

  const updateAssignment = useCallback(
    (id: number, payload: EmployeeShiftAssignmentPayload) =>
      runMutation(
        () => updateAssignmentMutation.mutateAsync({ id, payload }),
        'Gagal memperbarui penugasan shift.'
      ),
    [updateAssignmentMutation, runMutation]
  );

  const removeAssignment = useCallback(
    async (id: number) =>
      (await runMutation(
        () => deleteAssignmentMutation.mutateAsync(id),
        'Gagal menghapus penugasan shift.'
      )) !== null,
    [deleteAssignmentMutation, runMutation]
  );

  const createHolidayItem = useCallback(
    (payload: HolidayPayload) =>
      runMutation(
        () => createHolidayMutation.mutateAsync(payload),
        'Gagal menambahkan hari libur.'
      ),
    [createHolidayMutation, runMutation]
  );

  const updateHolidayItem = useCallback(
    (id: number, payload: HolidayPayload) =>
      runMutation(
        () => updateHolidayMutation.mutateAsync({ id, payload }),
        'Gagal memperbarui hari libur.'
      ),
    [updateHolidayMutation, runMutation]
  );

  const removeHolidayItem = useCallback(
    async (id: number) =>
      (await runMutation(
        () => deleteHolidayMutation.mutateAsync(id),
        'Gagal menghapus hari libur.'
      )) !== null,
    [deleteHolidayMutation, runMutation]
  );

  const syncHolidaysByYear = useCallback(
    (year: number) =>
      runMutation(
        () => syncHolidaysMutation.mutateAsync(year),
        'Gagal menyinkronkan hari libur nasional.'
      ),
    [runMutation, syncHolidaysMutation]
  );

  const clearError = useCallback(() => setMutationError(null), []);

  const loading =
    shiftsQuery.isLoading ||
    assignmentsQuery.isLoading ||
    employeesQuery.isLoading ||
    holidaysQuery.isLoading ||
    createShiftMutation.isPending ||
    updateShiftMutation.isPending ||
    deleteShiftMutation.isPending ||
    createAssignmentMutation.isPending ||
    updateAssignmentMutation.isPending ||
    deleteAssignmentMutation.isPending ||
    createHolidayMutation.isPending ||
    updateHolidayMutation.isPending ||
    deleteHolidayMutation.isPending ||
    syncHolidaysMutation.isPending;

  const queryError =
    shiftsQuery.error ??
    assignmentsQuery.error ??
    employeesQuery.error ??
    holidaysQuery.error;

  return {
    allShifts,
    allAssignments,
    allEmployees,
    allHolidays,
    shifts,
    assignments,
    loading,
    syncingHolidays: syncHolidaysMutation.isPending,
    error:
      mutationError ??
      getErrorMessage(queryError, 'Gagal memuat data master presensi.'),
    clearError,
    createShift,
    updateShift,
    removeShift,
    createAssignment,
    updateAssignment,
    removeAssignment,
    createHoliday: createHolidayItem,
    updateHoliday: updateHolidayItem,
    removeHoliday: removeHolidayItem,
    syncHolidaysByYear,
  };
}

export function useEmployeeAttendanceCrudResource(
  enabled: boolean,
  company: Company | null,
  loadAttendances = true,
  loadEmployees = true
) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);

  const attendancesQuery = useQuery<EmployeeAttendance[]>({
    queryKey: choQueryKeys.employeeAttendances,
    queryFn: async () => {
      const res = await fetchEmployeeAttendances();
      return res?.data ?? [];
    },
    enabled: enabled && loadAttendances,
  });

  const shiftsQuery = useQuery<EmployeeShift[]>({
    queryKey: choQueryKeys.employeeShifts,
    queryFn: async () => {
      const res = await fetchEmployeeShifts();
      return res?.data ?? [];
    },
    enabled,
  });

  const employeesQuery = useQuery<Employee[]>({
    queryKey: choQueryKeys.employees,
    queryFn: async () => {
      const res = await fetchEmployees();
      return res?.data ?? [];
    },
    enabled: enabled && loadEmployees,
  });

  const allAttendances = attendancesQuery.data ?? [];
  const allShifts = shiftsQuery.data ?? [];
  const allEmployees = employeesQuery.data ?? [];

  const attendances = useMemo(
    () =>
      company
        ? allAttendances.filter((a) => Number(a.company_id) === company.id)
        : allAttendances,
    [allAttendances, company]
  );

  const createAttendanceMutation = useMutation({
    mutationFn: async (payload: EmployeeAttendancePayload) => {
      const res = await createEmployeeAttendance(payload);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<EmployeeAttendance[]>(
        choQueryKeys.employeeAttendances,
        (prev = []) => [created, ...prev]
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.employeeAttendances,
      });
    },
  });

  const updateAttendanceMutation = useMutation({
    mutationFn: async (input: {
      id: number;
      payload: EmployeeAttendancePayload;
    }) => {
      const res = await updateEmployeeAttendance(input.id, input.payload);
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<EmployeeAttendance[]>(
        choQueryKeys.employeeAttendances,
        (prev = []) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.employeeAttendances,
      });
    },
  });

  const deleteAttendanceMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteEmployeeAttendance(id);
      return id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<EmployeeAttendance[]>(
        choQueryKeys.employeeAttendances,
        (prev = []) => prev.filter((item) => item.id !== deletedId)
      );
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.employeeAttendances,
      });
    },
  });

  const runMutation = useCallback(
    async <T>(fn: () => Promise<T>, fallbackError: string): Promise<T | null> => {
      setMutationError(null);
      try {
        return await fn();
      } catch (err) {
        setMutationError(getErrorMessage(err, fallbackError));
        return null;
      }
    },
    []
  );

  const createAttendance = useCallback(
    (payload: EmployeeAttendancePayload) =>
      runMutation(
        () => createAttendanceMutation.mutateAsync(payload),
        'Gagal menambahkan data absensi.'
      ),
    [createAttendanceMutation, runMutation]
  );

  const updateAttendance = useCallback(
    (id: number, payload: EmployeeAttendancePayload) =>
      runMutation(
        () => updateAttendanceMutation.mutateAsync({ id, payload }),
        'Gagal memperbarui data absensi.'
      ),
    [updateAttendanceMutation, runMutation]
  );

  const removeAttendance = useCallback(
    async (id: number) =>
      (await runMutation(
        () => deleteAttendanceMutation.mutateAsync(id),
        'Gagal menghapus data absensi.'
      )) !== null,
    [deleteAttendanceMutation, runMutation]
  );

  const clearError = useCallback(() => setMutationError(null), []);

  const loading =
    attendancesQuery.isLoading ||
    shiftsQuery.isLoading ||
    (loadEmployees && employeesQuery.isLoading) ||
    createAttendanceMutation.isPending ||
    updateAttendanceMutation.isPending ||
    deleteAttendanceMutation.isPending;

  const queryError =
    attendancesQuery.error ?? shiftsQuery.error ?? employeesQuery.error;

  return {
    allAttendances,
    allShifts,
    allEmployees,
    attendances,
    loading,
    error:
      mutationError ??
      getErrorMessage(queryError, 'Gagal memuat data absensi karyawan.'),
    clearError,
    createAttendance,
    updateAttendance,
    removeAttendance,
  };
}

export function usePayrollWorkspaceResource(
  enabled: boolean,
  companyId: number | null,
  period: string
) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);

  const workspaceQuery = useQuery<PayrollWorkspaceData>({
    queryKey: choQueryKeys.payrollWorkspace(companyId, period),
    queryFn: async () => {
      if (companyId === null) {
        throw new Error('Perusahaan belum dipilih.');
      }
      const res = await fetchPayrollWorkspace(companyId, period);
      return res.data;
    },
    enabled: enabled && companyId !== null && /^\d{4}-\d{2}$/.test(period),
  });

  const invalidateWorkspace = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: ['cho', 'payroll', 'workspace'],
    });
  }, [queryClient]);

  const saveRowMutation = useMutation({
    mutationFn: async (payload: SaveEmployeePayrollPayload) => {
      const res = await saveEmployeePayrollRow(payload);
      return res.data;
    },
    onSuccess: () => {
      invalidateWorkspace();
    },
  });

  const finalizeRowMutation = useMutation({
    mutationFn: async (payload: SaveEmployeePayrollPayload) => {
      const res = await finalizeEmployeePayrollRow(payload);
      return res.data;
    },
    onSuccess: () => {
      invalidateWorkspace();
    },
  });

  const runMutation = useCallback(
    async <T>(fn: () => Promise<T>, fallbackError: string): Promise<T | null> => {
      setMutationError(null);
      try {
        return await fn();
      } catch (err) {
        setMutationError(getErrorMessage(err, fallbackError));
        return null;
      }
    },
    []
  );

  const saveRow = useCallback(
    (payload: SaveEmployeePayrollPayload) =>
      runMutation(
        () => saveRowMutation.mutateAsync(payload),
        'Gagal menyimpan draf payroll karyawan.'
      ),
    [runMutation, saveRowMutation]
  );

  const finalizeRow = useCallback(
    (payload: SaveEmployeePayrollPayload) =>
      runMutation(
        () => finalizeRowMutation.mutateAsync(payload),
        'Gagal memfinalisasi payroll karyawan.'
      ),
    [finalizeRowMutation, runMutation]
  );

  const clearError = useCallback(() => setMutationError(null), []);

  const loading =
    workspaceQuery.isLoading ||
    workspaceQuery.isFetching ||
    saveRowMutation.isPending ||
    finalizeRowMutation.isPending;

  return {
    workspace: workspaceQuery.data ?? null,
    rows: workspaceQuery.data?.rows ?? [],
    loading,
    mutating: saveRowMutation.isPending || finalizeRowMutation.isPending,
    error:
      mutationError ??
      (workspaceQuery.error
        ? getErrorMessage(workspaceQuery.error, 'Gagal memuat data payroll.')
        : null),
    clearError,
    saveRow,
    finalizeRow,
  };
}

export function useEmployeeTeamBoardResource(
  enabled: boolean,
  company: Company | null
) {
  const queryClient = useQueryClient();
  const companyId = company?.id ?? null;
  const [mutationError, setMutationError] = useState<string | null>(null);

  const employeesResource = useActiveCompanyEmployeesResource(enabled, company);

  const teamsQuery = useQuery<EmployeeTeam[]>({
    queryKey: [...choQueryKeys.employeeTeams, companyId],
    queryFn: async () => {
      const res = await fetchEmployeeTeams(
        companyId !== null ? { company_id: companyId } : undefined
      );
      return res?.data ?? [];
    },
    enabled: enabled && companyId !== null,
  });

  const assignmentsQuery = useQuery<EmployeeTeamAssignment[]>({
    queryKey: [...choQueryKeys.employeeTeamAssignments, companyId],
    queryFn: async () => {
      const res = await fetchEmployeeTeamAssignments(
        companyId !== null ? { company_id: companyId } : undefined
      );
      return res?.data ?? [];
    },
    enabled: enabled && companyId !== null,
  });

  const teams = useMemo(() => {
    const rows = teamsQuery.data ?? [];
    if (!company) {
      return rows;
    }
    return rows.filter((item) => Number(item.company_id) === company.id);
  }, [teamsQuery.data, company]);

  const assignments = useMemo(() => {
    const rows = assignmentsQuery.data ?? [];
    if (!company) {
      return rows;
    }
    return rows.filter((item) => Number(item.company_id) === company.id);
  }, [assignmentsQuery.data, company]);

  const availableEmployees = useMemo(() => {
    const assignedEmployeeIds = new Set(
      assignments.map((assignment) => Number(assignment.employee_id))
    );
    return employeesResource.employees.filter(
      (employee) => !assignedEmployeeIds.has(Number(employee.id))
    );
  }, [assignments, employeesResource.employees]);

  const invalidateBoard = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: choQueryKeys.employeeTeams,
    });
    void queryClient.invalidateQueries({
      queryKey: choQueryKeys.employeeTeamAssignments,
    });
  }, [queryClient]);

  const createTeamMutation = useMutation({
    mutationFn: async (payload: EmployeeTeamPayload) => {
      const res = await createEmployeeTeam(payload);
      return res.data;
    },
    onSuccess: invalidateBoard,
  });

  const updateTeamMutation = useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: number;
      payload: Partial<EmployeeTeamPayload>;
    }) => {
      const res = await updateEmployeeTeam(id, payload);
      return res.data;
    },
    onSuccess: invalidateBoard,
  });

  const deleteTeamMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteEmployeeTeam(id);
    },
    onSuccess: invalidateBoard,
  });

  const createAssignmentMutation = useMutation({
    mutationFn: async (payload: EmployeeTeamAssignmentPayload) => {
      const res = await createEmployeeTeamAssignment(payload);
      return res.data;
    },
    onSuccess: invalidateBoard,
  });

  const updateAssignmentMutation = useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: number;
      payload: Partial<EmployeeTeamAssignmentPayload>;
    }) => {
      const res = await updateEmployeeTeamAssignment(id, payload);
      return res.data;
    },
    onSuccess: invalidateBoard,
  });

  const deleteAssignmentMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteEmployeeTeamAssignment(id);
    },
    onSuccess: invalidateBoard,
  });

  const runMutation = useCallback(
    async <T>(fn: () => Promise<T>, fallbackError: string): Promise<T | null> => {
      setMutationError(null);
      try {
        return await fn();
      } catch (err) {
        setMutationError(getErrorMessage(err, fallbackError));
        return null;
      }
    },
    []
  );

  const createTeam = useCallback(
    (name: string) => {
      if (companyId === null) {
        setMutationError('Pilih perusahaan aktif terlebih dahulu.');
        return Promise.resolve(null);
      }
      return runMutation(
        () =>
          createTeamMutation.mutateAsync({
            company_id: companyId,
            name,
          }),
        'Gagal menambahkan tim karyawan.'
      );
    },
    [companyId, createTeamMutation, runMutation]
  );

  const updateTeam = useCallback(
    (id: number, name: string) =>
      runMutation(
        () =>
          updateTeamMutation.mutateAsync({
            id,
            payload: { name },
          }),
        'Gagal memperbarui nama tim karyawan.'
      ),
    [runMutation, updateTeamMutation]
  );

  const removeTeam = useCallback(
    async (id: number) =>
      (await runMutation(
        () => deleteTeamMutation.mutateAsync(id),
        'Gagal menghapus tim karyawan.'
      )) !== null,
    [deleteTeamMutation, runMutation]
  );

  const assignEmployee = useCallback(
    (employeeTeamId: number, employeeId: number) => {
      if (companyId === null) {
        setMutationError('Pilih perusahaan aktif terlebih dahulu.');
        return Promise.resolve(null);
      }
      return runMutation(
        () =>
          createAssignmentMutation.mutateAsync({
            company_id: companyId,
            employee_team_id: employeeTeamId,
            employee_id: employeeId,
          }),
        'Gagal menugaskan karyawan ke tim.'
      );
    },
    [companyId, createAssignmentMutation, runMutation]
  );

  const moveEmployee = useCallback(
    (assignmentId: number, employeeTeamId: number) =>
      runMutation(
        () =>
          updateAssignmentMutation.mutateAsync({
            id: assignmentId,
            payload: { employee_team_id: employeeTeamId },
          }),
        'Gagal memindahkan karyawan ke tim lain.'
      ),
    [runMutation, updateAssignmentMutation]
  );

  const unassignEmployee = useCallback(
    async (assignmentId: number) =>
      (await runMutation(
        () => deleteAssignmentMutation.mutateAsync(assignmentId),
        'Gagal mengeluarkan karyawan dari tim.'
      )) !== null,
    [deleteAssignmentMutation, runMutation]
  );

  const clearError = useCallback(() => setMutationError(null), []);

  const mutating =
    createTeamMutation.isPending ||
    updateTeamMutation.isPending ||
    deleteTeamMutation.isPending ||
    createAssignmentMutation.isPending ||
    updateAssignmentMutation.isPending ||
    deleteAssignmentMutation.isPending;

  const loading =
    employeesResource.loading ||
    teamsQuery.isLoading ||
    assignmentsQuery.isLoading ||
    mutating;

  const queryError = teamsQuery.error ?? assignmentsQuery.error;

  return {
    teams,
    assignments,
    employees: employeesResource.employees,
    availableEmployees,
    loading,
    mutating,
    error:
      mutationError ??
      employeesResource.error ??
      (queryError
        ? getErrorMessage(queryError, 'Gagal memuat data tim karyawan.')
        : null),
    clearError,
    createTeam,
    updateTeam,
    removeTeam,
    assignEmployee,
    moveEmployee,
    unassignEmployee,
  };
}

export function useAttendanceScannerResource(
  enabled: boolean,
  attendanceDate: string,
  filters: {
    per_page?: number;
    search?: string;
    sort?: string;
    status?: string;
  } = {}
) {
  const queryClient = useQueryClient();
  const [scanError, setScanError] = useState<string | null>(null);
  const [lastScanResult, setLastScanResult] =
    useState<ScanEmployeeAttendanceResponse | null>(null);

  const attendancesQuery = useInfiniteQuery({
    queryKey: [
      ...choQueryKeys.employeeAttendances,
      'scanner',
      attendanceDate,
      filters,
    ],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      return fetchEmployeeAttendances({
        ...filters,
        ...(filters.per_page ? { page: pageParam } : {}),
        attendance_date: attendanceDate,
        sort: filters.sort ?? '-clock_in_at,-id',
      });
    },
    getNextPageParam: (lastPage) => {
      if (!filters.per_page || !lastPage.meta.page || !lastPage.meta.last_page) {
        return undefined;
      }

      return lastPage.meta.page < lastPage.meta.last_page
        ? lastPage.meta.page + 1
        : undefined;
    },
    enabled: enabled && Boolean(attendanceDate),
  });

  const scanMutation = useMutation({
    mutationFn: async (payload: ScanEmployeeAttendancePayload) =>
      scanEmployeeAttendance(payload),
    onSuccess: (response) => {
      setLastScanResult(response);
      void queryClient.invalidateQueries({
        queryKey: choQueryKeys.employeeAttendances,
      });
    },
  });

  const scanCode = useCallback(
    async (employeeAttendanceCode: string): Promise<ScanEmployeeAttendanceResponse | null> => {
      setScanError(null);
      try {
        return await scanMutation.mutateAsync({
          employee_attendance_code: employeeAttendanceCode,
          attendance_date: attendanceDate,
        });
      } catch (err) {
        const message = getErrorMessage(
          err,
          'Gagal mencatat absensi melalui kode QR.'
        );
        const rawText = `${message ?? ''} ${err instanceof Error ? err.message : ''}`;
        const alreadyCompleted = /already has both clock-in and clock-out recorded/i.test(
          rawText
        );
        const missingShiftAssignment = /hrd belum assign shift/i.test(rawText);
        setScanError(
          alreadyCompleted
            ? 'Presensi hadir dan pulang sudah tercatat untuk tanggal ini.'
            : missingShiftAssignment
              ? 'HRD belum assign shift'
              : message
        );
        return null;
      }
    },
    [attendanceDate, scanMutation]
  );

  const clearError = useCallback(() => setScanError(null), []);
  const loadMoreAttendances = useCallback(() => {
    if (attendancesQuery.hasNextPage && !attendancesQuery.isFetchingNextPage) {
      void attendancesQuery.fetchNextPage();
    }
  }, [
    attendancesQuery.fetchNextPage,
    attendancesQuery.hasNextPage,
    attendancesQuery.isFetchingNextPage,
  ]);
  const attendancePages = attendancesQuery.data?.pages ?? [];
  const latestAttendancePage = attendancePages[attendancePages.length - 1];

  return {
    attendances:
      attendancesQuery.data?.pages.flatMap((page) => page.data) ?? [],
    attendanceTotal:
      latestAttendancePage?.meta.total ??
      latestAttendancePage?.meta.count ??
      0,
    hasMoreAttendances: attendancesQuery.hasNextPage ?? false,
    loadingMoreAttendances: attendancesQuery.isFetchingNextPage,
    loadMoreAttendanceError: attendancesQuery.isFetchNextPageError
      ? getErrorMessage(
          attendancesQuery.error,
          'Gagal memuat data absensi berikutnya.'
        )
      : null,
    loadMoreAttendances,
    retryLoadMoreAttendances: loadMoreAttendances,
    loading: attendancesQuery.isLoading,
    refreshing: attendancesQuery.isFetching,
    scanning: scanMutation.isPending,
    lastScanResult,
    error:
      scanError ??
      (attendancesQuery.error
        ? getErrorMessage(
            attendancesQuery.error,
            'Gagal memuat daftar absensi hari ini.'
          )
        : null),
    clearError,
    scanCode,
  };
}

export type ManajemenWilayahLevel =
  | 'provinsi'
  | 'kabupaten_kota'
  | 'kecamatan'
  | 'kelurahan';

export function useManajemenWilayahCrudResource(
  enabled: boolean,
  options: {
    activeTab: ManajemenWilayahLevel;
    islandGroup?: IslandGroup | null;
    provinsiId: number | null;
    kabupatenKotaId: number | null;
    kecamatanId: number | null;
    search?: string;
  }
) {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);
  const searchTrimmed = options.search?.trim() ?? '';
  const enumsResource = useChoEnumsResource(enabled);

  const provinsiQuery = useQuery<Provinsi[]>({
    queryKey: choQueryKeys.wilayahProvinsi,
    queryFn: async () => {
      const res = await fetchChoProvinsi();
      return res?.data ?? [];
    },
    enabled,
  });

  const kabupatenQuery = useQuery<KabupatenKota[]>({
    queryKey: [
      ...choQueryKeys.wilayahKabupaten,
      options.provinsiId,
      options.activeTab === 'kabupaten_kota' ? searchTrimmed : '',
    ],
    queryFn: async () => {
      if (options.provinsiId !== null) {
        const res = await fetchChoKabupatenKotas({
          provinsi_id: options.provinsiId,
          search:
            options.activeTab === 'kabupaten_kota' && searchTrimmed
              ? searchTrimmed
              : undefined,
        });
        return res?.data ?? [];
      }
      const res = await fetchChoKabupatenKotas({
        page: 1,
        per_page: 50,
        search: searchTrimmed || undefined,
      });
      return res?.data ?? [];
    },
    enabled:
      enabled &&
      (options.activeTab === 'kabupaten_kota' || options.provinsiId !== null),
  });

  const kecamatanQuery = useQuery<Kecamatan[]>({
    queryKey: [
      ...choQueryKeys.wilayahKecamatan,
      options.provinsiId,
      options.kabupatenKotaId,
      options.activeTab === 'kecamatan' ? searchTrimmed : '',
    ],
    queryFn: async () => {
      if (options.kabupatenKotaId !== null) {
        const res = await fetchChoKecamatans({
          kabupaten_kota_id: options.kabupatenKotaId,
          search:
            options.activeTab === 'kecamatan' && searchTrimmed
              ? searchTrimmed
              : undefined,
        });
        return res?.data ?? [];
      }
      const res = await fetchChoKecamatans({
        provinsi_id: options.provinsiId ?? undefined,
        page: 1,
        per_page: 50,
        search: searchTrimmed || undefined,
      });
      return res?.data ?? [];
    },
    enabled:
      enabled &&
      (options.activeTab === 'kecamatan' || options.kabupatenKotaId !== null),
  });

  const kelurahanQuery = useQuery<Kelurahan[]>({
    queryKey: [
      ...choQueryKeys.wilayahKelurahan,
      options.kecamatanId,
      options.activeTab === 'kelurahan' ? searchTrimmed : '',
    ],
    queryFn: async () => {
      if (options.kecamatanId !== null) {
        const res = await fetchChoKelurahans({
          kecamatan_id: options.kecamatanId,
          search:
            options.activeTab === 'kelurahan' && searchTrimmed
              ? searchTrimmed
              : undefined,
        });
        return res?.data ?? [];
      }
      const res = await fetchChoKelurahans({
        page: 1,
        per_page: 50,
        search: searchTrimmed || undefined,
      });
      return res?.data ?? [];
    },
    enabled:
      enabled &&
      (options.activeTab === 'kelurahan' || options.kecamatanId !== null),
  });

  const invalidateWilayahCaches = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['cho', 'wilayah'] });
    void queryClient.invalidateQueries({ queryKey: ['wilayah'] });
  }, [queryClient]);

  const createProvinsiMutation = useMutation({
    mutationFn: async (payload: ProvinsiPayload) => {
      const res = await createChoProvinsi(payload);
      return res.data;
    },
    onSuccess: invalidateWilayahCaches,
  });

  const updateProvinsiMutation = useMutation({
    mutationFn: async (input: { id: number; payload: Partial<ProvinsiPayload> }) => {
      const res = await updateChoProvinsi(input.id, input.payload);
      return res.data;
    },
    onSuccess: invalidateWilayahCaches,
  });

  const deleteProvinsiMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteChoProvinsi(id);
      return id;
    },
    onSuccess: invalidateWilayahCaches,
  });

  const createKabupatenMutation = useMutation({
    mutationFn: async (payload: KabupatenKotaPayload) => {
      const res = await createChoKabupatenKota(payload);
      return res.data;
    },
    onSuccess: invalidateWilayahCaches,
  });

  const updateKabupatenMutation = useMutation({
    mutationFn: async (input: {
      id: number;
      payload: Partial<KabupatenKotaPayload>;
    }) => {
      const res = await updateChoKabupatenKota(input.id, input.payload);
      return res.data;
    },
    onSuccess: invalidateWilayahCaches,
  });

  const deleteKabupatenMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteChoKabupatenKota(id);
      return id;
    },
    onSuccess: invalidateWilayahCaches,
  });

  const createKecamatanMutation = useMutation({
    mutationFn: async (payload: KecamatanPayload) => {
      const res = await createChoKecamatan(payload);
      return res.data;
    },
    onSuccess: invalidateWilayahCaches,
  });

  const updateKecamatanMutation = useMutation({
    mutationFn: async (input: {
      id: number;
      payload: Partial<KecamatanPayload>;
    }) => {
      const res = await updateChoKecamatan(input.id, input.payload);
      return res.data;
    },
    onSuccess: invalidateWilayahCaches,
  });

  const deleteKecamatanMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteChoKecamatan(id);
      return id;
    },
    onSuccess: invalidateWilayahCaches,
  });

  const createKelurahanMutation = useMutation({
    mutationFn: async (payload: KelurahanPayload) => {
      const res = await createChoKelurahan(payload);
      return res.data;
    },
    onSuccess: invalidateWilayahCaches,
  });

  const updateKelurahanMutation = useMutation({
    mutationFn: async (input: {
      id: number;
      payload: Partial<KelurahanPayload>;
    }) => {
      const res = await updateChoKelurahan(input.id, input.payload);
      return res.data;
    },
    onSuccess: invalidateWilayahCaches,
  });

  const deleteKelurahanMutation = useMutation({
    mutationFn: async (id: number) => {
      await deleteChoKelurahan(id);
      return id;
    },
    onSuccess: invalidateWilayahCaches,
  });

  const runMutation = useCallback(
    async <T>(fn: () => Promise<T>, fallback: string): Promise<T | null> => {
      setMutationError(null);
      try {
        return await fn();
      } catch (err) {
        setMutationError(getErrorMessage(err, fallback));
        return null;
      }
    },
    []
  );

  const allProvinsi = provinsiQuery.data ?? [];
  const filteredProvinsi = useMemo(() => {
    const islandFilter = options.islandGroup ?? null;
    const needle = searchTrimmed.toLowerCase();

    return allProvinsi.filter((item) => {
      if (islandFilter && item.island_group !== islandFilter) {
        return false;
      }
      if (!needle) {
        return true;
      }
      return (
        item.name.toLowerCase().includes(needle) ||
        (item.shorthand ?? '').toLowerCase().includes(needle) ||
        (item.code ?? '').toLowerCase().includes(needle) ||
        (item.island_group_label ?? '').toLowerCase().includes(needle)
      );
    });
  }, [allProvinsi, options.islandGroup, searchTrimmed]);

  const loading =
    provinsiQuery.isLoading ||
    kabupatenQuery.isLoading ||
    kecamatanQuery.isLoading ||
    kelurahanQuery.isLoading ||
    createProvinsiMutation.isPending ||
    updateProvinsiMutation.isPending ||
    deleteProvinsiMutation.isPending ||
    createKabupatenMutation.isPending ||
    updateKabupatenMutation.isPending ||
    deleteKabupatenMutation.isPending ||
    createKecamatanMutation.isPending ||
    updateKecamatanMutation.isPending ||
    deleteKecamatanMutation.isPending ||
    createKelurahanMutation.isPending ||
    updateKelurahanMutation.isPending ||
    deleteKelurahanMutation.isPending;

  const queryError =
    provinsiQuery.error ??
    kabupatenQuery.error ??
    kecamatanQuery.error ??
    kelurahanQuery.error;

  return {
    allProvinsi,
    islandGroupOptions:
      enumsResource.enums.island_group ?? DEFAULT_CHO_ENUMS.island_group ?? [],
    provinsiList: filteredProvinsi,
    kabupatenList: kabupatenQuery.data ?? [],
    kecamatanList: kecamatanQuery.data ?? [],
    kelurahanList: kelurahanQuery.data ?? [],
    loading,
    error:
      mutationError ?? getErrorMessage(queryError, 'Gagal memuat data wilayah.'),
    setError: setMutationError,
    clearError: useCallback(() => setMutationError(null), []),
    createProvinsi: (payload: ProvinsiPayload) =>
      runMutation(
        () => createProvinsiMutation.mutateAsync(payload),
        'Gagal menambahkan provinsi.'
      ),
    updateProvinsi: (id: number, payload: Partial<ProvinsiPayload>) =>
      runMutation(
        () => updateProvinsiMutation.mutateAsync({ id, payload }),
        'Gagal memperbarui provinsi.'
      ),
    removeProvinsi: (id: number) =>
      runMutation(
        () => deleteProvinsiMutation.mutateAsync(id),
        'Gagal menghapus provinsi.'
      ),
    createKabupatenKota: (payload: KabupatenKotaPayload) =>
      runMutation(
        () => createKabupatenMutation.mutateAsync(payload),
        'Gagal menambahkan kabupaten/kota.'
      ),
    updateKabupatenKota: (id: number, payload: Partial<KabupatenKotaPayload>) =>
      runMutation(
        () => updateKabupatenMutation.mutateAsync({ id, payload }),
        'Gagal memperbarui kabupaten/kota.'
      ),
    removeKabupatenKota: (id: number) =>
      runMutation(
        () => deleteKabupatenMutation.mutateAsync(id),
        'Gagal menghapus kabupaten/kota.'
      ),
    createKecamatan: (payload: KecamatanPayload) =>
      runMutation(
        () => createKecamatanMutation.mutateAsync(payload),
        'Gagal menambahkan kecamatan.'
      ),
    updateKecamatan: (id: number, payload: Partial<KecamatanPayload>) =>
      runMutation(
        () => updateKecamatanMutation.mutateAsync({ id, payload }),
        'Gagal memperbarui kecamatan.'
      ),
    removeKecamatan: (id: number) =>
      runMutation(
        () => deleteKecamatanMutation.mutateAsync(id),
        'Gagal menghapus kecamatan.'
      ),
    createKelurahan: (payload: KelurahanPayload) =>
      runMutation(
        () => createKelurahanMutation.mutateAsync(payload),
        'Gagal menambahkan kelurahan.'
      ),
    updateKelurahan: (id: number, payload: Partial<KelurahanPayload>) =>
      runMutation(
        () => updateKelurahanMutation.mutateAsync({ id, payload }),
        'Gagal memperbarui kelurahan.'
      ),
    removeKelurahan: (id: number) =>
      runMutation(
        () => deleteKelurahanMutation.mutateAsync(id),
        'Gagal menghapus kelurahan.'
      ),
  };
}
