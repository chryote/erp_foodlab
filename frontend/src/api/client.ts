import { getActiveCompanyId } from '@/lib/activeCompanyStorage';
import { clearAuthToken, getAuthToken } from '@/lib/authStorage';

export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  checks: {
    database: 'ok' | 'error';
    cache_redis: 'ok' | 'error';
  };
  timestamp: string;
}

export interface AuthEmployeeSummary {
  id: number;
  company_id: number;
  name: string;
  nik_ktp?: string | null;
  employee_attendance_code?: string | null;
  company?: { id: number; name: string } | null;
  employee_position?: { id: number; name: string } | null;
}

export interface AuthCapitalCompanySummary {
  id: number;
  company_id: number;
  stakeholder_name: string;
  company?: { id: number; name: string } | null;
}

export interface AuthUser {
  id: number;
  name: string;
  username?: string;
  email: string | null;
  role?: string;
  roles?: string[];
  permissions?: string[];
  is_superadmin?: boolean;
  allowed_company_ids?: number[] | null;
  employee?: AuthEmployeeSummary | null;
  capital_companies?: AuthCapitalCompanySummary[];
  email_verified_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface PermissionOption {
  name: string;
  label: string;
  module_code: ErpModuleCode;
  menu_code: string;
  route: string;
}

export interface RoleRecord {
  id: number;
  name: string;
  guard_name: string;
  all_companies?: boolean;
  company_ids?: number[];
  permissions?: string[];
  users_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface RolePayload {
  name: string;
  permissions: string[];
  company_ids?: number[];
}

export interface RolesListResponse {
  data: RoleRecord[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface ChoUserPayload {
  name: string;
  username?: string;
  email?: string | null;
  roles: string[];
  password?: string;
}

export interface ChoUsersListResponse {
  data: AuthUser[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface LoginResponse {
  data: {
    user: AuthUser;
    token: string;
    token_type: string;
  };
}

export interface LabSample {
  id: number;
  batch_code: string;
  product_name: string;
  category: string;
  ph_level: number;
  moisture_percent: number;
  status: 'pending' | 'approved' | 'rejected';
  created_at?: string;
}

export interface SamplesListResponse {
  data: LabSample[];
  meta: {
    count: number;
    cache_key: string;
  };
}

export type ErpModuleCode = 'CFO' | 'CHO' | 'CPO' | 'CDO' | 'CMO';

export interface ErpModuleOverview {
  code: ErpModuleCode;
  title: string;
  subtitle: string;
  status: string;
  primary_kpi: {
    label: string;
    value: string;
    trend: string;
  };
  highlights: Array<{
    label: string;
    value: string;
  }>;
  recent_items: Array<{
    id: string;
    name: string;
    status: string;
  }>;
}

export interface ErpModulesListResponse {
  data: ErpModuleOverview[];
  meta: {
    count: number;
  };
}

export type CompanyType =
  | 'Utama'
  | 'Packing'
  | 'Kelengkapan'
  | 'Sarpras'
  | 'Bahan'
  | (string & {});

export type BankProvider =
  | 'BCA'
  | 'Mandiri'
  | 'BNI'
  | 'BRI'
  | 'BSI'
  | 'CIMB Niaga'
  | 'Permata'
  | 'Danamon'
  | 'BTN'
  | 'OCBC NISP'
  | 'Bank Jago'
  | 'SeaBank'
  | 'BJB'
  | 'Bank Mega'
  | 'Panin'
  | 'Lainnya'
  | (string & {});

export type CapitalTransferMethod = 'Transfer' | 'Tunai';

export interface CfoEnums {
  company_type: EnumOption[];
  bank_provider?: EnumOption[];
  capital_transfer_method?: EnumOption[];
}

export interface Company {
  id: number;
  name: string;
  series?: number;
  type?: CompanyType;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface CompaniesListResponse {
  data: Company[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface CapitalCompany {
  id: number;
  company_id: number;
  stakeholder_name: string;
  bank_name?: string | null;
  bank_account_number?: string | null;
  capital: number;
  company?: Company | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface CapitalCompaniesListResponse {
  data: CapitalCompany[];
  meta: {
    count: number;
    total?: number;
    total_capital?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface CompanyBankAccount {
  id: number;
  company_id: number;
  bank_provider: BankProvider;
  account_number: string;
  company?: Company | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface CompanyBankAccountsListResponse {
  data: CompanyBankAccount[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface CompanyBankAccountPayload {
  company_id: number;
  bank_provider: string;
  account_number: string;
}

export interface Outlet {
  id: number;
  company_id: number;
  brand_id?: number | null;
  code?: string | null;
  name: string;
  address?: string | null;
  area?: string | null;
  city_id?: number | null;
  is_active: boolean;
  company?: Company | null;
  brand?: Brand | null;
  city?: KabupatenKota | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface OutletsListResponse {
  data: Outlet[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface OutletPayload {
  company_id: number;
  brand_id?: number | null;
  code?: string | null;
  name: string;
  address?: string | null;
  area?: string | null;
  city_id?: number | null;
  is_active?: boolean;
}

export interface CapitalCompanyTransfer {
  id: number;
  capital_company_id: number;
  company_bank_account_id?: number | null;
  payment_method: CapitalTransferMethod;
  amount: number;
  notes?: string | null;
  capital_company?: CapitalCompany | null;
  company_bank_account?: CompanyBankAccount | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface CapitalCompanyTransfersListResponse {
  data: CapitalCompanyTransfer[];
  meta: {
    count: number;
    total?: number;
    total_transferred?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface CapitalCompanyTransferPayload {
  capital_company_id: number;
  payment_method: CapitalTransferMethod;
  company_bank_account_id?: number | null;
  amount: number;
  notes?: string | null;
}

export interface ExpenseCategory {
  id: number;
  company_id: number;
  name: string;
  company?: Company | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface ExpenseCategoriesListResponse {
  data: ExpenseCategory[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface ExpenseType {
  id: number;
  expense_category_id: number;
  company_id: number;
  name: string;
  expense_category?: ExpenseCategory | null;
  company?: Company | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface ExpenseTypesListResponse {
  data: ExpenseType[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface ExpenseItem {
  id: number;
  expense_category_id: number;
  expense_type_id: number;
  company_id: number;
  name: string;
  amount: number;
  purchased_on?: string | null;
  closing_date?: string | null;
  employee_id?: number | null;
  detail?: string | null;
  expense_category?: ExpenseCategory | null;
  expense_type?: ExpenseType | null;
  company?: Company | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface ExpenseItemsListResponse {
  data: ExpenseItem[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface CompanyAsset {
  id: number;
  company_id: number;
  asset_date: string;
  name: string;
  amount: number;
  price_per_unit: number;
  total_price: number;
  company?: Company | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface CompanyAssetsListResponse {
  data: CompanyAsset[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface EnumOption {
  value: string;
  nama: string;
}

export interface DocumentTypeOption extends EnumOption {
  allowed_formats: string[];
}

export type EmployeeType = 'outlet' | 'office';

export interface ChoEnums {
  agama: EnumOption[];
  golongan_darah: EnumOption[];
  jenis_kelamin: EnumOption[];
  jenis_dokumen: DocumentTypeOption[];
  employee_type?: EnumOption[];
  island_group?: EnumOption[];
}

export interface EmployeePosition {
  id: number;
  code?: string | null;
  name: string;
  description?: string | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface EmployeePositionPayload {
  code?: string | null;
  name: string;
  description?: string | null;
}

export interface EmployeePositionsListResponse {
  data: EmployeePosition[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface EmploymentStatus {
  id: number;
  code?: string | null;
  name: string;
  description?: string | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface EmploymentStatusPayload {
  code?: string | null;
  name: string;
  description?: string | null;
}

export interface EmploymentStatusesListResponse {
  data: EmploymentStatus[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface PayrollGrade {
  id: number;
  grade: number;
  sub_grade: string;
  level_label?: string | null;
  base_salary: number;
  position_allowance: number;
  total_gross: number;
  bpjs_kesehatan_company: number;
  bpjs_kesehatan_employee: number;
  bpjs_ketenagakerjaan_company: number;
  bpjs_ketenagakerjaan_employee: number;
  net_employee_received: number;
  total_company_cost: number;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface PayrollGradePayload {
  grade: number;
  sub_grade: string;
  level_label?: string | null;
  base_salary: number;
  position_allowance?: number | null;
}

export interface PayrollGradesListResponse {
  data: PayrollGrade[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface TaxStatus {
  id: number;
  code?: string | null;
  name: string;
  description?: string | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface TaxStatusPayload {
  code?: string | null;
  name: string;
  description?: string | null;
}

export interface TaxStatusesListResponse {
  data: TaxStatus[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface EmployeeDocument {
  id: number;
  employee_id: number;
  document_type: string;
  file_url: string;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface EmployeeDocumentInput {
  document_type: string;
  file_url: string;
}

export interface Employee {
  id: number;
  company_id: number;
  employee_type?: EmployeeType;
  user_id?: number | null;
  employee_position_id?: number | null;
  employment_status_id?: number | null;
  payroll_grade_id?: number | null;
  tax_status_id?: number | null;
  employee_attendance_code?: string | null;
  name: string;
  email?: string | null;
  phone?: string | null;
  photo_url?: string | null;
  nik_ktp?: string | null;
  nickname?: string | null;
  birth_place?: string | null;
  birth_date?: string | null;
  gender?: string | null;
  religion?: string | null;
  blood_type?: string | null;
  mother_name?: string | null;
  ktp_address?: string | null;
  domicile_address?: string | null;
  whatsapp_number?: string | null;
  emergency_phone_number?: string | null;
  instagram?: string | null;
  tiktok?: string | null;
  bpjs_ketenagakerjaan?: string | null;
  bpjs_kesehatan?: string | null;
  npwp_number?: string | null;
  is_full_attendance?: boolean;
  daily_payroll_amount?: number | null;
  company?: Company | null;
  employee_position?: EmployeePosition | null;
  employment_status?: EmploymentStatus | null;
  payroll_grade?: PayrollGrade | null;
  tax_status?: TaxStatus | null;
  user?: AuthUser | null;
  team_name?: string | null;
  employee_team_assignments?: EmployeeTeamAssignment[];
  documents?: EmployeeDocument[];
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface EmployeePayload {
  company_id: number;
  employee_type?: EmployeeType;
  employee_position_id?: number | null;
  employment_status_id?: number | null;
  payroll_grade_id?: number | null;
  tax_status_id?: number | null;
  employee_attendance_code?: string | null;
  name: string;
  email?: string | null;
  phone?: string | null;
  photo_url?: string | null;
  nik_ktp?: string | null;
  nickname?: string | null;
  birth_place?: string | null;
  birth_date?: string | null;
  gender?: string | null;
  religion?: string | null;
  blood_type?: string | null;
  mother_name?: string | null;
  ktp_address?: string | null;
  domicile_address?: string | null;
  whatsapp_number?: string | null;
  emergency_phone_number?: string | null;
  instagram?: string | null;
  tiktok?: string | null;
  bpjs_ketenagakerjaan?: string | null;
  bpjs_kesehatan?: string | null;
  npwp_number?: string | null;
  is_full_attendance?: boolean;
  daily_payroll_amount?: number | null;
  documents?: EmployeeDocumentInput[];
}

export interface EmployeesListResponse {
  data: Employee[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface UploadedDocumentResponse {
  path: string;
  disk: string;
  original_name: string;
  mime_type: string;
  size: number;
  url: string;
}

export type PayrollGroup = 'office' | 'outlet';

export type PayrollItemStatus = 'draft' | 'finalized';

export interface PayrollRun {
  id: number;
  company_id: number;
  code?: string | null;
  name: string;
  period_date: string;
  status: 'draft' | 'pending' | 'approved' | 'void';
  total_base_salary: number;
  total_bpjs_kesehatan: number;
  total_bpjs_ketenagakerjaan: number;
  total_bonus: number;
  total_overtime: number;
  total_deduction: number;
  total_thr: number;
  total_pph21: number;
  total_net: number;
  notes?: string | null;
  approved_by?: number | null;
  approved_at?: string | null;
}

export interface PayrollItem {
  id: number;
  company_id: number;
  payroll_run_id: number;
  employee_id: number;
  employee_position_id?: number | null;
  payroll_group: PayrollGroup;
  attendance_days: number;
  bank_account_number?: string | null;
  base_salary: number;
  bpjs_kesehatan: number;
  bpjs_ketenagakerjaan: number;
  bonus: number;
  overtime: number;
  deduction: number;
  thr: number;
  pph21: number;
  total_net: number;
  status: PayrollItemStatus;
  notes?: string | null;
  finalized_by?: number | null;
  finalized_at?: string | null;
  company?: Company | null;
  payroll_run?: PayrollRun | null;
  employee?: Employee | null;
  employee_position?: EmployeePosition | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface PayrollWorkspaceRow {
  employee_id: number;
  employee_type?: EmployeeType;
  daily_payroll_amount?: number | null;
  employee: Employee;
  payroll_item_id: number | null;
  payroll_run_id: number | null;
  payroll_group: PayrollGroup;
  attendance_days: number;
  effective_work_days: number;
  public_holiday_days?: number;
  holiday_overtime_days?: number;
  is_full_attendance?: boolean;
  bank_account_number?: string | null;
  base_salary: number;
  bpjs_kesehatan: number;
  bpjs_ketenagakerjaan: number;
  bonus: number;
  overtime: number;
  deduction: number;
  thr: number;
  pph21: number;
  total_net: number;
  status: PayrollItemStatus;
  notes?: string | null;
  finalized_by?: number | null;
  finalized_at?: string | null;
}

export interface PayrollWorkspaceData {
  period: string;
  period_date: string;
  cutoff_start_date: string;
  cutoff_end_date: string;
  cutoff_day: number;
  period_start_day: number;
  effective_work_days: number;
  public_holiday_days?: number;
  company: Company;
  payroll_run: PayrollRun | null;
  rows: PayrollWorkspaceRow[];
}

export interface SaveEmployeePayrollPayload {
  company_id: number;
  employee_id: number;
  period: string;
  payroll_group?: PayrollGroup;
  bank_account_number?: string | null;
  bonus: number;
  overtime: number;
  deduction: number;
  thr: number;
  notes?: string | null;
}

export interface EmployeeShift {
  id: number;
  company_id: number;
  code?: string | null;
  name: string;
  start_time: string;
  end_time: string;
  break_minutes: number;
  grace_period_minutes: number;
  is_overnight: boolean;
  work_days?: number[];
  saturday_start_time?: string | null;
  saturday_end_time?: string | null;
  status: string;
  description?: string | null;
  company?: Company | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface EmployeeShiftPayload {
  company_id: number;
  code?: string | null;
  name: string;
  start_time: string;
  end_time: string;
  break_minutes?: number | null;
  grace_period_minutes?: number | null;
  is_overnight?: boolean;
  work_days?: number[];
  saturday_start_time?: string | null;
  saturday_end_time?: string | null;
  status?: string;
  description?: string | null;
}

export interface EmployeeShiftsListResponse {
  data: EmployeeShift[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface EmployeeShiftAssignment {
  id: number;
  company_id: number;
  employee_id: number;
  employee_shift_id: number;
  effective_date: string;
  end_date?: string | null;
  notes?: string | null;
  company?: Company | null;
  employee?: Employee | null;
  employee_shift?: EmployeeShift | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface EmployeeShiftAssignmentPayload {
  company_id: number;
  employee_id: number;
  employee_shift_id: number;
  effective_date: string;
  end_date?: string | null;
  notes?: string | null;
}

export interface EmployeeShiftAssignmentsListResponse {
  data: EmployeeShiftAssignment[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface EmployeeTeam {
  id: number;
  company_id: number;
  name: string;
  assignments_count?: number;
  company?: Company | null;
  assignments?: EmployeeTeamAssignment[];
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface EmployeeTeamPayload {
  company_id: number;
  name: string;
}

export interface EmployeeTeamsListResponse {
  data: EmployeeTeam[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface EmployeeTeamAssignment {
  id: number;
  company_id: number;
  employee_team_id: number;
  employee_id: number;
  company?: Company | null;
  employee_team?: EmployeeTeam | null;
  employee?: Employee | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface EmployeeTeamAssignmentPayload {
  company_id: number;
  employee_team_id: number;
  employee_id: number;
}

export interface EmployeeTeamAssignmentsListResponse {
  data: EmployeeTeamAssignment[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export type HolidaySource = 'manual' | 'google_calendar' | (string & {});

export interface Holiday {
  id: number;
  holiday_date: string;
  name: string;
  year: number;
  month: number;
  source: HolidaySource;
  source_label?: string;
  external_uid?: string | null;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface HolidayPayload {
  holiday_date: string;
  name: string;
  notes?: string | null;
}

export interface HolidaysListResponse {
  data: Holiday[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface SyncHolidaysPayload {
  year: number;
}

export interface SyncHolidaysResponse {
  data: {
    year: number;
    provider: string;
    fetched_count: number;
    created_count: number;
    updated_count: number;
    skipped_count: number;
    holidays: Holiday[];
  };
  message: string;
}

export interface EmployeeAttendance {
  id: number;
  company_id: number;
  employee_id: number;
  employee_shift_id?: number | null;
  attendance_date: string;
  clock_in_at?: string | null;
  clock_out_at?: string | null;
  late_minutes: number;
  overtime_minutes: number;
  status: string;
  is_missing_clock_out?: boolean;
  notes?: string | null;
  company?: Company | null;
  employee?: Employee | null;
  employee_shift?: EmployeeShift | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface EmployeeAttendancePayload {
  company_id: number;
  employee_id: number;
  employee_shift_id?: number | null;
  attendance_date: string;
  clock_in_at?: string | null;
  clock_out_at?: string | null;
  late_minutes?: number | null;
  overtime_minutes?: number | null;
  status?: string;
  notes?: string | null;
}

export interface EmployeeAttendancesListResponse {
  data: EmployeeAttendance[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface ScanEmployeeAttendancePayload {
  employee_attendance_code: string;
  company_id?: number | null;
  employee_shift_id?: number | null;
  attendance_date?: string | null;
  scanned_at?: string | null;
  status?: string;
  notes?: string | null;
}

export interface ScanEmployeeAttendanceResponse {
  data: EmployeeAttendance;
  meta: {
    action: 'clock_in' | 'clock_out' | (string & {});
  };
}

export type ItemType = 'Bahan' | 'Kelengkapan' | 'Sarpras' | (string & {});

export type PacketVendorType =
  | 'Bahan'
  | 'Kelengkapan'
  | 'Sarpras'
  | (string & {});

export interface CpoEnums {
  item_type: EnumOption[];
  packet_vendor_type?: EnumOption[];
}

export interface Item {
  id: number;
  company_owner_id?: number | null;
  company_id: number | null;
  packet_vendor_id?: number | null;
  code?: string | null;
  name: string;
  type: ItemType;
  weight?: number;
  company_owner?: Company | null;
  company?: Company | null;
  packet_vendor?: PacketVendor | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface ItemPayload {
  company_owner_id?: number | null;
  company_id?: number | null;
  packet_vendor_id?: number | null;
  code?: string | null;
  name: string;
  type: ItemType;
  weight?: number;
}

export interface ItemsListResponse {
  data: Item[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface Packet {
  id: number;
  company_owner_id?: number | null;
  name: string;
  company_owner?: Company | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface PacketPayload {
  company_owner_id?: number | null;
  name: string;
}

export interface PacketsListResponse {
  data: Packet[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface ItemPacket {
  id: number;
  company_owner_id?: number | null;
  company_id: number | null;
  packet_vendor_id?: number | null;
  packet_id: number;
  item_id: number;
  quantity: number;
  company_owner?: Company | null;
  company?: Company | null;
  packet_vendor?: PacketVendor | null;
  packet?: Packet | null;
  item?: Item | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface ItemPacketPayload {
  company_owner_id?: number | null;
  company_id?: number | null;
  packet_vendor_id?: number | null;
  packet_id: number;
  item_id: number;
  quantity: number;
}

export interface ItemPacketsListResponse {
  data: ItemPacket[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface PacketVendor {
  id: number;
  company_owner_id?: number | null;
  name: string;
  type?: PacketVendorType;
  company_owner?: Company | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface PacketVendorPayload {
  company_owner_id?: number | null;
  name: string;
  type?: PacketVendorType;
}

export interface PacketVendorsListResponse {
  data: PacketVendor[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface PacketCategory {
  id: number;
  company_owner_id?: number | null;
  name: string;
  company_owner?: Company | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface PacketCategoryPayload {
  company_owner_id?: number | null;
  name: string;
}

export interface PacketCategoriesListResponse {
  data: PacketCategory[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface DefaultPackage {
  id: number;
  company_owner_id?: number | null;
  brand_name: string;
  company_id?: number | null;
  packet_vendor_id?: number | null;
  packet_category_id: number;
  packet_id: number;
  item_packet_id?: number | null;
  price: number;
  weight?: number;
  company_owner?: Company | null;
  company?: Company | null;
  packet_vendor?: PacketVendor | null;
  packet_category?: PacketCategory | null;
  packet?: Packet | null;
  item_packet?: ItemPacket | null;
  ingredients?: Ingredient[];
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface DefaultPackagePayload {
  company_owner_id?: number | null;
  brand_name: string;
  company_id?: number | null;
  packet_vendor_id?: number | null;
  packet_category_id: number;
  packet_id?: number | null;
  item_packet_id?: number | null;
  price?: number;
  weight?: number;
}

export interface DefaultPackageWizardItemPayload {
  item_id: number;
  quantity: number;
  price?: number;
}

export interface DefaultPackageWizardPayload {
  company_owner_id?: number | null;
  packet_name: string;
  packet_category: string;
  brand_name: string;
  company_id?: number | null;
  packet_vendor_id?: number | null;
  price: number;
  weight?: number;
  items: DefaultPackageWizardItemPayload[];
}

export interface DefaultPackagesListResponse {
  data: DefaultPackage[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface Ingredient {
  id: number;
  company_owner_id?: number | null;
  default_package_id: number;
  item_id: number;
  price: number;
  company_owner?: Company | null;
  default_package?: DefaultPackage | null;
  item?: Item | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface IngredientPayload {
  company_owner_id?: number | null;
  default_package_id: number;
  item_id: number;
  price?: number;
}

export interface IngredientsListResponse {
  data: Ingredient[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export type PaymentType =
  | 'DP'
  | 'Pelunasan'
  | 'Langsung Lunas'
  | (string & {});

export interface CmoEnums {
  payment_type: EnumOption[];
}

export interface Expedition {
  id: number;
  company_owner_id?: number | null;
  name: string;
  /** @deprecated Use ExpeditionDeliveryFee / quote endpoint instead. */
  delivery_fee: number;
  company_owner?: Company | null;
  delivery_fees?: ExpeditionDeliveryFee[];
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface ExpeditionPayload {
  company_owner_id?: number | null;
  name: string;
  /** @deprecated Use ExpeditionDeliveryFee instead. */
  delivery_fee?: number;
}

export interface ExpeditionDeliveryFee {
  id: number;
  expedition_id: number;
  provinsi_id: number;
  kabupaten_kota_id?: number | null;
  min_weight: number;
  max_weight?: number | null;
  delivery_fee: number;
  estimasi?: string | null;
  expedition?: Expedition | null;
  provinsi?: Provinsi | null;
  kabupaten_kota?: KabupatenKota | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface ExpeditionDeliveryFeePayload {
  expedition_id: number;
  provinsi_id: number;
  kabupaten_kota_id?: number | null;
  min_weight: number;
  max_weight?: number | null;
  delivery_fee: number;
  estimasi?: string | null;
}

export interface ExpeditionDeliveryFeesListResponse {
  data: ExpeditionDeliveryFee[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface ExpeditionDeliveryQuote {
  expedition_id: number;
  expedition_name: string;
  delivery_fee: number;
  estimasi?: string | null;
  expedition_delivery_fee_id?: number | null;
  matched_scope: 'kabupaten_kota' | 'provinsi' | 'expedition_fallback' | (string & {});
  weight: number;
  provinsi_id: number;
  kabupaten_kota_id?: number | null;
}

export interface ExpeditionDeliveryQuoteParams {
  provinsi_id: number;
  kabupaten_kota_id?: number | null;
  default_package_id?: number | null;
  weight?: number | null;
  company_owner_id?: number | null;
}

export interface ExpeditionsListResponse {
  data: Expedition[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface Brand {
  id: number;
  name: string;
  outlets_count?: number;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface BrandPayload {
  name: string;
}

export interface BrandsListResponse {
  data: Brand[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface Competitor {
  id: number;
  name: string;
  places_count?: number;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface CompetitorPayload {
  name: string;
}

export interface CompetitorsListResponse {
  data: Competitor[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface CompetitorPlaceRecord {
  id: number;
  competitor_id: number;
  google_place_id: string;
  name: string;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  rating?: number | null;
  user_ratings_total?: number | null;
  business_status?: string | null;
  price_level?: string | null;
  open_now?: boolean | null;
  weekday_hours?: string[];
  plus_code?: string | null;
  types?: string[];
  maps_url?: string | null;
  provinsi_name: string;
  kabupaten_name: string;
  kecamatan_name: string;
  kelurahan_name: string;
  competitor?: Competitor | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface CompetitorPlacesListResponse {
  data: CompetitorPlaceRecord[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface SyncCompetitorPlaceInput {
  google_place_id: string;
  name: string;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  rating?: number | null;
  user_ratings_total?: number | null;
  business_status?: string | null;
  price_level?: string | null;
  open_now?: boolean | null;
  weekday_hours?: string[];
  plus_code?: string | null;
  types?: string[];
  maps_url?: string | null;
  provinsi_name?: string;
  kabupaten_name?: string;
  kecamatan_name?: string;
  kelurahan_name?: string;
}

export interface SyncCompetitorPlacesPayload {
  competitor_id?: number;
  competitor_name?: string;
  update_existing?: boolean;
  places: SyncCompetitorPlaceInput[];
}

export interface SyncCompetitorPlacesResponse {
  data: CompetitorPlaceRecord[];
  competitor: Competitor;
  meta: {
    created: number;
    updated: number;
    skipped: number;
    total: number;
  };
}

export type IslandGroup =
  | 'sumatera'
  | 'jawa'
  | 'bali'
  | 'lombok'
  | 'kalimantan'
  | 'sulawesi'
  | 'maluku'
  | 'papua';

export interface WilayahEnums {
  island_group: EnumOption[];
}

export interface Provinsi {
  id: number;
  code: string | null;
  name: string;
  shorthand?: string | null;
  island_group?: IslandGroup | null;
  island_group_label?: string | null;
  sum_population?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface KabupatenKota {
  id: number;
  provinsi_id: number;
  code: string | null;
  name: string;
  shorthand?: string | null;
  type?: string | null;
  sum_population?: number | null;
  provinsi?: Provinsi | null;
  created_at?: string;
  updated_at?: string;
}

export interface Kecamatan {
  id: number;
  kabupaten_kota_id: number;
  code: string | null;
  name: string;
  shorthand?: string | null;
  sum_population?: number | null;
  kabupaten_kota?: KabupatenKota | null;
  created_at?: string;
  updated_at?: string;
}

export interface Kelurahan {
  id: number;
  kecamatan_id: number;
  code: string | null;
  name: string;
  shorthand?: string | null;
  sum_population?: number | null;
  kecamatan?: Kecamatan | null;
  created_at?: string;
  updated_at?: string;
}

export interface ProvinsiPayload {
  name: string;
  shorthand?: string | null;
  island_group?: IslandGroup | null;
  sum_population?: number | null;
}

export interface KabupatenKotaPayload {
  provinsi_id: number;
  name: string;
  shorthand?: string | null;
  sum_population?: number | null;
}

export interface KecamatanPayload {
  kabupaten_kota_id: number;
  name: string;
  shorthand?: string | null;
  sum_population?: number | null;
}

export interface KelurahanPayload {
  kecamatan_id: number;
  name: string;
  shorthand?: string | null;
  sum_population?: number | null;
}

export interface WilayahListResponse<T> {
  data: T[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export type WilayahLevel =
  | 'provinsi'
  | 'kabupaten_kota'
  | 'kecamatan'
  | 'kelurahan';

export interface WilayahGeoJsonGeometry {
  type: 'Polygon' | 'MultiPolygon';
  coordinates: unknown[];
}

export interface WilayahBoundaryFeature {
  type: 'Feature';
  id?: string;
  properties: {
    level: WilayahLevel;
    code: string;
    parent_code: string | null;
    name: string;
    bbox?: [number, number, number, number];
  };
  geometry: WilayahGeoJsonGeometry;
}

export interface WilayahBoundaryPayload {
  level: WilayahLevel;
  code: string;
  parent_code: string | null;
  name: string;
  bbox: [number, number, number, number];
  feature: WilayahBoundaryFeature;
}

export interface WilayahBoundaryCollectionPayload {
  type: 'FeatureCollection';
  level: WilayahLevel;
  parent_code: string | null;
  count: number;
  bbox: [number, number, number, number] | null;
  features: WilayahBoundaryFeature[];
}

export interface PaymentPacketItem {
  id: number;
  payment_packet_id: number;
  item_id: number;
  is_addition: boolean;
  quantity: number;
  price: number;
  total: number;
  item?: Item | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface PaymentPacketContractDocument {
  id: number;
  payment_packet_contract_id: number;
  document_type: string;
  file_url: string;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface PaymentPacketContract {
  id: number;
  payment_packet_id: number;
  contract_code: string;
  payment_packet_contract_document_id?: number | null;
  is_signed: boolean;
  signed_at?: string | null;
  signing_path: string;
  primary_document?: PaymentPacketContractDocument | null;
  documents?: PaymentPacketContractDocument[];
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface PublicContractDetail {
  id: number;
  contract_code?: string;
  contract_number: string;
  payment_packet_id: number;
  is_signed: boolean;
  signed_at?: string | null;
  signing_path: string;
  signature_url?: string | null;
  company_name?: string | null;
  vendor_name?: string | null;
  brand_name?: string | null;
  packet_name?: string | null;
  payment_type?: string | null;
  expedition_name?: string | null;
  customer?: {
    name: string;
    nik: string;
    email?: string | null;
    phone_number: string;
    send_address: string;
    kelurahan?: string | null;
    kecamatan?: string | null;
    kabupaten_kota?: string | null;
    provinsi?: string | null;
  } | null;
  invoice?: {
    order_id: string;
    gross_amount: number;
    default_package_price: number;
    additional_items_total: number;
    expedition_delivery_fee: number;
    payment_status: string;
    paid_at?: string | null;
  } | null;
}

export interface PaymentPacketInvoice {
  id: number;
  order_id: string;
  company_owner_id: number;
  payment_packet_id: number;
  default_package_id: number;
  default_package_name: string;
  default_package_price: number;
  additional_items_total: number;
  expedition_delivery_fee: number;
  payment_status: 'pending' | 'paid' | 'expired' | 'cancelled' | (string & {});
  gross_amount: number;
  bank?: string | null;
  va_number?: string | null;
  expires_at?: string | null;
  paid_at?: string | null;
  company_owner?: Company | null;
  default_package?: DefaultPackage | null;
  contract?: PaymentPacketContract | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface PaymentPacket {
  id: number;
  company_owner_id: number;
  default_package_id: number;
  expedition_id?: number | null;
  payment_type: PaymentType;
  is_reorder?: boolean;
  nik: string;
  name: string;
  jenis_kelamin: 'Laki-laki' | 'Perempuan' | (string & {});
  email?: string | null;
  phone_number: string;
  wa_number?: string | null;
  send_address: string;
  outlet_address?: string | null;
  provinsi_id: number;
  kabupaten_kota_id: number;
  kecamatan_id: number;
  kelurahan_id: number;
  latitude_longitude?: string | null;
  resolved_delivery_fee?: number | null;
  resolved_delivery_estimasi?: string | null;
  company_owner?: Company | null;
  default_package?: DefaultPackage | null;
  expedition?: Expedition | null;
  provinsi?: Provinsi | null;
  kabupaten_kota?: KabupatenKota | null;
  kecamatan?: Kecamatan | null;
  kelurahan?: Kelurahan | null;
  items?: PaymentPacketItem[];
  invoices?: PaymentPacketInvoice[];
  contract?: PaymentPacketContract | null;
  mitra?: Mitra | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface PaymentPacketPayload {
  company_owner_id?: number | null;
  default_package_id: number;
  expedition_id?: number | null;
  payment_type: PaymentType;
  is_reorder?: boolean;
  nik: string;
  name: string;
  jenis_kelamin: string;
  email?: string | null;
  phone_number: string;
  wa_number?: string | null;
  send_address: string;
  outlet_address?: string | null;
  provinsi_id: number;
  kabupaten_kota_id: number;
  kecamatan_id: number;
  kelurahan_id: number;
  latitude_longitude?: string | null;
}

export interface PaymentPacketListParams extends ListRequestParams {
  brand_name?: string;
  payment_type?: string;
  is_reorder?: boolean;
  include?: string;
}

export interface PaymentPacketsListResponse {
  data: PaymentPacket[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface Mitra {
  id: number;
  company_owner_id: number;
  payment_packet_id: number;
  default_package_id: number;
  payment_packet_invoice_id?: number | null;
  payment_packet_contract_id?: number | null;
  mitra_code: string;
  payment_type: PaymentType;
  is_reorder?: boolean;
  nik: string;
  name: string;
  jenis_kelamin: 'Laki-laki' | 'Perempuan' | (string & {});
  email?: string | null;
  phone_number: string;
  wa_number?: string | null;
  send_address: string;
  outlet_address?: string | null;
  provinsi_id: number;
  kabupaten_kota_id: number;
  kecamatan_id: number;
  kelurahan_id: number;
  latitude_longitude?: string | null;
  paid_at?: string | null;
  contract_signed_at?: string | null;
  company_owner?: Company | null;
  payment_packet?: PaymentPacket | null;
  default_package?: DefaultPackage | null;
  payment_packet_invoice?: PaymentPacketInvoice | null;
  payment_packet_contract?: PaymentPacketContract | null;
  provinsi?: Provinsi | null;
  kabupaten_kota?: KabupatenKota | null;
  kecamatan?: Kecamatan | null;
  kelurahan?: Kelurahan | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface MitraPayload {
  company_owner_id?: number | null;
  payment_packet_id: number;
  default_package_id?: number;
  payment_packet_invoice_id?: number | null;
  payment_packet_contract_id?: number | null;
  mitra_code?: string | null;
  payment_type?: PaymentType;
  is_reorder?: boolean;
  nik?: string;
  name?: string;
  jenis_kelamin?: string;
  email?: string | null;
  phone_number?: string;
  wa_number?: string | null;
  send_address?: string;
  provinsi_id?: number;
  kabupaten_kota_id?: number;
  kecamatan_id?: number;
  kelurahan_id?: number;
  latitude_longitude?: string | null;
}

export interface MitraListParams extends ListRequestParams {
  brand_name?: string;
  payment_type?: string;
  payment_packet_id?: number;
  include?: string;
}

export interface MitrasListResponse {
  data: Mitra[];
  meta: {
    count: number;
    total?: number;
    page?: number;
    per_page?: number;
    last_page?: number;
    cache_key?: string;
  };
}

export interface SyncPaymentPacketItemInput {
  item_id: number;
  is_addition: boolean;
  quantity: number;
  price: number;
}

export interface GeneratePaymentPacketInvoicePayload {
  bank?: string | null;
  va_number?: string | null;
  use_midtrans?: boolean;
  force_regenerate?: boolean;
}

export interface UpdatePaymentPacketInvoicePayload {
  payment_status?: 'pending' | 'paid' | 'expired' | 'cancelled' | (string & {});
  bank?: string | null;
  va_number?: string | null;
  paid_at?: string | null;
}

function resolveApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    return '/api';
  }
  return 'http://localhost:8000/api';
}

const API_BASE_URL = resolveApiBaseUrl();

export class ApiRequestError extends Error {
  status: number;
  errors?: Record<string, string[]>;
  serverMessage?: string;
  code?: string;

  constructor(
    message: string,
    status: number,
    errors?: Record<string, string[]>,
    serverMessage?: string,
    code?: string
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.errors = errors;
    this.serverMessage = serverMessage;
    this.code = code;
  }
}

async function requestJson<T>(
  endpoint: string,
  options: RequestInit = {},
  errorPrefix = 'Request failed'
): Promise<T> {
  let response: Response;
  try {
    const token = getAuthToken();
    const activeCompanyId = getActiveCompanyId();
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(activeCompanyId !== null
          ? { 'X-Active-Company-Id': String(activeCompanyId) }
          : {}),
        ...(options.headers ?? {}),
      },
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Tidak dapat terhubung ke server API (${API_BASE_URL}${endpoint}): ${detail}`
    );
  }

  if (response.status === 401) {
    clearAuthToken();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('erp:unauthorized'));
    }
  }

  if (!response.ok) {
    let serverMessage = '';
    let validationErrors: Record<string, string[]> | undefined;
    let errorCode: string | undefined;
    try {
      const errBody = (await response.json()) as {
        message?: string;
        errors?: Record<string, string[]>;
        code?: string;
      };
      if (errBody?.message) {
        serverMessage = ` - ${errBody.message.split('\n')[0]}`;
      }
      if (errBody?.errors && typeof errBody.errors === 'object') {
        validationErrors = errBody.errors;
      }
      if (typeof errBody?.code === 'string') {
        errorCode = errBody.code;
      }
    } catch {
      // Ignore non-JSON error bodies
    }
    throw new ApiRequestError(
      `${errorPrefix}: ${response.status}${serverMessage}`,
      response.status,
      validationErrors,
      serverMessage ? serverMessage.slice(3) : undefined,
      errorCode
    );
  }

  return response.json() as Promise<T>;
}

export async function fetchHealthStatus(): Promise<HealthResponse> {
  return requestJson<HealthResponse>(
    '/health',
    {},
    'Health check failed with status'
  );
}

export async function fetchErpModules(): Promise<ErpModulesListResponse> {
  return requestJson<ErpModulesListResponse>(
    '/v1/modules',
    {},
    'Failed to fetch ERP modules'
  );
}

export async function fetchLabSamples(): Promise<SamplesListResponse> {
  return requestJson<SamplesListResponse>(
    '/v1/samples',
    {},
    'Failed to fetch samples'
  );
}

export async function fetchCfoEnums(): Promise<{ data: CfoEnums }> {
  return requestJson<{ data: CfoEnums }>(
    '/v1/modules/cfo/enums',
    {},
    'Failed to fetch CFO enums'
  );
}

interface ListRequestParams {
  page?: number;
  per_page?: number;
  search?: string;
  sort?: string;
  include?: string;
  company_id?: number;
  employee_type?: EmployeeType | string;
  employee_id?: number;
  employee_name?: string;
  employee_team_id?: number;
  attendance_date?: string;
  status?: string;
  company_owner_id?: number;
  owner_type?: 'company' | 'vendor';
  packet_vendor_id_is_null?: boolean;
  series?: number;
  expense_category_id?: number;
  expense_type_id?: number;
  date_from?: string;
  date_to?: string;
  date_start?: string;
  date_end?: string;
  year?: number;
  month?: number;
  source?: string;
  island_group?: IslandGroup | string;
  competitor_id?: number;
  google_place_id?: string;
}


function buildListQuery(params?: ListRequestParams): string {
  if (!params) {
    return '';
  }

  const query = new URLSearchParams();
  if (params.page !== undefined) {
    query.set('page', String(params.page));
  }
  if (params.per_page !== undefined) {
    query.set('per_page', String(params.per_page));
  }
  if (params.search?.trim()) {
    query.set('filter[search]', params.search.trim());
  }
  if (params.sort) {
    query.set('sort', params.sort);
  }
  if (params.include) {
    query.set('include', params.include);
  }
  if (params.series !== undefined) {
    query.set('filter[series]', String(params.series));
  }
  if (params.company_id !== undefined) {
    query.set('filter[company_id]', String(params.company_id));
  }
  if (params.employee_type) {
    query.set('filter[employee_type]', params.employee_type);
  }
  if (params.employee_id !== undefined) {
    query.set('filter[employee_id]', String(params.employee_id));
  }
  if (params.employee_name?.trim()) {
    query.set('filter[employee_name]', params.employee_name.trim());
  }
  if (params.employee_team_id !== undefined) {
    query.set('filter[employee_team_id]', String(params.employee_team_id));
  }
  if (params.attendance_date) {
    query.set('filter[attendance_date]', params.attendance_date);
  }
  if (params.status) {
    query.set('filter[status]', params.status);
  }
  if (params.company_owner_id !== undefined) {
    query.set('filter[company_owner_id]', String(params.company_owner_id));
  }
  if (params.owner_type !== undefined) {
    query.set('filter[owner_type]', params.owner_type);
  }
  if (params.packet_vendor_id_is_null !== undefined) {
    query.set(
      'filter[packet_vendor_id_is_null]',
      String(params.packet_vendor_id_is_null)
    );
  }
  if (params.expense_category_id !== undefined) {
    query.set(
      'filter[expense_category_id]',
      String(params.expense_category_id)
    );
  }
  if (params.expense_type_id !== undefined) {
    query.set('filter[expense_type_id]', String(params.expense_type_id));
  }
  if (params.date_from) {
    query.set('filter[date_from]', params.date_from);
  }
  if (params.date_to) {
    query.set('filter[date_to]', params.date_to);
  }
  if (params.date_start) {
    query.set('filter[date-start]', params.date_start);
  }
  if (params.date_end) {
    query.set('filter[date-end]', params.date_end);
  }
  if (params.year !== undefined) {
    query.set('filter[year]', String(params.year));
  }
  if (params.month !== undefined) {
    query.set('filter[month]', String(params.month));
  }
  if (params.source) {
    query.set('filter[source]', params.source);
  }
  if (params.island_group) {
    query.set('filter[island_group]', params.island_group);
  }
  if (params.competitor_id !== undefined) {
    query.set('filter[competitor_id]', String(params.competitor_id));
  }
  if (params.google_place_id) {
    query.set('filter[google_place_id]', params.google_place_id);
  }

  const queryString = query.toString();
  return queryString ? `?${queryString}` : '';
}

export async function fetchCompanies(
  params?: ListRequestParams
): Promise<CompaniesListResponse> {
  return requestJson<CompaniesListResponse>(
    `/v1/modules/cfo/companies${buildListQuery(params)}`,
    {},
    'Failed to fetch companies'
  );
}

export async function createCompany(payload: {
  name: string;
  series?: number;
  type?: CompanyType;
}): Promise<{ data: Company }> {
  return requestJson<{ data: Company }>(
    '/v1/modules/cfo/companies',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create company'
  );
}

export async function updateCompany(
  id: number,
  payload: { name: string; series?: number; type?: CompanyType }
): Promise<{ data: Company }> {
  return requestJson<{ data: Company }>(
    `/v1/modules/cfo/companies/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update company'
  );
}

export async function deleteCompany(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cfo/companies/${id}`,
    { method: 'DELETE' },
    'Failed to delete company'
  );
}

export async function fetchCapitalCompanies(
  params?: ListRequestParams
): Promise<CapitalCompaniesListResponse> {
  return requestJson<CapitalCompaniesListResponse>(
    `/v1/modules/cfo/capital-companies${buildListQuery(params)}`,
    {},
    'Failed to fetch capital companies'
  );
}

export async function createCapitalCompany(payload: {
  company_id: number;
  stakeholder_name: string;
  bank_name?: string | null;
  bank_account_number?: string | null;
  capital: number;
}): Promise<{ data: CapitalCompany }> {
  return requestJson<{ data: CapitalCompany }>(
    '/v1/modules/cfo/capital-companies',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create capital company'
  );
}

export async function updateCapitalCompany(
  id: number,
  payload: {
    company_id: number;
    stakeholder_name: string;
    bank_name?: string | null;
    bank_account_number?: string | null;
    capital: number;
  }
): Promise<{ data: CapitalCompany }> {
  return requestJson<{ data: CapitalCompany }>(
    `/v1/modules/cfo/capital-companies/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update capital company'
  );
}

export async function deleteCapitalCompany(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cfo/capital-companies/${id}`,
    { method: 'DELETE' },
    'Failed to delete capital company'
  );
}

export async function fetchCompanyBankAccounts(
  params?: ListRequestParams & { bank_provider?: string }
): Promise<CompanyBankAccountsListResponse> {
  return requestJson<CompanyBankAccountsListResponse>(
    `/v1/modules/cfo/company-bank-accounts${buildListQuery(params)}`,
    {},
    'Failed to fetch company bank accounts'
  );
}

export async function createCompanyBankAccount(
  payload: CompanyBankAccountPayload
): Promise<{ data: CompanyBankAccount }> {
  return requestJson<{ data: CompanyBankAccount }>(
    '/v1/modules/cfo/company-bank-accounts',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create company bank account'
  );
}

export async function updateCompanyBankAccount(
  id: number,
  payload: CompanyBankAccountPayload
): Promise<{ data: CompanyBankAccount }> {
  return requestJson<{ data: CompanyBankAccount }>(
    `/v1/modules/cfo/company-bank-accounts/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update company bank account'
  );
}

export async function deleteCompanyBankAccount(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cfo/company-bank-accounts/${id}`,
    { method: 'DELETE' },
    'Failed to delete company bank account'
  );
}

export async function fetchOutlets(
  params?: ListRequestParams & { is_active?: boolean }
): Promise<OutletsListResponse> {
  return requestJson<OutletsListResponse>(
    `/v1/modules/cfo/outlets${buildListQuery(params)}`,
    {},
    'Failed to fetch outlets'
  );
}

export async function createOutlet(
  payload: OutletPayload
): Promise<{ data: Outlet }> {
  return requestJson<{ data: Outlet }>(
    '/v1/modules/cfo/outlets',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create outlet'
  );
}

export async function updateOutlet(
  id: number,
  payload: OutletPayload
): Promise<{ data: Outlet }> {
  return requestJson<{ data: Outlet }>(
    `/v1/modules/cfo/outlets/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update outlet'
  );
}

export async function deleteOutlet(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cfo/outlets/${id}`,
    { method: 'DELETE' },
    'Failed to delete outlet'
  );
}

export async function fetchCapitalCompanyTransfers(
  params?: ListRequestParams & {
    capital_company_id?: number;
    company_bank_account_id?: number;
    payment_method?: string;
  }
): Promise<CapitalCompanyTransfersListResponse> {
  return requestJson<CapitalCompanyTransfersListResponse>(
    `/v1/modules/cfo/capital-company-transfers${buildListQuery(params)}`,
    {},
    'Failed to fetch capital company transfers'
  );
}

export async function createCapitalCompanyTransfer(
  payload: CapitalCompanyTransferPayload
): Promise<{ data: CapitalCompanyTransfer }> {
  return requestJson<{ data: CapitalCompanyTransfer }>(
    '/v1/modules/cfo/capital-company-transfers',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create capital company transfer'
  );
}

export async function updateCapitalCompanyTransfer(
  id: number,
  payload: CapitalCompanyTransferPayload
): Promise<{ data: CapitalCompanyTransfer }> {
  return requestJson<{ data: CapitalCompanyTransfer }>(
    `/v1/modules/cfo/capital-company-transfers/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update capital company transfer'
  );
}

export async function deleteCapitalCompanyTransfer(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cfo/capital-company-transfers/${id}`,
    { method: 'DELETE' },
    'Failed to delete capital company transfer'
  );
}

export async function fetchExpenseCategories(
  params?: ListRequestParams
): Promise<ExpenseCategoriesListResponse> {
  return requestJson<ExpenseCategoriesListResponse>(
    `/v1/modules/cfo/expense-categories${buildListQuery(params)}`,
    {},
    'Failed to fetch expense categories'
  );
}

export async function createExpenseCategory(payload: {
  company_id: number;
  name: string;
}): Promise<{ data: ExpenseCategory }> {
  return requestJson<{ data: ExpenseCategory }>(
    '/v1/modules/cfo/expense-categories',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create expense category'
  );
}

export async function updateExpenseCategory(
  id: number,
  payload: { company_id: number; name: string }
): Promise<{ data: ExpenseCategory }> {
  return requestJson<{ data: ExpenseCategory }>(
    `/v1/modules/cfo/expense-categories/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update expense category'
  );
}

export async function deleteExpenseCategory(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cfo/expense-categories/${id}`,
    { method: 'DELETE' },
    'Failed to delete expense category'
  );
}

export async function fetchExpenseTypes(
  params?: ListRequestParams
): Promise<ExpenseTypesListResponse> {
  return requestJson<ExpenseTypesListResponse>(
    `/v1/modules/cfo/expense-types${buildListQuery(params)}`,
    {},
    'Failed to fetch expense types'
  );
}

export async function createExpenseType(payload: {
  company_id: number;
  expense_category_id: number;
  name: string;
}): Promise<{ data: ExpenseType }> {
  return requestJson<{ data: ExpenseType }>(
    '/v1/modules/cfo/expense-types',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create expense type'
  );
}

export async function updateExpenseType(
  id: number,
  payload: { company_id: number; expense_category_id: number; name: string }
): Promise<{ data: ExpenseType }> {
  return requestJson<{ data: ExpenseType }>(
    `/v1/modules/cfo/expense-types/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update expense type'
  );
}

export async function deleteExpenseType(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cfo/expense-types/${id}`,
    { method: 'DELETE' },
    'Failed to delete expense type'
  );
}

export async function fetchExpenseItems(
  params?: Partial<ListRequestParams>
): Promise<ExpenseItemsListResponse> {
  return requestJson<ExpenseItemsListResponse>(
    `/v1/modules/cfo/expense-items${buildListQuery(params)}`,
    {},
    'Failed to fetch expense items'
  );
}

export interface ExpenseItemPayload {
  expense_category_id?: number;
  expense_type_id: number;
  company_id: number;
  name: string;
  amount: number;
  purchased_on: string;
  closing_date?: string | null;
  employee_id?: number | null;
  detail?: string | null;
}

export async function createExpenseItem(
  payload: ExpenseItemPayload
): Promise<{ data: ExpenseItem }> {
  return requestJson<{ data: ExpenseItem }>(
    '/v1/modules/cfo/expense-items',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create expense item'
  );
}

export async function updateExpenseItem(
  id: number,
  payload: ExpenseItemPayload
): Promise<{ data: ExpenseItem }> {
  return requestJson<{ data: ExpenseItem }>(
    `/v1/modules/cfo/expense-items/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update expense item'
  );
}

export async function deleteExpenseItem(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cfo/expense-items/${id}`,
    { method: 'DELETE' },
    'Failed to delete expense item'
  );
}

export async function fetchCompanyAssets(
  params?: ListRequestParams
): Promise<CompanyAssetsListResponse> {
  return requestJson<CompanyAssetsListResponse>(
    `/v1/modules/cfo/company-assets${buildListQuery(params)}`,
    {},
    'Failed to fetch company assets'
  );
}

export interface CompanyAssetPayload {
  company_id: number;
  asset_date: string;
  name: string;
  amount: number;
  price_per_unit: number;
}

export async function createCompanyAsset(
  payload: CompanyAssetPayload
): Promise<{ data: CompanyAsset }> {
  return requestJson<{ data: CompanyAsset }>(
    '/v1/modules/cfo/company-assets',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create company asset'
  );
}

export async function updateCompanyAsset(
  id: number,
  payload: CompanyAssetPayload
): Promise<{ data: CompanyAsset }> {
  return requestJson<{ data: CompanyAsset }>(
    `/v1/modules/cfo/company-assets/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update company asset'
  );
}

export async function deleteCompanyAsset(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cfo/company-assets/${id}`,
    { method: 'DELETE' },
    'Failed to delete company asset'
  );
}

export async function login(payload: {
  email: string;
  password: string;
  device_name?: string;
}): Promise<LoginResponse> {
  return requestJson<LoginResponse>(
    '/v1/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Login gagal'
  );
}

export async function logout(): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    '/v1/auth/logout',
    { method: 'POST' },
    'Logout gagal'
  );
}

export async function fetchCurrentUser(): Promise<{ data: AuthUser }> {
  return requestJson<{ data: AuthUser }>('/v1/auth/me', {}, 'Gagal memuat sesi');
}

export async function fetchActiveCompany(): Promise<{ data: Company | null }> {
  return requestJson<{ data: Company | null }>(
    '/v1/active-company',
    {},
    'Failed to fetch active company'
  );
}

export async function syncActiveCompany(
  companyId: number | null
): Promise<{ data: Company | null }> {
  return requestJson<{ data: Company | null }>(
    '/v1/active-company',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ company_id: companyId }),
    },
    'Failed to update active company'
  );
}

export async function fetchChoEnums(): Promise<{ data: ChoEnums }> {
  return requestJson<{ data: ChoEnums }>(
    '/v1/modules/cho/enums',
    {},
    'Failed to fetch CHO enums'
  );
}

export async function fetchEmployeePositions(
  params?: ListRequestParams
): Promise<EmployeePositionsListResponse> {
  return requestJson<EmployeePositionsListResponse>(
    `/v1/modules/cho/employee-positions${buildListQuery(params)}`,
    {},
    'Failed to fetch employee positions'
  );
}

export async function createEmployeePosition(
  payload: EmployeePositionPayload
): Promise<{ data: EmployeePosition }> {
  return requestJson<{ data: EmployeePosition }>(
    '/v1/modules/cho/employee-positions',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create employee position'
  );
}

export async function updateEmployeePosition(
  id: number,
  payload: EmployeePositionPayload
): Promise<{ data: EmployeePosition }> {
  return requestJson<{ data: EmployeePosition }>(
    `/v1/modules/cho/employee-positions/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update employee position'
  );
}

export async function deleteEmployeePosition(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cho/employee-positions/${id}`,
    { method: 'DELETE' },
    'Failed to delete employee position'
  );
}

export async function fetchEmploymentStatuses(
  params?: ListRequestParams
): Promise<EmploymentStatusesListResponse> {
  return requestJson<EmploymentStatusesListResponse>(
    `/v1/modules/cho/employment-statuses${buildListQuery(params)}`,
    {},
    'Failed to fetch employment statuses'
  );
}

export async function createEmploymentStatus(
  payload: EmploymentStatusPayload
): Promise<{ data: EmploymentStatus }> {
  return requestJson<{ data: EmploymentStatus }>(
    '/v1/modules/cho/employment-statuses',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create employment status'
  );
}

export async function updateEmploymentStatus(
  id: number,
  payload: EmploymentStatusPayload
): Promise<{ data: EmploymentStatus }> {
  return requestJson<{ data: EmploymentStatus }>(
    `/v1/modules/cho/employment-statuses/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update employment status'
  );
}

export async function deleteEmploymentStatus(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cho/employment-statuses/${id}`,
    { method: 'DELETE' },
    'Failed to delete employment status'
  );
}

export async function fetchPayrollGrades(
  params?: ListRequestParams
): Promise<PayrollGradesListResponse> {
  return requestJson<PayrollGradesListResponse>(
    `/v1/modules/cho/payroll-grades${buildListQuery(params)}`,
    {},
    'Failed to fetch payroll grades'
  );
}

export async function createPayrollGrade(
  payload: PayrollGradePayload
): Promise<{ data: PayrollGrade }> {
  return requestJson<{ data: PayrollGrade }>(
    '/v1/modules/cho/payroll-grades',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create payroll grade'
  );
}

export async function updatePayrollGrade(
  id: number,
  payload: PayrollGradePayload
): Promise<{ data: PayrollGrade }> {
  return requestJson<{ data: PayrollGrade }>(
    `/v1/modules/cho/payroll-grades/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update payroll grade'
  );
}

export async function deletePayrollGrade(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cho/payroll-grades/${id}`,
    { method: 'DELETE' },
    'Failed to delete payroll grade'
  );
}

export async function fetchTaxStatuses(
  params?: ListRequestParams
): Promise<TaxStatusesListResponse> {
  return requestJson<TaxStatusesListResponse>(
    `/v1/modules/cho/tax-statuses${buildListQuery(params)}`,
    {},
    'Failed to fetch tax statuses'
  );
}

export async function createTaxStatus(
  payload: TaxStatusPayload
): Promise<{ data: TaxStatus }> {
  return requestJson<{ data: TaxStatus }>(
    '/v1/modules/cho/tax-statuses',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create tax status'
  );
}

export async function updateTaxStatus(
  id: number,
  payload: TaxStatusPayload
): Promise<{ data: TaxStatus }> {
  return requestJson<{ data: TaxStatus }>(
    `/v1/modules/cho/tax-statuses/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update tax status'
  );
}

export async function deleteTaxStatus(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cho/tax-statuses/${id}`,
    { method: 'DELETE' },
    'Failed to delete tax status'
  );
}

export async function fetchEmployees(
  params?: ListRequestParams
): Promise<EmployeesListResponse> {
  return requestJson<EmployeesListResponse>(
    `/v1/modules/cho/employees${buildListQuery(params)}`,
    {},
    'Failed to fetch employees'
  );
}

export async function fetchActiveCompanyEmployees(): Promise<EmployeesListResponse> {
  return requestJson<EmployeesListResponse>(
    '/v1/modules/cho/employees?active_company=1',
    {},
    'Failed to fetch active company employees'
  );
}

export async function createEmployee(
  payload: EmployeePayload
): Promise<{ data: Employee }> {
  return requestJson<{ data: Employee }>(
    '/v1/modules/cho/employees',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create employee'
  );
}

export async function updateEmployee(
  id: number,
  payload: EmployeePayload
): Promise<{ data: Employee }> {
  return requestJson<{ data: Employee }>(
    `/v1/modules/cho/employees/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update employee'
  );
}

export async function deleteEmployee(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cho/employees/${id}`,
    { method: 'DELETE' },
    'Failed to delete employee'
  );
}

export async function uploadEmployeeDocument(
  file: File,
  documentType?: string
): Promise<UploadedDocumentResponse> {
  const formData = new FormData();
  formData.append('document', file);
  if (documentType) {
    formData.append('document_type', documentType);
  }

  return requestJson<UploadedDocumentResponse>(
    '/v1/modules/cho/employees/upload-document',
    {
      method: 'POST',
      body: formData,
    },
    'Failed to upload employee document'
  );
}

export async function fetchEmployeeShifts(
  params?: ListRequestParams
): Promise<EmployeeShiftsListResponse> {
  return requestJson<EmployeeShiftsListResponse>(
    `/v1/modules/hr/employee-shifts${buildListQuery(params)}`,
    {},
    'Failed to fetch employee shifts'
  );
}

export async function createEmployeeShift(
  payload: EmployeeShiftPayload
): Promise<{ data: EmployeeShift }> {
  return requestJson<{ data: EmployeeShift }>(
    '/v1/modules/hr/employee-shifts',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create employee shift'
  );
}

export async function updateEmployeeShift(
  id: number,
  payload: EmployeeShiftPayload
): Promise<{ data: EmployeeShift }> {
  return requestJson<{ data: EmployeeShift }>(
    `/v1/modules/hr/employee-shifts/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update employee shift'
  );
}

export async function deleteEmployeeShift(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/hr/employee-shifts/${id}`,
    { method: 'DELETE' },
    'Failed to delete employee shift'
  );
}

export async function fetchEmployeeShiftAssignments(
  params?: ListRequestParams
): Promise<EmployeeShiftAssignmentsListResponse> {
  return requestJson<EmployeeShiftAssignmentsListResponse>(
    `/v1/modules/hr/employee-shift-assignments${buildListQuery(params)}`,
    {},
    'Failed to fetch employee shift assignments'
  );
}

export async function createEmployeeShiftAssignment(
  payload: EmployeeShiftAssignmentPayload
): Promise<{ data: EmployeeShiftAssignment }> {
  return requestJson<{ data: EmployeeShiftAssignment }>(
    '/v1/modules/hr/employee-shift-assignments',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create employee shift assignment'
  );
}

export async function updateEmployeeShiftAssignment(
  id: number,
  payload: EmployeeShiftAssignmentPayload
): Promise<{ data: EmployeeShiftAssignment }> {
  return requestJson<{ data: EmployeeShiftAssignment }>(
    `/v1/modules/hr/employee-shift-assignments/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update employee shift assignment'
  );
}

export async function deleteEmployeeShiftAssignment(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/hr/employee-shift-assignments/${id}`,
    { method: 'DELETE' },
    'Failed to delete employee shift assignment'
  );
}

export async function fetchEmployeeTeams(
  params?: ListRequestParams
): Promise<EmployeeTeamsListResponse> {
  return requestJson<EmployeeTeamsListResponse>(
    `/v1/modules/cho/employee-teams${buildListQuery(params)}`,
    {},
    'Failed to fetch employee teams'
  );
}

export async function createEmployeeTeam(
  payload: EmployeeTeamPayload
): Promise<{ data: EmployeeTeam }> {
  return requestJson<{ data: EmployeeTeam }>(
    '/v1/modules/cho/employee-teams',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create employee team'
  );
}

export async function updateEmployeeTeam(
  id: number,
  payload: Partial<EmployeeTeamPayload>
): Promise<{ data: EmployeeTeam }> {
  return requestJson<{ data: EmployeeTeam }>(
    `/v1/modules/cho/employee-teams/${id}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update employee team'
  );
}

export async function deleteEmployeeTeam(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cho/employee-teams/${id}`,
    { method: 'DELETE' },
    'Failed to delete employee team'
  );
}

export async function fetchEmployeeTeamAssignments(
  params?: ListRequestParams
): Promise<EmployeeTeamAssignmentsListResponse> {
  return requestJson<EmployeeTeamAssignmentsListResponse>(
    `/v1/modules/cho/employee-team-assignments${buildListQuery(params)}`,
    {},
    'Failed to fetch employee team assignments'
  );
}

export async function createEmployeeTeamAssignment(
  payload: EmployeeTeamAssignmentPayload
): Promise<{ data: EmployeeTeamAssignment }> {
  return requestJson<{ data: EmployeeTeamAssignment }>(
    '/v1/modules/cho/employee-team-assignments',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create employee team assignment'
  );
}

export async function updateEmployeeTeamAssignment(
  id: number,
  payload: Partial<EmployeeTeamAssignmentPayload>
): Promise<{ data: EmployeeTeamAssignment }> {
  return requestJson<{ data: EmployeeTeamAssignment }>(
    `/v1/modules/cho/employee-team-assignments/${id}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update employee team assignment'
  );
}

export async function deleteEmployeeTeamAssignment(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cho/employee-team-assignments/${id}`,
    { method: 'DELETE' },
    'Failed to delete employee team assignment'
  );
}

export async function fetchHolidays(
  params?: ListRequestParams
): Promise<HolidaysListResponse> {
  return requestJson<HolidaysListResponse>(
    `/v1/modules/hr/holidays${buildListQuery(params)}`,
    {},
    'Failed to fetch holidays'
  );
}

export async function createHoliday(
  payload: HolidayPayload
): Promise<{ data: Holiday }> {
  return requestJson<{ data: Holiday }>(
    '/v1/modules/hr/holidays',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create holiday'
  );
}

export async function updateHoliday(
  id: number,
  payload: HolidayPayload
): Promise<{ data: Holiday }> {
  return requestJson<{ data: Holiday }>(
    `/v1/modules/hr/holidays/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update holiday'
  );
}

export async function deleteHoliday(id: number): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/hr/holidays/${id}`,
    { method: 'DELETE' },
    'Failed to delete holiday'
  );
}

export async function syncHolidays(
  payload: SyncHolidaysPayload
): Promise<SyncHolidaysResponse> {
  return requestJson<SyncHolidaysResponse>(
    '/v1/modules/hr/holidays/sync',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to sync holidays'
  );
}

export async function fetchEmployeeAttendances(
  params?: ListRequestParams
): Promise<EmployeeAttendancesListResponse> {
  return requestJson<EmployeeAttendancesListResponse>(
    `/v1/modules/hr/employee-attendances${buildListQuery(params)}`,
    {},
    'Failed to fetch employee attendances'
  );
}

export async function createEmployeeAttendance(
  payload: EmployeeAttendancePayload
): Promise<{ data: EmployeeAttendance }> {
  return requestJson<{ data: EmployeeAttendance }>(
    '/v1/modules/hr/employee-attendances',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create employee attendance'
  );
}

export async function scanEmployeeAttendance(
  payload: ScanEmployeeAttendancePayload
): Promise<ScanEmployeeAttendanceResponse> {
  return requestJson<ScanEmployeeAttendanceResponse>(
    '/v1/modules/hr/employee-attendances/scan',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to scan employee attendance'
  );
}

export async function updateEmployeeAttendance(
  id: number,
  payload: EmployeeAttendancePayload
): Promise<{ data: EmployeeAttendance }> {
  return requestJson<{ data: EmployeeAttendance }>(
    `/v1/modules/hr/employee-attendances/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update employee attendance'
  );
}

export async function deleteEmployeeAttendance(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/hr/employee-attendances/${id}`,
    { method: 'DELETE' },
    'Failed to delete employee attendance'
  );
}

export async function fetchPayrollWorkspace(
  companyId: number,
  period: string
): Promise<{ data: PayrollWorkspaceData }> {
  const params = new URLSearchParams({
    company_id: String(companyId),
    period,
  });
  return requestJson<{ data: PayrollWorkspaceData }>(
    `/v1/modules/cho/payroll/workspace?${params.toString()}`,
    {},
    'Failed to fetch payroll workspace'
  );
}

export async function saveEmployeePayrollRow(
  payload: SaveEmployeePayrollPayload
): Promise<{ data: PayrollItem }> {
  return requestJson<{ data: PayrollItem }>(
    '/v1/modules/cho/payroll/save-row',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to save payroll row'
  );
}

export async function finalizeEmployeePayrollRow(
  payload: SaveEmployeePayrollPayload
): Promise<{ data: PayrollItem }> {
  return requestJson<{ data: PayrollItem }>(
    '/v1/modules/cho/payroll/finalize-row',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to finalize payroll row'
  );
}

export async function fetchCpoEnums(): Promise<{ data: CpoEnums }> {
  return requestJson<{ data: CpoEnums }>(
    '/v1/modules/cpo/enums',
    {},
    'Failed to fetch CPO enums'
  );
}

export async function fetchItems(
  params?: ListRequestParams
): Promise<ItemsListResponse> {
  return requestJson<ItemsListResponse>(
    `/v1/modules/cpo/items${buildListQuery(params)}`,
    {},
    'Failed to fetch items'
  );
}

export async function createItem(
  payload: ItemPayload
): Promise<{ data: Item }> {
  return requestJson<{ data: Item }>(
    '/v1/modules/cpo/items',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create item'
  );
}

export async function updateItem(
  id: number,
  payload: ItemPayload
): Promise<{ data: Item }> {
  return requestJson<{ data: Item }>(
    `/v1/modules/cpo/items/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update item'
  );
}

export async function deleteItem(id: number): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cpo/items/${id}`,
    { method: 'DELETE' },
    'Failed to delete item'
  );
}

export async function fetchPackets(
  params?: ListRequestParams
): Promise<PacketsListResponse> {
  return requestJson<PacketsListResponse>(
    `/v1/modules/cpo/packets${buildListQuery(params)}`,
    {},
    'Failed to fetch packets'
  );
}

export async function createPacket(
  payload: PacketPayload
): Promise<{ data: Packet }> {
  return requestJson<{ data: Packet }>(
    '/v1/modules/cpo/packets',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create packet'
  );
}

export async function updatePacket(
  id: number,
  payload: PacketPayload
): Promise<{ data: Packet }> {
  return requestJson<{ data: Packet }>(
    `/v1/modules/cpo/packets/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update packet'
  );
}

export async function deletePacket(id: number): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cpo/packets/${id}`,
    { method: 'DELETE' },
    'Failed to delete packet'
  );
}

export async function fetchItemPackets(
  params?: ListRequestParams
): Promise<ItemPacketsListResponse> {
  return requestJson<ItemPacketsListResponse>(
    `/v1/modules/cpo/item-packets${buildListQuery(params)}`,
    {},
    'Failed to fetch item packets'
  );
}

export async function createItemPacket(
  payload: ItemPacketPayload
): Promise<{ data: ItemPacket }> {
  return requestJson<{ data: ItemPacket }>(
    '/v1/modules/cpo/item-packets',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create item packet'
  );
}

export async function updateItemPacket(
  id: number,
  payload: ItemPacketPayload
): Promise<{ data: ItemPacket }> {
  return requestJson<{ data: ItemPacket }>(
    `/v1/modules/cpo/item-packets/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update item packet'
  );
}

export async function deleteItemPacket(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cpo/item-packets/${id}`,
    { method: 'DELETE' },
    'Failed to delete item packet'
  );
}

export async function fetchPacketVendors(
  params?: ListRequestParams
): Promise<PacketVendorsListResponse> {
  return requestJson<PacketVendorsListResponse>(
    `/v1/modules/cpo/packet-vendors${buildListQuery(params)}`,
    {},
    'Failed to fetch packet vendors'
  );
}

export async function createPacketVendor(
  payload: PacketVendorPayload
): Promise<{ data: PacketVendor }> {
  return requestJson<{ data: PacketVendor }>(
    '/v1/modules/cpo/packet-vendors',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create packet vendor'
  );
}

export async function updatePacketVendor(
  id: number,
  payload: PacketVendorPayload
): Promise<{ data: PacketVendor }> {
  return requestJson<{ data: PacketVendor }>(
    `/v1/modules/cpo/packet-vendors/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update packet vendor'
  );
}

export async function deletePacketVendor(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cpo/packet-vendors/${id}`,
    { method: 'DELETE' },
    'Failed to delete packet vendor'
  );
}

export async function fetchPacketCategories(): Promise<PacketCategoriesListResponse> {
  return requestJson<PacketCategoriesListResponse>(
    '/v1/modules/cpo/packet-categories',
    {},
    'Failed to fetch packet categories'
  );
}

export async function createPacketCategory(
  payload: PacketCategoryPayload
): Promise<{ data: PacketCategory }> {
  return requestJson<{ data: PacketCategory }>(
    '/v1/modules/cpo/packet-categories',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create packet category'
  );
}

export async function updatePacketCategory(
  id: number,
  payload: PacketCategoryPayload
): Promise<{ data: PacketCategory }> {
  return requestJson<{ data: PacketCategory }>(
    `/v1/modules/cpo/packet-categories/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update packet category'
  );
}

export async function deletePacketCategory(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cpo/packet-categories/${id}`,
    { method: 'DELETE' },
    'Failed to delete packet category'
  );
}

export async function fetchDefaultPackages(
  params?: ListRequestParams
): Promise<DefaultPackagesListResponse> {
  return requestJson<DefaultPackagesListResponse>(
    `/v1/modules/cpo/default-packages${buildListQuery(params)}`,
    params?.company_owner_id !== undefined
      ? {
          headers: {
            'X-Active-Company-Id': String(params.company_owner_id),
          },
        }
      : {},
    'Failed to fetch default packages'
  );
}

export async function createDefaultPackage(
  payload: DefaultPackagePayload
): Promise<{ data: DefaultPackage }> {
  return requestJson<{ data: DefaultPackage }>(
    '/v1/modules/cpo/default-packages',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create default package'
  );
}

export async function createDefaultPackageWizard(
  payload: DefaultPackageWizardPayload
): Promise<{ data: DefaultPackage }> {
  return requestJson<{ data: DefaultPackage }>(
    '/v1/modules/cpo/default-packages/wizard',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to save default package wizard'
  );
}

export async function updateDefaultPackageWizard(
  id: number,
  payload: DefaultPackageWizardPayload
): Promise<{ data: DefaultPackage }> {
  return requestJson<{ data: DefaultPackage }>(
    `/v1/modules/cpo/default-packages/${id}/wizard`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update default package wizard'
  );
}

export async function updateDefaultPackage(
  id: number,
  payload: DefaultPackagePayload
): Promise<{ data: DefaultPackage }> {
  return requestJson<{ data: DefaultPackage }>(
    `/v1/modules/cpo/default-packages/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update default package'
  );
}

export async function deleteDefaultPackage(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cpo/default-packages/${id}`,
    { method: 'DELETE' },
    'Failed to delete default package'
  );
}

export async function fetchIngredients(): Promise<IngredientsListResponse> {
  return requestJson<IngredientsListResponse>(
    '/v1/modules/cpo/ingredients',
    {},
    'Failed to fetch ingredients'
  );
}

export async function createIngredient(
  payload: IngredientPayload
): Promise<{ data: Ingredient }> {
  return requestJson<{ data: Ingredient }>(
    '/v1/modules/cpo/ingredients',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create ingredient'
  );
}

export async function updateIngredient(
  id: number,
  payload: IngredientPayload
): Promise<{ data: Ingredient }> {
  return requestJson<{ data: Ingredient }>(
    `/v1/modules/cpo/ingredients/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update ingredient'
  );
}

export async function deleteIngredient(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cpo/ingredients/${id}`,
    { method: 'DELETE' },
    'Failed to delete ingredient'
  );
}

export async function fetchExpeditions(
  params?: ListRequestParams
): Promise<ExpeditionsListResponse> {
  return requestJson<ExpeditionsListResponse>(
    `/v1/modules/cmo/expeditions${buildListQuery(params)}`,
    {},
    'Failed to fetch expeditions'
  );
}

export async function createExpedition(
  payload: ExpeditionPayload
): Promise<{ data: Expedition }> {
  return requestJson<{ data: Expedition }>(
    '/v1/modules/cmo/expeditions',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create expedition'
  );
}

export async function updateExpedition(
  id: number,
  payload: ExpeditionPayload
): Promise<{ data: Expedition }> {
  return requestJson<{ data: Expedition }>(
    `/v1/modules/cmo/expeditions/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update expedition'
  );
}

export async function deleteExpedition(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cmo/expeditions/${id}`,
    { method: 'DELETE' },
    'Failed to delete expedition'
  );
}

export async function fetchBrands(
  params?: ListRequestParams
): Promise<BrandsListResponse> {
  return requestJson<BrandsListResponse>(
    `/v1/modules/cmo/brands${buildListQuery(params)}`,
    {},
    'Failed to fetch brands'
  );
}

export async function createBrand(
  payload: BrandPayload
): Promise<{ data: Brand }> {
  return requestJson<{ data: Brand }>(
    '/v1/modules/cmo/brands',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create brand'
  );
}

export async function updateBrand(
  id: number,
  payload: BrandPayload
): Promise<{ data: Brand }> {
  return requestJson<{ data: Brand }>(
    `/v1/modules/cmo/brands/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update brand'
  );
}

export async function deleteBrand(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cmo/brands/${id}`,
    { method: 'DELETE' },
    'Failed to delete brand'
  );
}

export async function fetchCompetitors(
  params?: ListRequestParams
): Promise<CompetitorsListResponse> {
  return requestJson<CompetitorsListResponse>(
    `/v1/modules/cmo/competitors${buildListQuery(params)}`,
    {},
    'Failed to fetch competitors'
  );
}

export async function createCompetitor(
  payload: CompetitorPayload
): Promise<{ data: Competitor }> {
  return requestJson<{ data: Competitor }>(
    '/v1/modules/cmo/competitors',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create competitor'
  );
}

export async function updateCompetitor(
  id: number,
  payload: CompetitorPayload
): Promise<{ data: Competitor }> {
  return requestJson<{ data: Competitor }>(
    `/v1/modules/cmo/competitors/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update competitor'
  );
}

export async function deleteCompetitor(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cmo/competitors/${id}`,
    { method: 'DELETE' },
    'Failed to delete competitor'
  );
}

export async function fetchCompetitorPlaces(
  params?: ListRequestParams & {
    competitor_id?: number;
    google_place_id?: string;
  }
): Promise<CompetitorPlacesListResponse> {
  return requestJson<CompetitorPlacesListResponse>(
    `/v1/modules/cmo/competitor-places${buildListQuery(params)}`,
    {},
    'Failed to fetch competitor places'
  );
}

export async function deleteCompetitorPlace(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cmo/competitor-places/${id}`,
    { method: 'DELETE' },
    'Failed to delete competitor place'
  );
}

export async function syncCompetitorPlaces(
  payload: SyncCompetitorPlacesPayload
): Promise<SyncCompetitorPlacesResponse> {
  return requestJson<SyncCompetitorPlacesResponse>(
    '/v1/modules/cmo/competitor-places/sync',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to sync competitor places'
  );
}

export async function fetchExpeditionDeliveryFees(
  params?: ListRequestParams & {
    expedition_id?: number;
    provinsi_id?: number;
    kabupaten_kota_id?: number;
    weight?: number;
  }
): Promise<ExpeditionDeliveryFeesListResponse> {
  const baseQuery = buildListQuery(params);
  const query = new URLSearchParams(
    baseQuery.startsWith('?') ? baseQuery.slice(1) : baseQuery
  );
  if (params?.expedition_id !== undefined) {
    query.set('filter[expedition_id]', String(params.expedition_id));
  }
  if (params?.provinsi_id !== undefined) {
    query.set('filter[provinsi_id]', String(params.provinsi_id));
  }
  if (params?.kabupaten_kota_id !== undefined) {
    query.set('filter[kabupaten_kota_id]', String(params.kabupaten_kota_id));
  }
  if (params?.weight !== undefined) {
    query.set('filter[weight]', String(params.weight));
  }
  const qs = query.toString() ? `?${query.toString()}` : '';
  return requestJson<ExpeditionDeliveryFeesListResponse>(
    `/v1/modules/cmo/expedition-delivery-fees${qs}`,
    {},
    'Failed to fetch expedition delivery fees'
  );
}

export async function fetchExpeditionDeliveryQuotes(
  params: ExpeditionDeliveryQuoteParams
): Promise<{ data: ExpeditionDeliveryQuote[] }> {
  const searchParams = new URLSearchParams();
  searchParams.set('provinsi_id', String(params.provinsi_id));
  if (params.kabupaten_kota_id != null) {
    searchParams.set('kabupaten_kota_id', String(params.kabupaten_kota_id));
  }
  if (params.default_package_id != null) {
    searchParams.set('default_package_id', String(params.default_package_id));
  }
  if (params.weight != null) {
    searchParams.set('weight', String(params.weight));
  }
  if (params.company_owner_id != null) {
    searchParams.set('company_owner_id', String(params.company_owner_id));
  }
  return requestJson<{ data: ExpeditionDeliveryQuote[] }>(
    `/v1/modules/cmo/expedition-delivery-fees/quote?${searchParams.toString()}`,
    {},
    'Failed to fetch expedition delivery quotes'
  );
}

export async function createExpeditionDeliveryFee(
  payload: ExpeditionDeliveryFeePayload
): Promise<{ data: ExpeditionDeliveryFee }> {
  return requestJson<{ data: ExpeditionDeliveryFee }>(
    '/v1/modules/cmo/expedition-delivery-fees',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create expedition delivery fee'
  );
}

export async function updateExpeditionDeliveryFee(
  id: number,
  payload: Partial<ExpeditionDeliveryFeePayload>
): Promise<{ data: ExpeditionDeliveryFee }> {
  return requestJson<{ data: ExpeditionDeliveryFee }>(
    `/v1/modules/cmo/expedition-delivery-fees/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update expedition delivery fee'
  );
}

export async function deleteExpeditionDeliveryFee(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cmo/expedition-delivery-fees/${id}`,
    { method: 'DELETE' },
    'Failed to delete expedition delivery fee'
  );
}

export async function fetchCmoEnums(): Promise<{ data: CmoEnums }> {
  return requestJson<{ data: CmoEnums }>(
    '/v1/modules/cmo/enums',
    {},
    'Failed to fetch CMO enums'
  );
}

export async function fetchWilayahEnums(): Promise<{ data: WilayahEnums }> {
  return requestJson<{ data: WilayahEnums }>(
    '/v1/wilayah/enums',
    {},
    'Failed to fetch wilayah enums'
  );
}

export async function fetchProvinsi(
  params?: ListRequestParams
): Promise<WilayahListResponse<Provinsi>> {
  return requestJson<WilayahListResponse<Provinsi>>(
    `/v1/wilayah/provinsi${buildListQuery(params)}`,
    {},
    'Failed to fetch provinsi'
  );
}

export async function fetchKabupatenKotas(params: {
  provinsi_id?: number;
  search?: string;
  page?: number;
  per_page?: number;
  sort?: string;
}): Promise<WilayahListResponse<KabupatenKota>> {
  const query = new URLSearchParams();
  if (params.page !== undefined) {
    query.set('page', String(params.page));
  }
  if (params.per_page !== undefined) {
    query.set('per_page', String(params.per_page));
  }
  if (params.provinsi_id !== undefined) {
    query.set('filter[provinsi_id]', String(params.provinsi_id));
  }
  if (params.search?.trim()) {
    query.set('filter[search]', params.search.trim());
  }
  if (params.sort) {
    query.set('sort', params.sort);
  }
  const qs = query.toString();
  return requestJson<WilayahListResponse<KabupatenKota>>(
    `/v1/wilayah/kabupaten-kotas${qs ? `?${qs}` : ''}`,
    {},
    'Failed to fetch kabupaten/kota'
  );
}

export async function fetchKecamatans(params: {
  kabupaten_kota_id?: number;
  provinsi_id?: number;
  search?: string;
  page?: number;
  per_page?: number;
  sort?: string;
}): Promise<WilayahListResponse<Kecamatan>> {
  const query = new URLSearchParams();
  if (params.page !== undefined) {
    query.set('page', String(params.page));
  }
  if (params.per_page !== undefined) {
    query.set('per_page', String(params.per_page));
  }
  if (params.kabupaten_kota_id !== undefined) {
    query.set('filter[kabupaten_kota_id]', String(params.kabupaten_kota_id));
  }
  if (params.provinsi_id !== undefined) {
    query.set('filter[provinsi_id]', String(params.provinsi_id));
  }
  if (params.search?.trim()) {
    query.set('filter[search]', params.search.trim());
  }
  if (params.sort) {
    query.set('sort', params.sort);
  }
  const qs = query.toString();
  return requestJson<WilayahListResponse<Kecamatan>>(
    `/v1/wilayah/kecamatans${qs ? `?${qs}` : ''}`,
    {},
    'Failed to fetch kecamatan'
  );
}

export async function fetchKelurahans(params: {
  kecamatan_id?: number;
  search?: string;
  page?: number;
  per_page?: number;
  sort?: string;
}): Promise<WilayahListResponse<Kelurahan>> {
  const query = new URLSearchParams();
  if (params.page !== undefined) {
    query.set('page', String(params.page));
  }
  if (params.per_page !== undefined) {
    query.set('per_page', String(params.per_page));
  }
  if (params.kecamatan_id !== undefined) {
    query.set('filter[kecamatan_id]', String(params.kecamatan_id));
  }
  if (params.search?.trim()) {
    query.set('filter[search]', params.search.trim());
  }
  if (params.sort) {
    query.set('sort', params.sort);
  }
  const qs = query.toString();
  return requestJson<WilayahListResponse<Kelurahan>>(
    `/v1/wilayah/kelurahans${qs ? `?${qs}` : ''}`,
    {},
    'Failed to fetch kelurahan'
  );
}

export async function fetchWilayahBoundary(params: {
  level: WilayahLevel;
  code: string;
}): Promise<{ data: WilayahBoundaryPayload }> {
  const query = new URLSearchParams({
    level: params.level,
    code: params.code,
  });
  return requestJson<{ data: WilayahBoundaryPayload }>(
    `/v1/wilayah/boundary?${query.toString()}`,
    {},
    'Failed to fetch wilayah boundary'
  );
}

export async function fetchWilayahBoundaries(params: {
  level: WilayahLevel;
  parent_code?: string;
}): Promise<{ data: WilayahBoundaryCollectionPayload }> {
  const query = new URLSearchParams({
    level: params.level,
  });
  if (params.parent_code) {
    query.set('parent_code', params.parent_code);
  }
  return requestJson<{ data: WilayahBoundaryCollectionPayload }>(
    `/v1/wilayah/boundaries?${query.toString()}`,
    {},
    'Failed to fetch wilayah boundaries'
  );
}

export async function fetchPaymentPackets(
  params?: PaymentPacketListParams
): Promise<PaymentPacketsListResponse> {
  const query = new URLSearchParams();
  if (params?.page !== undefined) {
    query.set('page', String(params.page));
  }
  if (params?.per_page !== undefined) {
    query.set('per_page', String(params.per_page));
  }
  if (params?.search?.trim()) {
    query.set('filter[search]', params.search.trim());
  }
  if (params?.sort) {
    query.set('sort', params.sort);
  }
  if (params?.company_owner_id !== undefined) {
    query.set('filter[company_owner_id]', String(params.company_owner_id));
  }
  if (params?.brand_name?.trim()) {
    query.set('filter[brand_name]', params.brand_name.trim());
  }
  if (params?.payment_type?.trim()) {
    query.set('filter[payment_type]', params.payment_type.trim());
  }
  if (params?.is_reorder !== undefined) {
    query.set('filter[is_reorder]', params.is_reorder ? '1' : '0');
  }
  if (params?.include?.trim()) {
    query.set('include', params.include.trim());
  }
  const qs = query.toString();

  return requestJson<PaymentPacketsListResponse>(
    `/v1/modules/cmo/payment-packets${qs ? `?${qs}` : ''}`,
    params?.company_owner_id !== undefined
      ? { headers: { 'X-Active-Company-Id': String(params.company_owner_id) } }
      : {},
    'Failed to fetch payment packets'
  );
}

export async function fetchPaymentPacket(
  id: number
): Promise<{ data: PaymentPacket }> {
  return requestJson<{ data: PaymentPacket }>(
    `/v1/modules/cmo/payment-packets/${id}`,
    {},
    'Failed to fetch payment packet detail'
  );
}

export async function createPaymentPacket(
  payload: PaymentPacketPayload
): Promise<{ data: PaymentPacket }> {
  return requestJson<{ data: PaymentPacket }>(
    '/v1/modules/cmo/payment-packets',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create payment packet'
  );
}

export async function updatePaymentPacket(
  id: number,
  payload: PaymentPacketPayload
): Promise<{ data: PaymentPacket }> {
  return requestJson<{ data: PaymentPacket }>(
    `/v1/modules/cmo/payment-packets/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update payment packet'
  );
}

export async function patchPaymentPacket(
  id: number,
  payload: Partial<PaymentPacketPayload>
): Promise<{ data: PaymentPacket }> {
  return requestJson<{ data: PaymentPacket }>(
    `/v1/modules/cmo/payment-packets/${id}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update payment packet'
  );
}

export async function deletePaymentPacket(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cmo/payment-packets/${id}`,
    { method: 'DELETE' },
    'Failed to delete payment packet'
  );
}

export async function fetchMitras(
  params?: MitraListParams
): Promise<MitrasListResponse> {
  const query = new URLSearchParams();
  if (params?.page !== undefined) {
    query.set('page', String(params.page));
  }
  if (params?.per_page !== undefined) {
    query.set('per_page', String(params.per_page));
  }
  if (params?.search?.trim()) {
    query.set('filter[search]', params.search.trim());
  }
  if (params?.sort) {
    query.set('sort', params.sort);
  }
  if (params?.company_owner_id !== undefined) {
    query.set('filter[company_owner_id]', String(params.company_owner_id));
  }
  if (params?.payment_packet_id !== undefined) {
    query.set('filter[payment_packet_id]', String(params.payment_packet_id));
  }
  if (params?.brand_name?.trim()) {
    query.set('filter[brand_name]', params.brand_name.trim());
  }
  if (params?.payment_type?.trim()) {
    query.set('filter[payment_type]', params.payment_type.trim());
  }
  if (params?.include?.trim()) {
    query.set('include', params.include.trim());
  }
  const qs = query.toString();

  return requestJson<MitrasListResponse>(
    `/v1/modules/cmo/mitras${qs ? `?${qs}` : ''}`,
    params?.company_owner_id !== undefined
      ? { headers: { 'X-Active-Company-Id': String(params.company_owner_id) } }
      : {},
    'Failed to fetch mitras'
  );
}

export async function fetchMitra(id: number): Promise<{ data: Mitra }> {
  return requestJson<{ data: Mitra }>(
    `/v1/modules/cmo/mitras/${id}`,
    {},
    'Failed to fetch mitra detail'
  );
}

export async function createMitra(
  payload: MitraPayload
): Promise<{ data: Mitra }> {
  return requestJson<{ data: Mitra }>(
    '/v1/modules/cmo/mitras',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create mitra'
  );
}

export async function updateMitra(
  id: number,
  payload: MitraPayload
): Promise<{ data: Mitra }> {
  return requestJson<{ data: Mitra }>(
    `/v1/modules/cmo/mitras/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update mitra'
  );
}

export async function patchMitra(
  id: number,
  payload: Partial<MitraPayload>
): Promise<{ data: Mitra }> {
  return requestJson<{ data: Mitra }>(
    `/v1/modules/cmo/mitras/${id}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update mitra'
  );
}

export async function deleteMitra(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cmo/mitras/${id}`,
    { method: 'DELETE' },
    'Failed to delete mitra'
  );
}

export async function syncPaymentPacketItems(
  paymentPacketId: number,
  items: SyncPaymentPacketItemInput[]
): Promise<{ data: PaymentPacket }> {
  return requestJson<{ data: PaymentPacket }>(
    `/v1/modules/cmo/payment-packets/${paymentPacketId}/sync-items`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    },
    'Failed to sync payment packet items'
  );
}

export async function generatePaymentPacketInvoice(
  paymentPacketId: number,
  payload: GeneratePaymentPacketInvoicePayload = {}
): Promise<{ data: PaymentPacketInvoice }> {
  return requestJson<{ data: PaymentPacketInvoice }>(
    `/v1/modules/cmo/payment-packets/${paymentPacketId}/generate-invoice`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to generate payment packet invoice'
  );
}

export async function updatePaymentPacketInvoice(
  invoiceId: number,
  payload: UpdatePaymentPacketInvoicePayload
): Promise<{ data: PaymentPacketInvoice }> {
  return requestJson<{ data: PaymentPacketInvoice }>(
    `/v1/modules/cmo/payment-packet-invoices/${invoiceId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update payment packet invoice'
  );
}

export async function syncPaymentPacketInvoiceMidtrans(
  invoiceId: number
): Promise<{ data: PaymentPacketInvoice }> {
  return requestJson<{ data: PaymentPacketInvoice }>(
    `/v1/modules/cmo/payment-packet-invoices/${invoiceId}/sync-midtrans`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    },
    'Failed to sync payment packet invoice with Midtrans'
  );
}

export async function createPaymentPacketContract(
  paymentPacketId: number
): Promise<{ data: PaymentPacketContract }> {
  return requestJson<{ data: PaymentPacketContract }>(
    '/v1/modules/cmo/payment-packet-contracts',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_packet_id: paymentPacketId }),
    },
    'Failed to create payment packet contract'
  );
}

export async function fetchPublicContract(
  contractId: number,
  token: string
): Promise<{ data: PublicContractDetail }> {
  const qs = new URLSearchParams({ token });
  return requestJson<{ data: PublicContractDetail }>(
    `/v1/public/contracts/${contractId}?${qs.toString()}`,
    { method: 'GET' },
    'Failed to fetch public contract'
  );
}

export async function signPublicContract(
  contractId: number,
  token: string,
  signatureDataUrl: string
): Promise<{ data: PublicContractDetail }> {
  return requestJson<{ data: PublicContractDetail }>(
    `/v1/public/contracts/${contractId}/sign`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token,
        signature_data_url: signatureDataUrl,
      }),
    },
    'Failed to sign public contract'
  );
}

export async function fetchChoPermissions(): Promise<{
  data: PermissionOption[];
}> {
  return requestJson<{ data: PermissionOption[] }>(
    '/v1/modules/cho/permissions',
    {},
    'Failed to fetch CHO permissions'
  );
}

export async function fetchChoRoleCompanies(): Promise<{
  data: Company[];
}> {
  return requestJson<{ data: Company[] }>(
    '/v1/modules/cho/role-companies',
    {},
    'Failed to fetch role companies'
  );
}

export async function fetchChoRoles(
  params?: ListRequestParams
): Promise<RolesListResponse> {
  return requestJson<RolesListResponse>(
    `/v1/modules/cho/roles${buildListQuery(params)}`,
    {},
    'Failed to fetch roles'
  );
}

export async function createChoRole(
  payload: RolePayload
): Promise<{ data: RoleRecord }> {
  return requestJson<{ data: RoleRecord }>(
    '/v1/modules/cho/roles',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create role'
  );
}

export async function updateChoRole(
  id: number,
  payload: RolePayload
): Promise<{ data: RoleRecord }> {
  return requestJson<{ data: RoleRecord }>(
    `/v1/modules/cho/roles/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update role'
  );
}

export async function deleteChoRole(id: number): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cho/roles/${id}`,
    { method: 'DELETE' },
    'Failed to delete role'
  );
}

export async function fetchChoUsers(
  params?: ListRequestParams
): Promise<ChoUsersListResponse> {
  return requestJson<ChoUsersListResponse>(
    `/v1/modules/cho/users${buildListQuery(params)}`,
    {},
    'Failed to fetch users'
  );
}

export async function createChoUser(
  payload: ChoUserPayload
): Promise<{ data: AuthUser }> {
  return requestJson<{ data: AuthUser }>(
    '/v1/modules/cho/users',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create user'
  );
}

export async function updateChoUser(
  id: number,
  payload: Partial<ChoUserPayload>
): Promise<{ data: AuthUser }> {
  return requestJson<{ data: AuthUser }>(
    `/v1/modules/cho/users/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update user'
  );
}

export async function updateChoUserPassword(
  id: number,
  password: string
): Promise<{ data: AuthUser }> {
  return requestJson<{ data: AuthUser }>(
    `/v1/modules/cho/users/${id}/password`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    },
    'Failed to update user password'
  );
}

export async function deleteChoUser(id: number): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cho/users/${id}`,
    { method: 'DELETE' },
    'Failed to delete user'
  );
}

export async function fetchChoProvinsi(
  params?: ListRequestParams
): Promise<WilayahListResponse<Provinsi>> {
  return requestJson<WilayahListResponse<Provinsi>>(
    `/v1/modules/cho/wilayah/provinsi${buildListQuery(params)}`,
    {},
    'Failed to fetch provinsi'
  );
}

export async function createChoProvinsi(
  payload: ProvinsiPayload
): Promise<{ data: Provinsi }> {
  return requestJson<{ data: Provinsi }>(
    '/v1/modules/cho/wilayah/provinsi',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create provinsi'
  );
}

export async function updateChoProvinsi(
  id: number,
  payload: Partial<ProvinsiPayload>
): Promise<{ data: Provinsi }> {
  return requestJson<{ data: Provinsi }>(
    `/v1/modules/cho/wilayah/provinsi/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update provinsi'
  );
}

export async function deleteChoProvinsi(id: number): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cho/wilayah/provinsi/${id}`,
    { method: 'DELETE' },
    'Failed to delete provinsi'
  );
}

export async function fetchChoKabupatenKotas(params?: {
  provinsi_id?: number;
  search?: string;
  page?: number;
  per_page?: number;
  sort?: string;
}): Promise<WilayahListResponse<KabupatenKota>> {
  const query = new URLSearchParams();
  if (params?.page !== undefined) {
    query.set('page', String(params.page));
  }
  if (params?.per_page !== undefined) {
    query.set('per_page', String(params.per_page));
  }
  if (params?.provinsi_id !== undefined) {
    query.set('filter[provinsi_id]', String(params.provinsi_id));
  }
  if (params?.search?.trim()) {
    query.set('filter[search]', params.search.trim());
  }
  if (params?.sort) {
    query.set('sort', params.sort);
  }
  const qs = query.toString();
  return requestJson<WilayahListResponse<KabupatenKota>>(
    `/v1/modules/cho/wilayah/kabupaten-kotas${qs ? `?${qs}` : ''}`,
    {},
    'Failed to fetch kabupaten/kota'
  );
}

export async function createChoKabupatenKota(
  payload: KabupatenKotaPayload
): Promise<{ data: KabupatenKota }> {
  return requestJson<{ data: KabupatenKota }>(
    '/v1/modules/cho/wilayah/kabupaten-kotas',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create kabupaten/kota'
  );
}

export async function updateChoKabupatenKota(
  id: number,
  payload: Partial<KabupatenKotaPayload>
): Promise<{ data: KabupatenKota }> {
  return requestJson<{ data: KabupatenKota }>(
    `/v1/modules/cho/wilayah/kabupaten-kotas/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update kabupaten/kota'
  );
}

export async function deleteChoKabupatenKota(
  id: number
): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cho/wilayah/kabupaten-kotas/${id}`,
    { method: 'DELETE' },
    'Failed to delete kabupaten/kota'
  );
}

export async function fetchChoKecamatans(params?: {
  kabupaten_kota_id?: number;
  provinsi_id?: number;
  search?: string;
  page?: number;
  per_page?: number;
  sort?: string;
}): Promise<WilayahListResponse<Kecamatan>> {
  const query = new URLSearchParams();
  if (params?.page !== undefined) {
    query.set('page', String(params.page));
  }
  if (params?.per_page !== undefined) {
    query.set('per_page', String(params.per_page));
  }
  if (params?.kabupaten_kota_id !== undefined) {
    query.set('filter[kabupaten_kota_id]', String(params.kabupaten_kota_id));
  }
  if (params?.provinsi_id !== undefined) {
    query.set('filter[provinsi_id]', String(params.provinsi_id));
  }
  if (params?.search?.trim()) {
    query.set('filter[search]', params.search.trim());
  }
  if (params?.sort) {
    query.set('sort', params.sort);
  }
  const qs = query.toString();
  return requestJson<WilayahListResponse<Kecamatan>>(
    `/v1/modules/cho/wilayah/kecamatans${qs ? `?${qs}` : ''}`,
    {},
    'Failed to fetch kecamatan'
  );
}

export async function createChoKecamatan(
  payload: KecamatanPayload
): Promise<{ data: Kecamatan }> {
  return requestJson<{ data: Kecamatan }>(
    '/v1/modules/cho/wilayah/kecamatans',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create kecamatan'
  );
}

export async function updateChoKecamatan(
  id: number,
  payload: Partial<KecamatanPayload>
): Promise<{ data: Kecamatan }> {
  return requestJson<{ data: Kecamatan }>(
    `/v1/modules/cho/wilayah/kecamatans/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update kecamatan'
  );
}

export async function deleteChoKecamatan(id: number): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cho/wilayah/kecamatans/${id}`,
    { method: 'DELETE' },
    'Failed to delete kecamatan'
  );
}

export async function fetchChoKelurahans(params?: {
  kecamatan_id?: number;
  search?: string;
  page?: number;
  per_page?: number;
  sort?: string;
}): Promise<WilayahListResponse<Kelurahan>> {
  const query = new URLSearchParams();
  if (params?.page !== undefined) {
    query.set('page', String(params.page));
  }
  if (params?.per_page !== undefined) {
    query.set('per_page', String(params.per_page));
  }
  if (params?.kecamatan_id !== undefined) {
    query.set('filter[kecamatan_id]', String(params.kecamatan_id));
  }
  if (params?.search?.trim()) {
    query.set('filter[search]', params.search.trim());
  }
  if (params?.sort) {
    query.set('sort', params.sort);
  }
  const qs = query.toString();
  return requestJson<WilayahListResponse<Kelurahan>>(
    `/v1/modules/cho/wilayah/kelurahans${qs ? `?${qs}` : ''}`,
    {},
    'Failed to fetch kelurahan'
  );
}

export async function createChoKelurahan(
  payload: KelurahanPayload
): Promise<{ data: Kelurahan }> {
  return requestJson<{ data: Kelurahan }>(
    '/v1/modules/cho/wilayah/kelurahans',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to create kelurahan'
  );
}

export async function updateChoKelurahan(
  id: number,
  payload: Partial<KelurahanPayload>
): Promise<{ data: Kelurahan }> {
  return requestJson<{ data: Kelurahan }>(
    `/v1/modules/cho/wilayah/kelurahans/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update kelurahan'
  );
}

export async function deleteChoKelurahan(id: number): Promise<{ message: string }> {
  return requestJson<{ message: string }>(
    `/v1/modules/cho/wilayah/kelurahans/${id}`,
    { method: 'DELETE' },
    'Failed to delete kelurahan'
  );
}
