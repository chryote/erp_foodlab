<?php

namespace Database\Seeders;

use App\Enums\Agama;
use App\Enums\AttendanceStatusEnum;
use App\Enums\BankProvider;
use App\Enums\CapitalTransferMethod;
use App\Enums\CompanyType;
use App\Enums\ContractDocumentType;
use App\Enums\GolonganDarah;
use App\Enums\HolidaySource;
use App\Enums\ItemType;
use App\Enums\JenisDokumen;
use App\Enums\JenisKelamin;
use App\Enums\LabSampleStatus;
use App\Enums\PacketVendorType;
use App\Enums\PaymentInvoiceStatus;
use App\Enums\PaymentType;
use App\Enums\PayrollGroup;
use App\Enums\PayrollItemStatus;
use App\Enums\PayrollRunStatus;
use App\Enums\ShiftStatusEnum;
use App\Enums\WhatsAppMessageDirection;
use App\Enums\WhatsAppMessageStatus;
use App\Enums\WhatsAppMessageType;
use App\Models\Brand;
use App\Models\CapitalCompany;
use App\Models\CapitalCompanyTransfer;
use App\Models\Company;
use App\Models\CompanyAsset;
use App\Models\CompanyBankAccount;
use App\Models\DefaultPackage;
use App\Models\Employee;
use App\Models\EmployeeAttendance;
use App\Models\EmployeeDocument;
use App\Models\EmployeePosition;
use App\Models\EmployeeShift;
use App\Models\EmployeeShiftAssignment;
use App\Models\EmployeeTeam;
use App\Models\EmployeeTeamAssignment;
use App\Models\EmploymentStatus;
use App\Models\Expedition;
use App\Models\ExpeditionDeliveryFee;
use App\Models\ExpenseCategory;
use App\Models\ExpenseItem;
use App\Models\ExpenseType;
use App\Models\Holiday;
use App\Models\Ingredient;
use App\Models\Item;
use App\Models\ItemPacket;
use App\Models\KabupatenKota;
use App\Models\Kelurahan;
use App\Models\LabSample;
use App\Models\Outlet;
use App\Models\Packet;
use App\Models\PacketCategory;
use App\Models\PacketVendor;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketContract;
use App\Models\PaymentPacketContractDocument;
use App\Models\PaymentPacketInvoice;
use App\Models\PaymentPacketItem;
use App\Models\PayrollGrade;
use App\Models\PayrollItem;
use App\Models\PayrollRun;
use App\Models\Provinsi;
use App\Models\TaxStatus;
use App\Models\User;
use App\Models\WhatsAppMessage;
use App\Modules\CFO\Services\CapitalCompanyService;
use App\Modules\CHO\Services\PayrollItemService;
use App\Modules\CMO\Actions\SyncMitraFromPaymentPacketAction;
use App\Modules\CMO\Services\ExpeditionDeliveryFeeService;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Database\Seeder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public const MIN_SEED_ROWS = 1;

    public function run(): void
    {
        /** @var Company|null $primaryCompany */
        $primaryCompany = null;
        /** @var EloquentCollection<int, Item>|null $items */
        $items = null;
        /** @var EloquentCollection<int, DefaultPackage>|null $defaultPackages */
        $defaultPackages = null;
        /** @var EloquentCollection<int, Expedition>|null $expeditions */
        $expeditions = null;

        DB::transaction(function () use (&$primaryCompany, &$items, &$defaultPackages, &$expeditions): void {
            PermissionSeeder::seedDefaults();
            $users = $this->seedUsers();
            $this->seedLabSamples();

            $companies = $this->seedCompanies();
            $primaryCompany = $companies->firstOrFail();
            $brands = $this->seedBrands();

            $this->seedCapital($companies);
            $this->seedOutlets($companies, $brands);
            $this->seedCfoAssets($companies);

            $employees = $this->seedChoModule($companies);

            $this->seedCfoOperations($companies, $employees);

            $runsByCompanyAndPeriod = $this->seedPayrollRuns($companies, $users);
            $this->seedPayrollItems($primaryCompany, $employees, $runsByCompanyAndPeriod, $users);

            $shiftsByCompany = $this->seedEmployeeShifts($companies);
            $this->seedEmployeeShiftAssignments($employees, $shiftsByCompany);
            $this->seedEmployeeAttendances($employees, $shiftsByCompany);
            $this->seedHolidays();
            $teamsByCompany = $this->seedEmployeeTeams($companies);
            $this->seedEmployeeTeamAssignments($employees, $teamsByCompany);

            $packetVendors = $this->seedCpoPacketVendors($primaryCompany);
            $items = $this->seedCpoItems($companies, $packetVendors);
            $packets = $this->seedCpoPackets($primaryCompany);
            $packetCategories = $this->seedCpoPacketCategories($primaryCompany);
            $itemPackets = $this->seedCpoItemPackets($primaryCompany, $items, $packets);
            $defaultPackages = $this->seedCpoDefaultPackages($primaryCompany, $packetVendors, $packetCategories, $itemPackets);
            $this->seedCpoIngredients($primaryCompany, $defaultPackages, $items);

            $expeditions = $this->seedCmoExpeditions($primaryCompany);
        });

        $this->call(WilayahSeeder::class);

        DB::transaction(function () use ($primaryCompany, $items, $defaultPackages, $expeditions): void {
            if ($primaryCompany !== null && $items !== null && $defaultPackages !== null && $expeditions !== null) {
                $this->seedCmoExpeditionDeliveryFees($expeditions);
                $paymentPackets = $this->seedCmoPaymentPackets($primaryCompany, $defaultPackages, $expeditions);
                $this->seedCmoPaymentPacketItems($primaryCompany, $paymentPackets, $items);
                $this->seedCmoPaymentPacketInvoices($primaryCompany, $paymentPackets);
                $contracts = $this->seedCmoPaymentPacketContracts($paymentPackets);
                $this->seedCmoPaymentPacketContractDocuments($contracts);
                $this->seedCmoMitras($paymentPackets);
            }

            if ($primaryCompany !== null) {
                $this->seedWhatsAppMessages($primaryCompany);
            }
        });

        Cache::flush();
    }

    /**
     * @return EloquentCollection<int, User>
     */
    private function seedUsers(): EloquentCollection
    {
        $existingByEmail = User::query()->get()->keyBy('email');
        $hashedPassword = Hash::make('password');
        $verifiedAt = now();

        $admin = $existingByEmail->get('admin@foodlab.test') ?? new User(['email' => 'admin@foodlab.test']);
        $admin->name = 'ERP Administrator';
        if (! $admin->exists || trim((string) $admin->username) === '') {
            $admin->username = 'erp';
        }
        if (! $admin->exists) {
            $admin->password = $hashedPassword;
        }
        $admin->email_verified_at ??= $verifiedAt;
        $admin->save();
        if (! $admin->hasRole(User::SUPERADMIN_ROLE)) {
            $admin->assignRole(User::SUPERADMIN_ROLE);
        }

        $users = new EloquentCollection([$admin]);

        for ($i = 2; $i <= self::MIN_SEED_ROWS; $i++) {
            $email = sprintf('staff%03d@foodlab.test', $i);
            /** @var User $user */
            $user = $existingByEmail->get($email) ?? new User(['email' => $email]);
            $user->name = sprintf('FoodLab Staff %03d', $i);
            if (! $user->exists || trim((string) $user->username) === '') {
                $user->username = sprintf('foodlab%03d', $i);
            }
            if (! $user->exists) {
                $user->password = $hashedPassword;
            }
            $user->email_verified_at ??= $verifiedAt;
            $user->save();
            if ($user->roles()->count() === 0) {
                $user->assignRole('staff');
            }
            $users->push($user);
        }

        return $users;
    }

    private function seedLabSamples(): void
    {
        $existingByCode = LabSample::query()->withTrashed()->get()->keyBy('batch_code');
        $products = [
            'Organic Almond Milk',
            'Fermented Kimchi Batch A',
            'Cold-Pressed Olive Oil',
            'Greek Yogurt Plain',
            'Artisanal Sourdough Crumb',
        ];
        $categories = ['Dairy', 'Beverage', 'Fermented', 'Bakery', 'Oils'];
        $statuses = LabSampleStatus::cases();

        for ($i = 1; $i <= self::MIN_SEED_ROWS; $i++) {
            $batchCode = sprintf('FL-SEED-%04d', $i);
            /** @var LabSample $sample */
            $sample = $existingByCode->get($batchCode) ?? new LabSample(['batch_code' => $batchCode]);
            $sample->product_name = $products[($i - 1) % count($products)].' #'.str_pad((string) $i, 3, '0', STR_PAD_LEFT);
            $sample->category = $categories[($i - 1) % count($categories)];
            $sample->ph_level = round(3.8 + (($i % 32) * 0.1), 2);
            $sample->moisture_percent = round(15.0 + (($i % 70) * 1.0), 2);
            $sample->status = $statuses[($i - 1) % count($statuses)];
            $sample->deleted_at = null;
            $sample->save();
        }
    }

    /**
     * @return EloquentCollection<int, Company>
     */
    private function seedCompanies(): EloquentCollection
    {
        $existingByKey = Company::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (Company $company): string => $company->name.'|'.$company->series);

        $companies = new EloquentCollection;

        $primary = $existingByKey->get('PT. Slaras Nusa Foodlab|1') ?? new Company([
            'name' => 'PT. Slaras Nusa Foodlab',
            'series' => 1,
        ]);
        $primary->type = CompanyType::Utama;
        $primary->deleted_at = null;
        $primary->save();
        $companies->push($primary);

        $companyTypes = CompanyType::cases();
        for ($i = 2; $i <= self::MIN_SEED_ROWS; $i++) {
            $name = sprintf('PT. Slaras Nusa Foodlab Unit %03d', $i);
            $series = (($i - 1) % 5) + 1;
            /** @var Company $company */
            $company = $existingByKey->get($name.'|'.$series) ?? new Company([
                'name' => $name,
                'series' => $series,
            ]);
            $company->type = $companyTypes[($i - 1) % count($companyTypes)];
            $company->deleted_at = null;
            $company->save();
            $companies->push($company);
        }

        return $companies;
    }

    /**
     * @return EloquentCollection<int, Brand>
     */
    private function seedBrands(): EloquentCollection
    {
        $existingByName = Brand::query()
            ->withTrashed()
            ->get()
            ->keyBy('name');

        $brands = new EloquentCollection;

        foreach (['Ossitea', 'Kopiko'] as $name) {
            /** @var Brand $brand */
            $brand = $existingByName->get($name) ?? new Brand(['name' => $name]);
            $brand->deleted_at = null;
            $brand->save();
            $brands->push($brand);
        }

        return $brands;
    }

    /**
     * @param  EloquentCollection<int, Company>  $companies
     * @param  EloquentCollection<int, Brand>  $brands
     */
    private function seedOutlets(EloquentCollection $companies, EloquentCollection $brands): void
    {
        $existingByName = Outlet::query()
            ->withTrashed()
            ->get()
            ->keyBy('name');
        $defaultBrand = $brands->first();

        foreach ($companies as $index => $company) {
            $name = $index === 0 ? 'Outlet Utama' : sprintf('Outlet %03d', $index + 1);
            /** @var Outlet $outlet */
            $outlet = $existingByName->get($name) ?? new Outlet(['name' => $name]);
            $outlet->company_id = $company->id;
            $outlet->brand_id = $defaultBrand?->id;
            $outlet->code = sprintf('OUT-%03d', $index + 1);
            $outlet->address = 'Jl. FoodLab Utama No. '.($index + 1);
            $outlet->is_active = true;
            $outlet->deleted_at = null;
            $outlet->save();
        }
    }

    /**
     * @param  EloquentCollection<int, Company>  $companies
     */
    private function seedCapital(EloquentCollection $companies): void
    {
        $capitalService = app(CapitalCompanyService::class);
        $existingByKey = CapitalCompany::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (CapitalCompany $row): string => $row->company_id.'|'.$row->stakeholder_name);

        foreach ($companies as $index => $company) {
            foreach (range(0, self::MIN_SEED_ROWS) as $i) {
                $stakeholderName = $i === 0 ? 'Rian' : sprintf('Pemegang Saham %03d', $i + 1);
                $capital = $index === 0 ? 250000000.0 : 100000000.0 + (($i + 1) * 2500000.0);

                /** @var CapitalCompany|null $record */
                $record = $existingByKey->get($company->id.'|'.$stakeholderName);
                if ($record === null) {
                    $capitalService->createCapitalCompany([
                        'company_id' => $company->id,
                        'stakeholder_name' => $stakeholderName,
                        'capital' => $capital,
                    ]);

                    continue;
                }

                $record->capital = $capital;
                $record->deleted_at = null;
                $record->save();

                if ($record->user_id === null) {
                    $capitalService->updateCapitalCompany($record, [
                        'stakeholder_name' => $stakeholderName,
                        'capital' => $capital,
                    ]);
                }
            }

            $bankAccount = CompanyBankAccount::query()->withTrashed()->firstOrNew([
                'company_id' => $company->id,
                'bank_provider' => BankProvider::BCA->value,
                'account_number' => sprintf('138001738%04d', $company->id),
            ]);
            $bankAccount->deleted_at = null;
            $bankAccount->save();

            $firstStakeholder = CapitalCompany::query()
                ->where('company_id', $company->id)
                ->orderBy('id')
                ->first();

            if ($firstStakeholder !== null && ! $firstStakeholder->transfers()->exists()) {
                CapitalCompanyTransfer::query()->create([
                    'capital_company_id' => $firstStakeholder->id,
                    'company_bank_account_id' => $bankAccount->id,
                    'payment_method' => CapitalTransferMethod::Transfer->value,
                    'amount' => 10000000.0,
                    'notes' => 'Transfer setoran awal modal',
                ]);
                CapitalCompanyTransfer::query()->create([
                    'capital_company_id' => $firstStakeholder->id,
                    'company_bank_account_id' => null,
                    'payment_method' => CapitalTransferMethod::Tunai->value,
                    'amount' => 5000000.0,
                    'notes' => 'Tunai kas perusahaan',
                ]);
            }
        }
    }

    /**
     * @param  EloquentCollection<int, Company>  $companies
     * @param  EloquentCollection<int, Employee>  $employees
     */
    private function seedCfoOperations(EloquentCollection $companies, EloquentCollection $employees): void
    {
        $primaryCompany = $companies->firstOrFail();

        $existingCategories = ExpenseCategory::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (ExpenseCategory $cat): string => $cat->company_id.'|'.$cat->name);

        $existingTypes = ExpenseType::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (ExpenseType $type): string => $type->company_id.'|'.$type->expense_category_id.'|'.$type->name);

        $existingItems = ExpenseItem::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (ExpenseItem $item): string => $item->company_id.'|'.$item->expense_type_id.'|'.$item->name);

        $employeesByCompany = $employees->groupBy('company_id');

        $labCategory = $this->upsertExpenseCategory($existingCategories, $primaryCompany->id, 'Operasional Laboratorium');
        $utilityCategory = $this->upsertExpenseCategory($existingCategories, $primaryCompany->id, 'Utilitas & Fasilitas');

        $reagentType = $this->upsertExpenseType($existingTypes, $primaryCompany->id, $labCategory->id, 'Reagen & Bahan Kimia');
        $calibrationType = $this->upsertExpenseType($existingTypes, $primaryCompany->id, $labCategory->id, 'Kalibrasi Peralatan');
        $electricType = $this->upsertExpenseType($existingTypes, $primaryCompany->id, $utilityCategory->id, 'Listrik & Air');

        $canonicalItems = [
            [
                'expense_category_id' => $labCategory->id,
                'expense_type_id' => $reagentType->id,
                'name' => 'Media Agar Mikrobiologi 500g',
                'amount' => 3500000.0,
                'purchased_on' => '2026-11-05',
                'closing_date' => '2026-11-30',
                'employee_id' => null,
                'detail' => 'Pengadaan media kultur uji pangan batch November',
            ],
            [
                'expense_category_id' => $labCategory->id,
                'expense_type_id' => $calibrationType->id,
                'name' => 'Kalibrasi pH Meter & Neraca Analitik',
                'amount' => 4250000.0,
                'purchased_on' => '2026-11-10',
                'closing_date' => '2026-11-30',
                'employee_id' => null,
                'detail' => 'Kalibrasi berkala ISO 17025',
            ],
            [
                'expense_category_id' => $utilityCategory->id,
                'expense_type_id' => $electricType->id,
                'name' => 'Tagihan Listrik Lab & Cold Storage',
                'amount' => 6800000.0,
                'purchased_on' => '2026-11-15',
                'closing_date' => '2026-11-30',
                'employee_id' => null,
                'detail' => 'Pemakaian daya laboratorium dan ruang pendingin',
            ],
        ];

        foreach ($canonicalItems as $entry) {
            $this->upsertExpenseItem($existingItems, $primaryCompany->id, $entry);
        }

        $companyList = $companies->values();
        for ($i = 1; $i <= self::MIN_SEED_ROWS; $i++) {
            /** @var Company $company */
            $company = $companyList[($i - 1) % $companyList->count()];
            $category = $this->upsertExpenseCategory(
                $existingCategories,
                $company->id,
                sprintf('Kategori Operasional %03d', $i)
            );
            $type = $this->upsertExpenseType(
                $existingTypes,
                $company->id,
                $category->id,
                sprintf('Jenis Pengeluaran %03d', $i)
            );

            $companyEmployees = $employeesByCompany->get($company->id);
            $employeeId = (($i === 1 || $i % 2 === 0) && $companyEmployees !== null && $companyEmployees->isNotEmpty())
                ? $companyEmployees->first()->id
                : null;

            $purchasedDay = sprintf('2026-10-%02d', (($i - 1) % 28) + 1);
            $closingDay = sprintf('2026-11-%02d', (($i - 1) % 28) + 1);

            $this->upsertExpenseItem($existingItems, $company->id, [
                'expense_category_id' => $category->id,
                'expense_type_id' => $type->id,
                'name' => sprintf('Pengeluaran Lab Batch %03d', $i),
                'amount' => round(500000.0 + ($i * 75000.0), 2),
                'purchased_on' => $purchasedDay,
                'closing_date' => $closingDay,
                'employee_id' => $employeeId,
                'detail' => sprintf('Pengeluaran operasional terjadwal batch #%03d', $i),
            ]);
        }
    }

    /**
     * @param  EloquentCollection<int, ExpenseCategory>  $existing
     */
    private function upsertExpenseCategory(EloquentCollection $existing, int $companyId, string $name): ExpenseCategory
    {
        $key = $companyId.'|'.$name;
        /** @var ExpenseCategory $category */
        $category = $existing->get($key) ?? new ExpenseCategory([
            'company_id' => $companyId,
            'name' => $name,
        ]);
        $category->deleted_at = null;
        $category->save();
        $existing->put($key, $category);

        return $category;
    }

    /**
     * @param  EloquentCollection<int, ExpenseType>  $existing
     */
    private function upsertExpenseType(
        EloquentCollection $existing,
        int $companyId,
        int $categoryId,
        string $name
    ): ExpenseType {
        $key = $companyId.'|'.$categoryId.'|'.$name;
        /** @var ExpenseType $type */
        $type = $existing->get($key) ?? new ExpenseType([
            'company_id' => $companyId,
            'expense_category_id' => $categoryId,
            'name' => $name,
        ]);
        $type->deleted_at = null;
        $type->save();
        $existing->put($key, $type);

        return $type;
    }

    /**
     * @param  EloquentCollection<int, ExpenseItem>  $existing
     * @param  array<string, mixed>  $attributes
     */
    private function upsertExpenseItem(EloquentCollection $existing, int $companyId, array $attributes): void
    {
        $key = $companyId.'|'.$attributes['expense_type_id'].'|'.$attributes['name'];
        /** @var ExpenseItem $item */
        $item = $existing->get($key) ?? new ExpenseItem([
            'company_id' => $companyId,
            'expense_type_id' => $attributes['expense_type_id'],
            'name' => $attributes['name'],
        ]);
        $item->expense_category_id = $attributes['expense_category_id'];
        $item->amount = $attributes['amount'];
        $item->purchased_on = $attributes['purchased_on'];
        $item->closing_date = $attributes['closing_date'];
        $item->employee_id = $attributes['employee_id'];
        $item->detail = $attributes['detail'];
        $item->deleted_at = null;
        $item->save();
        $existing->put($key, $item);
    }

    /**
     * @param  EloquentCollection<int, Company>  $companies
     */
    private function seedCfoAssets(EloquentCollection $companies): void
    {
        $primaryCompany = $companies->firstOrFail();
        $existingByKey = CompanyAsset::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (CompanyAsset $asset): string => $asset->company_id.'|'.$asset->name);

        $canonicalAssets = [
            [
                'name' => 'Spektrofotometer UV-Vis',
                'asset_date' => '2026-01-15',
                'amount' => 1,
                'price_per_unit' => 45000000.0,
            ],
            [
                'name' => 'Autoclave Digital 50L',
                'asset_date' => '2026-03-10',
                'amount' => 2,
                'price_per_unit' => 18500000.0,
            ],
            [
                'name' => 'Laptop Analis QC',
                'asset_date' => '2026-06-01',
                'amount' => 4,
                'price_per_unit' => 9500000.0,
            ],
        ];

        foreach ($canonicalAssets as $asset) {
            $this->upsertCompanyAsset($existingByKey, $primaryCompany->id, $asset);
        }

        $companyList = $companies->values();
        for ($i = 1; $i <= self::MIN_SEED_ROWS; $i++) {
            /** @var Company $company */
            $company = $companyList[($i - 1) % $companyList->count()];
            $amount = ($i % 5) + 1;
            $pricePerUnit = round(2500000.0 + ($i * 350000.0), 2);

            $this->upsertCompanyAsset($existingByKey, $company->id, [
                'name' => sprintf('Peralatan Laboratorium %03d', $i),
                'asset_date' => sprintf('2026-%02d-%02d', (($i - 1) % 12) + 1, (($i - 1) % 28) + 1),
                'amount' => $amount,
                'price_per_unit' => $pricePerUnit,
            ]);
        }
    }

    /**
     * @param  EloquentCollection<int, CompanyAsset>  $existing
     * @param  array{name: string, asset_date: string, amount: int, price_per_unit: float}  $asset
     */
    private function upsertCompanyAsset(EloquentCollection $existing, int $companyId, array $asset): void
    {
        $key = $companyId.'|'.$asset['name'];
        /** @var CompanyAsset $record */
        $record = $existing->get($key) ?? new CompanyAsset([
            'company_id' => $companyId,
            'name' => $asset['name'],
        ]);
        $record->asset_date = $asset['asset_date'];
        $record->amount = $asset['amount'];
        $record->price_per_unit = $asset['price_per_unit'];
        $record->total_price = round((float) $asset['amount'] * (float) $asset['price_per_unit'], 2);
        $record->deleted_at = null;
        $record->save();
        $existing->put($key, $record);
    }

    /**
     * @param  EloquentCollection<int, Company>  $companies
     * @return EloquentCollection<int, Employee>
     */
    private function seedChoModule(EloquentCollection $companies): EloquentCollection
    {
        $positions = $this->seedEmployeePositions();
        $statuses = $this->seedEmploymentStatuses();
        $grades = $this->seedPayrollGrades();
        $taxStatuses = $this->seedTaxStatuses();

        $primaryCompany = $companies->firstOrFail();

        $analystPosition = $positions->firstWhere('code', 'STF-A');
        $qaPosition = $positions->firstWhere('code', 'STF-B');
        $kpaPosition = $positions->firstWhere('code', 'KPA');
        $spvPosition = $positions->firstWhere('code', 'SPV');
        $lksPosition = $positions->firstWhere('code', 'LKS');
        $otlPosition = $positions->firstWhere('code', 'OTL');

        $permanentStatus = $statuses->firstWhere('code', 'PKWTT');
        $contractStatus = $statuses->firstWhere('code', 'PKWT');

        $staffGrade = $grades->first(fn (PayrollGrade $g): bool => $g->grade === 1 && $g->sub_grade === 'A');
        $spvGrade = $grades->first(fn (PayrollGrade $g): bool => $g->grade === 2 && $g->sub_grade === 'A');

        $tk0Tax = $taxStatuses->firstWhere('code', 'TK/0');
        $k1Tax = $taxStatuses->firstWhere('code', 'K/1');

        $canonicalEmployees = [
            [
                'company_id' => $primaryCompany->id,
                'nik_ktp' => '3273011504960001',
                'employee_position_id' => $analystPosition->id,
                'employment_status_id' => $permanentStatus->id,
                'payroll_grade_id' => $staffGrade->id,
                'tax_status_id' => $tk0Tax->id,
                'name' => 'Nadia Putri Pratiwi',
                'email' => 'nadia.putri@foodlab.test',
                'phone' => '081234567801',
                'nickname' => 'Nadia',
                'birth_place' => 'Bandung',
                'birth_date' => '1996-04-15',
                'gender' => JenisKelamin::PEREMPUAN,
                'religion' => Agama::ISLAM,
                'blood_type' => GolonganDarah::O,
                'mother_name' => 'Siti Aminah',
                'ktp_address' => 'Jl. Sukajadi No. 45, Bandung',
                'domicile_address' => 'Jl. Dago Asri No. 12, Bandung',
                'whatsapp_number' => '081234567801',
                'emergency_phone_number' => '081234567899',
                'bpjs_ketenagakerjaan' => '19001234567',
                'bpjs_kesehatan' => '0001234567801',
                'npwp_number' => '9123456789012000',
            ],
            [
                'company_id' => $primaryCompany->id,
                'nik_ktp' => '3273012208920002',
                'employee_position_id' => $qaPosition->id,
                'employment_status_id' => $contractStatus->id,
                'payroll_grade_id' => $spvGrade->id,
                'tax_status_id' => $k1Tax->id,
                'name' => 'Budi Santoso',
                'email' => 'budi.santoso@foodlab.test',
                'phone' => '081234567802',
                'nickname' => 'Budi',
                'birth_place' => 'Surabaya',
                'birth_date' => '1992-08-22',
                'gender' => JenisKelamin::LAKI_LAKI,
                'religion' => Agama::ISLAM,
                'blood_type' => GolonganDarah::A,
                'mother_name' => 'Sri Wahyuni',
                'ktp_address' => 'Jl. Ahmad Yani No. 88, Surabaya',
                'domicile_address' => 'Jl. Setiabudi No. 21, Bandung',
                'whatsapp_number' => '081234567802',
                'emergency_phone_number' => '081234567888',
                'bpjs_ketenagakerjaan' => '19001234568',
                'bpjs_kesehatan' => '0001234567802',
                'npwp_number' => '9123456789012001',
            ],
            [
                'company_id' => $primaryCompany->id,
                'nik_ktp' => '3273021001900001',
                'employee_position_id' => $kpaPosition->id,
                'employment_status_id' => $permanentStatus->id,
                'payroll_grade_id' => $spvGrade->id,
                'tax_status_id' => $k1Tax->id,
                'name' => 'Raka Pratama',
                'email' => 'raka.pratama@foodlab.test',
                'phone' => '081234567803',
                'nickname' => 'Raka',
                'birth_place' => 'Jakarta',
                'birth_date' => '1990-01-10',
                'gender' => JenisKelamin::LAKI_LAKI,
                'religion' => Agama::ISLAM,
                'blood_type' => GolonganDarah::B,
                'mother_name' => 'Dewi Sartika',
                'ktp_address' => 'Jl. Sudirman No. 10, Jakarta',
                'domicile_address' => 'Jl. Riau No. 10, Bandung',
                'whatsapp_number' => '081234567803',
                'emergency_phone_number' => '081234567887',
                'bpjs_ketenagakerjaan' => '19001234569',
                'bpjs_kesehatan' => '0001234567803',
                'npwp_number' => '9123456789012002',
            ],
            [
                'company_id' => $primaryCompany->id,
                'nik_ktp' => '3273021001900002',
                'employee_position_id' => $spvPosition->id,
                'employment_status_id' => $permanentStatus->id,
                'payroll_grade_id' => $spvGrade->id,
                'tax_status_id' => $tk0Tax->id,
                'name' => 'Sinta Dewi',
                'email' => 'sinta.dewi@foodlab.test',
                'phone' => '081234567804',
                'nickname' => 'Sinta',
                'birth_place' => 'Bandung',
                'birth_date' => '1991-03-14',
                'gender' => JenisKelamin::PEREMPUAN,
                'religion' => Agama::KRISTEN,
                'blood_type' => GolonganDarah::AB,
                'mother_name' => 'Ratna Sari',
                'ktp_address' => 'Jl. Braga No. 12, Bandung',
                'domicile_address' => 'Jl. Braga No. 12, Bandung',
                'whatsapp_number' => '081234567804',
                'emergency_phone_number' => '081234567886',
                'bpjs_ketenagakerjaan' => '19001234570',
                'bpjs_kesehatan' => '0001234567804',
                'npwp_number' => '9123456789012003',
            ],
            [
                'company_id' => $primaryCompany->id,
                'nik_ktp' => '3273021001900003',
                'employee_position_id' => $lksPosition->id,
                'employment_status_id' => $permanentStatus->id,
                'payroll_grade_id' => $staffGrade->id,
                'tax_status_id' => $k1Tax->id,
                'name' => 'Dimas Nugroho',
                'email' => 'dimas.nugroho@foodlab.test',
                'phone' => '081234567805',
                'nickname' => 'Dimas',
                'birth_place' => 'Yogyakarta',
                'birth_date' => '1993-05-19',
                'gender' => JenisKelamin::LAKI_LAKI,
                'religion' => Agama::ISLAM,
                'blood_type' => GolonganDarah::O,
                'mother_name' => 'Endang Lestari',
                'ktp_address' => 'Jl. Malioboro No. 5, Yogyakarta',
                'domicile_address' => 'Jl. Cihampelas No. 5, Bandung',
                'whatsapp_number' => '081234567805',
                'emergency_phone_number' => '081234567885',
                'bpjs_ketenagakerjaan' => '19001234571',
                'bpjs_kesehatan' => '0001234567805',
                'npwp_number' => '9123456789012004',
            ],
            [
                'company_id' => $primaryCompany->id,
                'nik_ktp' => '3273021001900004',
                'employee_position_id' => $otlPosition->id,
                'employment_status_id' => $contractStatus->id,
                'payroll_grade_id' => $staffGrade->id,
                'tax_status_id' => $tk0Tax->id,
                'name' => 'Larasati Wulandari',
                'email' => 'larasati.wulandari@foodlab.test',
                'phone' => '081234567806',
                'nickname' => 'Laras',
                'birth_place' => 'Semarang',
                'birth_date' => '1997-07-07',
                'gender' => JenisKelamin::PEREMPUAN,
                'religion' => Agama::KATOLIK,
                'blood_type' => GolonganDarah::A,
                'mother_name' => 'Maria Goreti',
                'ktp_address' => 'Jl. Pemuda No. 33, Semarang',
                'domicile_address' => 'Jl. Pasteur No. 33, Bandung',
                'whatsapp_number' => '081234567806',
                'emergency_phone_number' => '081234567884',
                'bpjs_ketenagakerjaan' => '19001234572',
                'bpjs_kesehatan' => '0001234567806',
                'npwp_number' => '9123456789012005',
            ],
            [
                'company_id' => $primaryCompany->id,
                'nik_ktp' => '3273021001900005',
                'employee_position_id' => $otlPosition->id,
                'employment_status_id' => $contractStatus->id,
                'payroll_grade_id' => $staffGrade->id,
                'tax_status_id' => $tk0Tax->id,
                'name' => 'Bagus Setiawan',
                'email' => 'bagus.setiawan@foodlab.test',
                'phone' => '081234567807',
                'nickname' => 'Bagus',
                'birth_place' => 'Malang',
                'birth_date' => '1998-09-12',
                'gender' => JenisKelamin::LAKI_LAKI,
                'religion' => Agama::ISLAM,
                'blood_type' => GolonganDarah::B,
                'mother_name' => 'Sulastri',
                'ktp_address' => 'Jl. Ijen No. 18, Malang',
                'domicile_address' => 'Jl. Dipatiukur No. 18, Bandung',
                'whatsapp_number' => '081234567807',
                'emergency_phone_number' => '081234567883',
                'bpjs_ketenagakerjaan' => '19001234573',
                'bpjs_kesehatan' => '0001234567807',
                'npwp_number' => '9123456789012006',
            ],
        ];

        $existingEmployees = Employee::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (Employee $emp): string => $emp->company_id.'|'.$emp->nik_ktp);

        $existingDocs = EmployeeDocument::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (EmployeeDocument $doc): string => $doc->employee_id.'|'.($doc->document_type instanceof JenisDokumen ? $doc->document_type->value : $doc->document_type));

        $employees = new EloquentCollection;

        foreach ($canonicalEmployees as $payload) {
            $employee = $this->upsertEmployee($existingEmployees, $payload);
            $this->upsertEmployeeDocument($existingDocs, $employee->id, JenisDokumen::KTP);
            $employees->push($employee);
        }

        $companyList = $companies->values();
        $positionList = $positions->values();
        $statusList = $statuses->values();
        $gradeList = $grades->values();
        $taxList = $taxStatuses->values();
        $genders = JenisKelamin::cases();
        $religions = Agama::cases();
        $bloodTypes = GolonganDarah::cases();

        for ($i = 1; $i <= self::MIN_SEED_ROWS; $i++) {
            /** @var Company $company */
            $company = $companyList[($i - 1) % $companyList->count()];
            /** @var EmployeePosition $position */
            $position = $positionList[($i - 1) % $positionList->count()];
            /** @var EmploymentStatus $status */
            $status = $statusList[($i - 1) % $statusList->count()];
            /** @var PayrollGrade $grade */
            $grade = $gradeList[($i - 1) % $gradeList->count()];
            /** @var TaxStatus $tax */
            $tax = $taxList[($i - 1) % $taxList->count()];

            $payload = [
                'company_id' => $company->id,
                'nik_ktp' => sprintf('327399010190%04d', $i),
                'employee_position_id' => $position->id,
                'employment_status_id' => $status->id,
                'payroll_grade_id' => $grade->id,
                'tax_status_id' => $tax->id,
                'name' => sprintf('Karyawan FoodLab %03d', $i),
                'email' => sprintf('karyawan.%03d@foodlab.test', $i),
                'phone' => sprintf('08130000%04d', $i),
                'nickname' => sprintf('Staff%03d', $i),
                'birth_place' => 'Bandung',
                'birth_date' => sprintf('199%d-%02d-%02d', $i % 10, (($i - 1) % 12) + 1, (($i - 1) % 28) + 1),
                'gender' => $genders[($i - 1) % count($genders)],
                'religion' => $religions[($i - 1) % count($religions)],
                'blood_type' => $bloodTypes[($i - 1) % count($bloodTypes)],
                'mother_name' => sprintf('Ibu Karyawan %03d', $i),
                'ktp_address' => sprintf('Jl. Laboratorium No. %d, Bandung', $i),
                'domicile_address' => sprintf('Jl. Riset Pangan No. %d, Bandung', $i),
                'whatsapp_number' => sprintf('08130000%04d', $i),
                'emergency_phone_number' => sprintf('08140000%04d', $i),
                'bpjs_ketenagakerjaan' => sprintf('1900999%04d', $i),
                'bpjs_kesehatan' => sprintf('000999000%04d', $i),
                'npwp_number' => sprintf('912345678901%04d', $i),
            ];

            $employee = $this->upsertEmployee($existingEmployees, $payload);
            $this->upsertEmployeeDocument($existingDocs, $employee->id, JenisDokumen::KTP);
            $employees->push($employee);
        }

        return $employees;
    }

    /**
     * @param  EloquentCollection<int, Employee>  $existing
     * @param  array<string, mixed>  $payload
     */
    private function upsertEmployee(EloquentCollection $existing, array $payload): Employee
    {
        $key = $payload['company_id'].'|'.$payload['nik_ktp'];
        /** @var Employee $employee */
        $employee = $existing->get($key) ?? new Employee;
        $employee->fill($payload);

        $email = isset($payload['email']) ? strtolower(trim((string) $payload['email'])) : '';
        if ($email !== '') {
            $user = User::query()->whereRaw('LOWER(email) = ?', [$email])->first();
            if ($user === null) {
                $user = User::query()->create([
                    'name' => (string) $payload['name'],
                    'email' => $email,
                    'password' => Hash::make(User::DEFAULT_EMPLOYEE_PASSWORD),
                    'email_verified_at' => now(),
                ]);
                $user->assignRole('staff');
            } elseif ($user->roles()->count() === 0) {
                $user->assignRole('staff');
            }
            $employee->user_id = $user->id;
        }

        $employee->deleted_at = null;
        $employee->save();
        $employee->syncAttendanceCode();
        $existing->put($key, $employee);

        return $employee;
    }

    /**
     * @param  EloquentCollection<int, EmployeeDocument>  $existing
     */
    private function upsertEmployeeDocument(
        EloquentCollection $existing,
        int $employeeId,
        JenisDokumen $docType
    ): void {
        $key = $employeeId.'|'.$docType->value;
        /** @var EmployeeDocument $doc */
        $doc = $existing->get($key) ?? new EmployeeDocument([
            'employee_id' => $employeeId,
            'document_type' => $docType,
        ]);
        $doc->file_url = '/storage/employees/'.$employeeId.'/'.$docType->value.'.pdf';
        $doc->deleted_at = null;
        $doc->save();
        $existing->put($key, $doc);
    }

    /**
     * @return EloquentCollection<int, EmployeePosition>
     */
    private function seedEmployeePositions(): EloquentCollection
    {
        $existingByCode = EmployeePosition::query()->withTrashed()->get()->keyBy('code');

        $rows = [
            ['code' => 'STF-A', 'name' => 'STAFF A', 'description' => 'Deskripsi Pekerjaan'],
            ['code' => 'STF-B', 'name' => 'STAFF B', 'description' => 'Deskripsi Pekerjaan'],
            ['code' => 'KPA', 'name' => 'Kepala Area', 'description' => 'Kepala Area Operasional'],
            ['code' => 'SPV', 'name' => 'SPV', 'description' => 'Supervisor Operasional'],
            ['code' => 'LKS', 'name' => 'Lokasi', 'description' => 'Koordinator Lokasi'],
            ['code' => 'OTL', 'name' => 'Outlet', 'description' => 'Staf Outlet'],
            ['code' => 'CRW-OTL', 'name' => 'Crew Outlet', 'description' => 'Crew operasional outlet'],
        ];

        for ($i = 1; $i <= self::MIN_SEED_ROWS; $i++) {
            $rows[] = [
                'code' => sprintf('POS-%03d', $i),
                'name' => sprintf('Posisi Laboratorium %03d', $i),
                'description' => sprintf('Deskripsi tugas dan tanggung jawab posisi #%03d', $i),
            ];
        }

        $result = new EloquentCollection;
        foreach ($rows as $row) {
            /** @var EmployeePosition $record */
            $record = $existingByCode->get($row['code']) ?? new EmployeePosition;
            $record->fill($row);
            $record->deleted_at = null;
            $record->save();
            $result->push($record);
        }

        return $result;
    }

    /**
     * @return EloquentCollection<int, EmploymentStatus>
     */
    private function seedEmploymentStatuses(): EloquentCollection
    {
        $existingByCode = EmploymentStatus::query()->withTrashed()->get()->keyBy('code');

        $rows = [
            [
                'code' => 'PKWTT',
                'name' => 'Karyawan Tetap',
                'description' => 'Perjanjian Kerja Waktu Tidak Tertentu',
            ],
            [
                'code' => 'PKWT',
                'name' => 'Karyawan Kontrak',
                'description' => 'Perjanjian Kerja Waktu Tertentu',
            ],
            [
                'code' => 'PH',
                'name' => 'Pegawai Harian',
                'description' => 'Karyawan harian outlet',
            ],
        ];

        for ($i = 1; $i <= self::MIN_SEED_ROWS; $i++) {
            $rows[] = [
                'code' => sprintf('STS-%03d', $i),
                'name' => sprintf('Status Kepegawaian %03d', $i),
                'description' => sprintf('Kategori status kontrak kerja #%03d', $i),
            ];
        }

        $result = new EloquentCollection;
        foreach ($rows as $row) {
            /** @var EmploymentStatus $record */
            $record = $existingByCode->get($row['code']) ?? new EmploymentStatus;
            $record->fill($row);
            $record->deleted_at = null;
            $record->save();
            $result->push($record);
        }

        return $result;
    }

    /**
     * @return EloquentCollection<int, PayrollGrade>
     */
    private function seedPayrollGrades(): EloquentCollection
    {
        $existingByKey = PayrollGrade::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (PayrollGrade $g): string => $g->grade.'|'.$g->sub_grade);

        $result = new EloquentCollection;
        $result->push($this->upsertPayrollGrade($existingByKey, 1, 'A', 'staff, spv', 5500000.0, 500000.0));
        $result->push($this->upsertPayrollGrade($existingByKey, 2, 'A', 'supervisor', 8500000.0, 1500000.0));

        for ($i = 1; $i <= self::MIN_SEED_ROWS; $i++) {
            $grade = 10 + intdiv($i - 1, 10);
            $subGrade = chr(65 + (($i - 1) % 10));
            $baseSalary = 4000000.0 + ($i * 125000.0);
            $allowance = 250000.0 + (($i % 5) * 150000.0);
            $levelLabel = $i % 3 === 0 ? 'manager' : ($i % 2 === 0 ? 'staff khusus, spv khusus' : 'staff, spv');

            $result->push($this->upsertPayrollGrade($existingByKey, $grade, $subGrade, $levelLabel, $baseSalary, $allowance));
        }

        return $result;
    }

    /**
     * @param  EloquentCollection<int, PayrollGrade>  $existingByKey
     */
    private function upsertPayrollGrade(
        EloquentCollection $existingByKey,
        int $grade,
        string $subGrade,
        string $levelLabel,
        float $baseSalary,
        float $positionAllowance
    ): PayrollGrade {
        $totalGross = $baseSalary + $positionAllowance;
        $bpjsKesCompany = (float) round($totalGross * 0.04);
        $bpjsKesEmployee = (float) round($totalGross * 0.01);
        $bpjsTkCompany = (float) round($totalGross * 0.0394);
        $bpjsTkEmployee = (float) round($totalGross * 0.02);

        $key = $grade.'|'.$subGrade;
        /** @var PayrollGrade $record */
        $record = $existingByKey->get($key) ?? new PayrollGrade([
            'grade' => $grade,
            'sub_grade' => $subGrade,
        ]);
        $record->fill([
            'level_label' => $levelLabel,
            'base_salary' => $baseSalary,
            'position_allowance' => $positionAllowance,
            'total_gross' => $totalGross,
            'bpjs_kesehatan_company' => $bpjsKesCompany,
            'bpjs_kesehatan_employee' => $bpjsKesEmployee,
            'bpjs_ketenagakerjaan_company' => $bpjsTkCompany,
            'bpjs_ketenagakerjaan_employee' => $bpjsTkEmployee,
            'net_employee_received' => $totalGross - $bpjsKesEmployee - $bpjsTkEmployee,
            'total_company_cost' => $totalGross + $bpjsKesCompany + $bpjsTkCompany,
        ]);
        $record->deleted_at = null;
        $record->save();

        return $record;
    }

    /**
     * @return EloquentCollection<int, TaxStatus>
     */
    private function seedTaxStatuses(): EloquentCollection
    {
        $existingByCode = TaxStatus::query()->withTrashed()->get()->keyBy('code');

        $rows = [
            [
                'code' => 'TK/0',
                'name' => 'Tidak Kawin / 0 Tanggungan',
                'description' => 'PTKP Wajib Pajak Orang Pribadi tidak kawin tanpa tanggungan',
            ],
            [
                'code' => 'K/1',
                'name' => 'Kawin / 1 Tanggungan',
                'description' => 'PTKP Wajib Pajak kawin dengan 1 tanggungan',
            ],
            ['code' => 'TK/1', 'name' => 'Tidak Kawin / 1 Tanggungan', 'description' => 'PTKP TK/1'],
            ['code' => 'TK/2', 'name' => 'Tidak Kawin / 2 Tanggungan', 'description' => 'PTKP TK/2'],
            ['code' => 'TK/3', 'name' => 'Tidak Kawin / 3 Tanggungan', 'description' => 'PTKP TK/3'],
            ['code' => 'K/0', 'name' => 'Kawin / 0 Tanggungan', 'description' => 'PTKP K/0'],
            ['code' => 'K/2', 'name' => 'Kawin / 2 Tanggungan', 'description' => 'PTKP K/2'],
            ['code' => 'K/3', 'name' => 'Kawin / 3 Tanggungan', 'description' => 'PTKP K/3'],
            ['code' => 'K/I/0', 'name' => 'Kawin Gabung / 0 Tanggungan', 'description' => 'PTKP K/I/0'],
            ['code' => 'K/I/1', 'name' => 'Kawin Gabung / 1 Tanggungan', 'description' => 'PTKP K/I/1'],
            ['code' => 'K/I/2', 'name' => 'Kawin Gabung / 2 Tanggungan', 'description' => 'PTKP K/I/2'],
            ['code' => 'K/I/3', 'name' => 'Kawin Gabung / 3 Tanggungan', 'description' => 'PTKP K/I/3'],
        ];

        for ($i = 1; $i <= self::MIN_SEED_ROWS; $i++) {
            $rows[] = [
                'code' => sprintf('PTKP-%03d', $i),
                'name' => sprintf('Status Pajak Khusus %03d', $i),
                'description' => sprintf('Referensi kategori PTKP tambahan #%03d', $i),
            ];
        }

        $result = new EloquentCollection;
        foreach ($rows as $row) {
            /** @var TaxStatus $record */
            $record = $existingByCode->get($row['code']) ?? new TaxStatus;
            $record->fill($row);
            $record->deleted_at = null;
            $record->save();
            $result->push($record);
        }

        return $result;
    }

    /**
     * @param  EloquentCollection<int, Company>  $companies
     * @return Collection<int, Collection<string, EmployeeShift>>
     */
    private function seedEmployeeShifts(EloquentCollection $companies)
    {
        $shiftTemplates = [
            [
                'code' => 'SHIFT-PAGI',
                'name' => 'Shift Pagi',
                'start_time' => '07:00:00',
                'end_time' => '15:00:00',
                'break_minutes' => 60,
                'grace_period_minutes' => 15,
                'is_overnight' => false,
                'status' => ShiftStatusEnum::ACTIVE,
                'description' => 'Shift kerja pagi laboratorium dan operasional',
            ],
            [
                'code' => 'SHIFT-SIANG',
                'name' => 'Shift Siang',
                'start_time' => '15:00:00',
                'end_time' => '23:00:00',
                'break_minutes' => 60,
                'grace_period_minutes' => 15,
                'is_overnight' => false,
                'status' => ShiftStatusEnum::ACTIVE,
                'description' => 'Shift kerja siang operasional dan produksi',
            ],
            [
                'code' => 'SHIFT-MALAM',
                'name' => 'Shift Malam',
                'start_time' => '23:00:00',
                'end_time' => '07:00:00',
                'break_minutes' => 60,
                'grace_period_minutes' => 15,
                'is_overnight' => true,
                'status' => ShiftStatusEnum::ACTIVE,
                'description' => 'Shift kerja malam lintas hari',
            ],
        ];

        $existingByKey = EmployeeShift::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (EmployeeShift $shift): string => $shift->company_id.'|'.$shift->code);

        $shiftsByCompany = collect();

        foreach ($companies as $company) {
            $companyShifts = collect();

            foreach ($shiftTemplates as $payload) {
                $key = $company->id.'|'.$payload['code'];
                /** @var EmployeeShift $shift */
                $shift = $existingByKey->get($key) ?? new EmployeeShift;
                $shift->fill($payload);
                $shift->company_id = $company->id;
                $shift->deleted_at = null;
                $shift->save();

                $companyShifts->put($payload['code'], $shift);
            }

            $shiftsByCompany->put($company->id, $companyShifts);
        }

        return $shiftsByCompany;
    }

    /**
     * @param  EloquentCollection<int, Employee>  $employees
     * @param  Collection<int, Collection<string, EmployeeShift>>  $shiftsByCompany
     */
    private function seedEmployeeShiftAssignments(EloquentCollection $employees, $shiftsByCompany): void
    {
        $effectiveDate = '2026-11-01';
        $existingByKey = EmployeeShiftAssignment::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (EmployeeShiftAssignment $assignment): string => $assignment->company_id.'|'.$assignment->employee_id.'|'.$assignment->effective_date?->format('Y-m-d'));

        foreach ($employees as $index => $employee) {
            $companyShifts = $shiftsByCompany->get($employee->company_id);
            if ($companyShifts === null || $companyShifts->isEmpty()) {
                continue;
            }

            $shiftCodes = ['SHIFT-PAGI', 'SHIFT-SIANG', 'SHIFT-MALAM'];
            $targetCode = $index < 7 ? 'SHIFT-PAGI' : $shiftCodes[$index % count($shiftCodes)];
            /** @var EmployeeShift $shift */
            $shift = $companyShifts->get($targetCode) ?? $companyShifts->first();

            $key = $employee->company_id.'|'.$employee->id.'|'.$effectiveDate;
            /** @var EmployeeShiftAssignment $assignment */
            $assignment = $existingByKey->get($key) ?? new EmployeeShiftAssignment;
            $assignment->company_id = $employee->company_id;
            $assignment->employee_id = $employee->id;
            $assignment->employee_shift_id = $shift->id;
            $assignment->effective_date = $effectiveDate;
            $assignment->end_date = null;
            $assignment->notes = 'Penugasan shift awal karyawan';
            $assignment->deleted_at = null;
            $assignment->save();
        }
    }

    /**
     * @param  EloquentCollection<int, Company>  $companies
     * @return Collection<int, Collection<string, EmployeeTeam>>
     */
    private function seedEmployeeTeams(EloquentCollection $companies): Collection
    {
        $existingByKey = EmployeeTeam::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (EmployeeTeam $team): string => $team->company_id.'|'.mb_strtolower($team->name));

        $result = new Collection;
        $defaultTeamNames = ['Tim Laboratorium Kimia', 'Tim Mikrobiologi'];

        foreach ($companies as $company) {
            $companyTeams = new Collection;

            foreach ($defaultTeamNames as $name) {
                $key = $company->id.'|'.mb_strtolower($name);
                /** @var EmployeeTeam $team */
                $team = $existingByKey->get($key) ?? new EmployeeTeam;
                $team->company_id = $company->id;
                $team->name = $name;
                $team->deleted_at = null;
                $team->save();

                $companyTeams->put($name, $team);
            }

            $result->put($company->id, $companyTeams);
        }

        return $result;
    }

    /**
     * @param  EloquentCollection<int, Employee>  $employees
     * @param  Collection<int, Collection<string, EmployeeTeam>>  $teamsByCompany
     */
    private function seedEmployeeTeamAssignments(EloquentCollection $employees, Collection $teamsByCompany): void
    {
        $existingByKey = EmployeeTeamAssignment::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (EmployeeTeamAssignment $assignment): string => $assignment->company_id.'|'.$assignment->employee_id);

        foreach ($employees->groupBy('company_id') as $companyId => $companyEmployees) {
            $companyTeams = $teamsByCompany->get($companyId);
            if ($companyTeams === null || $companyTeams->isEmpty()) {
                continue;
            }

            $teamList = $companyTeams->values();
            // Assign up to half of the company's employees (at least 1) so both assigned & available pools have entries.
            $assignLimit = max(1, (int) floor($companyEmployees->count() / 2));

            foreach ($companyEmployees->values()->take($assignLimit) as $index => $employee) {
                /** @var EmployeeTeam $team */
                $team = $teamList[$index % $teamList->count()];
                $key = $employee->company_id.'|'.$employee->id;

                /** @var EmployeeTeamAssignment $assignment */
                $assignment = $existingByKey->get($key) ?? new EmployeeTeamAssignment;
                $assignment->company_id = $employee->company_id;
                $assignment->employee_team_id = $team->id;
                $assignment->employee_id = $employee->id;
                $assignment->deleted_at = null;
                $assignment->save();
            }
        }
    }

    /**
     * @param  EloquentCollection<int, Employee>  $employees
     * @param  Collection<int, Collection<string, EmployeeShift>>  $shiftsByCompany
     */
    private function seedEmployeeAttendances(EloquentCollection $employees, $shiftsByCompany): void
    {
        $existingByKey = EmployeeAttendance::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (EmployeeAttendance $att): string => $att->company_id.'|'.$att->employee_id.'|'.$att->attendance_date?->format('Y-m-d'));

        foreach ($employees as $index => $employee) {
            $companyShifts = $shiftsByCompany->get($employee->company_id);
            $morningShift = $companyShifts?->get('SHIFT-PAGI');
            $afternoonShift = $companyShifts?->get('SHIFT-SIANG');

            $samples = $index % 2 === 0
                ? [
                    [
                        'employee_shift_id' => $morningShift?->id,
                        'attendance_date' => '2026-11-20',
                        'clock_in_at' => '2026-11-20 06:55:00',
                        'clock_out_at' => '2026-11-20 15:30:00',
                        'late_minutes' => 0,
                        'overtime_minutes' => 30,
                        'status' => AttendanceStatusEnum::PRESENT,
                        'notes' => 'Hadir tepat waktu dengan lembur analisis sampel',
                    ],
                    [
                        'employee_shift_id' => $morningShift?->id,
                        'attendance_date' => '2026-11-21',
                        'clock_in_at' => '2026-11-21 07:05:00',
                        'clock_out_at' => '2026-11-21 15:00:00',
                        'late_minutes' => 0,
                        'overtime_minutes' => 0,
                        'status' => AttendanceStatusEnum::PRESENT,
                        'notes' => 'Hadir dalam masa toleransi shift pagi',
                    ],
                ]
                : [
                    [
                        'employee_shift_id' => $morningShift?->id,
                        'attendance_date' => '2026-11-20',
                        'clock_in_at' => '2026-11-20 07:25:00',
                        'clock_out_at' => '2026-11-20 15:00:00',
                        'late_minutes' => 10,
                        'overtime_minutes' => 0,
                        'status' => AttendanceStatusEnum::LATE,
                        'notes' => 'Terlambat 10 menit melewati masa toleransi',
                    ],
                    [
                        'employee_shift_id' => $afternoonShift?->id,
                        'attendance_date' => '2026-11-21',
                        'clock_in_at' => null,
                        'clock_out_at' => null,
                        'late_minutes' => 0,
                        'overtime_minutes' => 0,
                        'status' => $index % 6 === 1 ? AttendanceStatusEnum::SICK : AttendanceStatusEnum::PAID_LEAVE,
                        'notes' => $index % 6 === 1 ? 'Izin sakit dengan surat keterangan' : 'Cuti tahunan disetujui',
                    ],
                ];

            foreach ($samples as $payload) {
                $key = $employee->company_id.'|'.$employee->id.'|'.$payload['attendance_date'];
                /** @var EmployeeAttendance $attendance */
                $attendance = $existingByKey->get($key) ?? new EmployeeAttendance;
                $attendance->fill($payload);
                $attendance->company_id = $employee->company_id;
                $attendance->employee_id = $employee->id;
                $attendance->deleted_at = null;
                $attendance->save();
            }
        }
    }

    /**
     * @param  EloquentCollection<int, Company>  $companies
     * @param  EloquentCollection<int, User>  $users
     * @return Collection<string, PayrollRun>
     */
    private function seedPayrollRuns(EloquentCollection $companies, EloquentCollection $users)
    {
        $existingByKey = PayrollRun::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (PayrollRun $run): string => $run->company_id.'|'.$run->period_date?->format('Y-m-d'));

        $userList = $users->values();
        $admin = $userList->firstWhere('email', 'admin@foodlab.test') ?? $userList->firstOrFail();

        $runs = collect();

        foreach ($companies as $index => $company) {
            /** @var User $approver */
            $approver = $index === 0 ? $admin : $userList[$index % $userList->count()];
            $periodDate = '2025-12-01';
            $key = $company->id.'|'.$periodDate;

            /** @var PayrollRun $run */
            $run = $existingByKey->get($key) ?? new PayrollRun;
            $run->company_id = $company->id;
            $run->code = 'PR-2025-12';
            $run->name = 'Payroll Desember 2025';
            $run->period_date = $periodDate;
            $run->status = PayrollRunStatus::APPROVED;
            $run->notes = 'Payroll periode Desember 2025';
            $run->approved_by ??= $approver->id;
            $run->approved_at ??= now();
            $run->deleted_at = null;
            $run->save();

            $runs->put($key, $run);
        }

        // Additional DRAFT payroll run on primary company for Nadia & Budi
        $primaryCompany = $companies->firstOrFail();
        $draftPeriod = '2026-01-01';
        $draftKey = $primaryCompany->id.'|'.$draftPeriod;
        /** @var PayrollRun $draftRun */
        $draftRun = $existingByKey->get($draftKey) ?? new PayrollRun;
        $draftRun->company_id = $primaryCompany->id;
        $draftRun->code = 'PR-2026-01';
        $draftRun->name = 'Payroll Januari 2026';
        $draftRun->period_date = $draftPeriod;
        $draftRun->status = PayrollRunStatus::DRAFT;
        $draftRun->notes = 'Payroll periode Januari 2026 (Draft)';
        $draftRun->approved_by = null;
        $draftRun->approved_at = null;
        $draftRun->deleted_at = null;
        $draftRun->save();

        $runs->put($draftKey, $draftRun);

        return $runs;
    }

    /**
     * @param  EloquentCollection<int, Employee>  $employees
     * @param  Collection<string, PayrollRun>  $runsByCompanyAndPeriod
     * @param  EloquentCollection<int, User>  $users
     */
    private function seedPayrollItems(
        Company $primaryCompany,
        EloquentCollection $employees,
        $runsByCompanyAndPeriod,
        EloquentCollection $users
    ): void {
        $employeesByNik = $employees->keyBy('nik_ktp');
        $userList = $users->values();
        $admin = $userList->firstWhere('email', 'admin@foodlab.test') ?? $userList->firstOrFail();

        $existingItemsByKey = PayrollItem::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (PayrollItem $item): string => $item->company_id.'|'.$item->payroll_run_id.'|'.$item->employee_id);

        $primaryDecRun = $runsByCompanyAndPeriod->get($primaryCompany->id.'|2025-12-01');
        $primaryJanRun = $runsByCompanyAndPeriod->get($primaryCompany->id.'|2026-01-01');

        $canonicalRows = [
            [
                'nik_ktp' => '3273021001900001',
                'payroll_group' => PayrollGroup::OFFICE,
                'bank_account_number' => '1310004500112',
                'base_salary' => 7500000.00,
                'bpjs_kesehatan' => 75000.00,
                'bpjs_ketenagakerjaan' => 150000.00,
                'bonus' => 1000000.00,
                'overtime' => 0.00,
                'deduction' => 200000.00,
                'thr' => 0.00,
                'pph21' => 325000.00,
                'notes' => 'Office Kepala Area (KS, KT, Bonus, Potongan, PPH 21)',
            ],
            [
                'nik_ktp' => '3273021001900002',
                'payroll_group' => PayrollGroup::OFFICE,
                'bank_account_number' => '1310004500223',
                'base_salary' => 5500000.00,
                'bpjs_kesehatan' => 55000.00,
                'bpjs_ketenagakerjaan' => 110000.00,
                'bonus' => 500000.00,
                'overtime' => 0.00,
                'deduction' => 100000.00,
                'thr' => 0.00,
                'pph21' => 150000.00,
                'notes' => 'Office SPV (KS, KT, Bonus, Potongan, PPH 21)',
            ],
            [
                'nik_ktp' => '3273021001900003',
                'payroll_group' => PayrollGroup::OFFICE,
                'bank_account_number' => '1310004500334',
                'base_salary' => 4500000.00,
                'bpjs_kesehatan' => 45000.00,
                'bpjs_ketenagakerjaan' => 90000.00,
                'bonus' => 250000.00,
                'overtime' => 0.00,
                'deduction' => 50000.00,
                'thr' => 0.00,
                'pph21' => 75000.00,
                'notes' => 'Office Lokasi (KS, KT, Bonus, Potongan, PPH 21)',
            ],
            [
                'nik_ktp' => '3273021001900004',
                'payroll_group' => PayrollGroup::OUTLET,
                'bank_account_number' => '1310004500445',
                'base_salary' => 3200000.00,
                'bpjs_kesehatan' => 0.00,
                'bpjs_ketenagakerjaan' => 0.00,
                'bonus' => 0.00,
                'overtime' => 0.00,
                'deduction' => 0.00,
                'thr' => 0.00,
                'pph21' => 0.00,
                'notes' => 'Outlet gaji pokok saja',
            ],
            [
                'nik_ktp' => '3273021001900005',
                'payroll_group' => PayrollGroup::OUTLET,
                'bank_account_number' => null,
                'base_salary' => 3000000.00,
                'bpjs_kesehatan' => 0.00,
                'bpjs_ketenagakerjaan' => 0.00,
                'bonus' => 0.00,
                'overtime' => 0.00,
                'deduction' => 0.00,
                'thr' => 0.00,
                'pph21' => 0.00,
                'notes' => 'Outlet gaji pokok saja (rekening belum tercatat)',
            ],
        ];

        $canonicalNiks = [];
        foreach ($canonicalRows as $row) {
            $canonicalNiks[] = $row['nik_ktp'];
            /** @var Employee $employee */
            $employee = $employeesByNik->get($row['nik_ktp']);
            $this->upsertPayrollItem($existingItemsByKey, $primaryDecRun, $employee, [
                'payroll_group' => $row['payroll_group'],
                'attendance_days' => 25,
                'bank_account_number' => $row['bank_account_number'],
                'base_salary' => $row['base_salary'],
                'bpjs_kesehatan' => $row['bpjs_kesehatan'],
                'bpjs_ketenagakerjaan' => $row['bpjs_ketenagakerjaan'],
                'bonus' => $row['bonus'],
                'overtime' => $row['overtime'],
                'deduction' => $row['deduction'],
                'thr' => $row['thr'],
                'pph21' => $row['pph21'],
                'status' => PayrollItemStatus::FINALIZED,
                'notes' => $row['notes'],
                'finalized_by' => $admin->id,
                'finalized_at' => now(),
            ]);
        }

        // Nadia & Budi on January DRAFT run
        foreach (['3273011504960001', '3273012208920002'] as $draftIndex => $nik) {
            $canonicalNiks[] = $nik;
            /** @var Employee $employee */
            $employee = $employeesByNik->get($nik);
            $baseSalary = $draftIndex === 0 ? 5500000.00 : 8500000.00;
            $this->upsertPayrollItem($existingItemsByKey, $primaryJanRun, $employee, [
                'payroll_group' => PayrollGroup::OFFICE,
                'attendance_days' => 22,
                'bank_account_number' => '13100099000'.($draftIndex + 1),
                'base_salary' => $baseSalary,
                'bpjs_kesehatan' => round($baseSalary * 0.01, 2),
                'bpjs_ketenagakerjaan' => round($baseSalary * 0.02, 2),
                'bonus' => 250000.00,
                'overtime' => 150000.00,
                'deduction' => 0.00,
                'thr' => 0.00,
                'pph21' => 100000.00,
                'status' => PayrollItemStatus::DRAFT,
                'notes' => 'Draft payroll periode Januari 2026',
                'finalized_by' => null,
                'finalized_at' => null,
            ]);
        }

        // Remaining 100 employees on their company's December 2025 APPROVED run
        $generatedCounter = 0;
        foreach ($employees as $employee) {
            if (in_array($employee->nik_ktp, $canonicalNiks, true)) {
                continue;
            }

            $generatedCounter++;
            /** @var PayrollRun|null $run */
            $run = $runsByCompanyAndPeriod->get($employee->company_id.'|2025-12-01');
            if ($run === null) {
                continue;
            }

            /** @var User $finalizer */
            $finalizer = $userList[$generatedCounter % $userList->count()];
            $baseSalary = round(4200000.0 + ($generatedCounter * 50000.0), 2);
            $bpjsKes = round($baseSalary * 0.01, 2);
            $bpjsTk = round($baseSalary * 0.02, 2);
            $bonus = ($generatedCounter % 2 === 0) ? 300000.0 : 150000.0;
            $overtime = ($generatedCounter % 3) * 100000.0;
            $deduction = ($generatedCounter % 4 === 0) ? 50000.0 : 0.0;
            $pph21 = round($baseSalary * 0.025, 2);

            $this->upsertPayrollItem($existingItemsByKey, $run, $employee, [
                'payroll_group' => $generatedCounter % 5 === 0 ? PayrollGroup::OUTLET : PayrollGroup::OFFICE,
                'attendance_days' => 24 + ($generatedCounter % 2),
                'bank_account_number' => sprintf('13100088%05d', $generatedCounter),
                'base_salary' => $baseSalary,
                'bpjs_kesehatan' => $bpjsKes,
                'bpjs_ketenagakerjaan' => $bpjsTk,
                'bonus' => $bonus,
                'overtime' => $overtime,
                'deduction' => $deduction,
                'thr' => 0.00,
                'pph21' => $pph21,
                'status' => PayrollItemStatus::FINALIZED,
                'notes' => sprintf('Payroll karyawan #%03d periode Desember 2025', $generatedCounter),
                'finalized_by' => $finalizer->id,
                'finalized_at' => now(),
            ]);
        }

        foreach ($runsByCompanyAndPeriod as $run) {
            PayrollItemService::syncPayrollRunTotals($run);
        }
    }

    /**
     * @param  EloquentCollection<int, PayrollItem>  $existingByKey
     * @param  array<string, mixed>  $attributes
     */
    private function upsertPayrollItem(
        EloquentCollection $existingByKey,
        PayrollRun $run,
        Employee $employee,
        array $attributes
    ): void {
        $totalNet = round(
            ($attributes['base_salary'] + $attributes['bonus'] + $attributes['overtime'] + $attributes['thr'])
            - ($attributes['bpjs_kesehatan'] + $attributes['bpjs_ketenagakerjaan'] + $attributes['deduction'] + $attributes['pph21']),
            2
        );

        $key = $run->company_id.'|'.$run->id.'|'.$employee->id;
        /** @var PayrollItem $item */
        $item = $existingByKey->get($key) ?? new PayrollItem;
        $item->company_id = $run->company_id;
        $item->payroll_run_id = $run->id;
        $item->employee_id = $employee->id;
        $item->employee_position_id = $employee->employee_position_id;
        $item->payroll_group = $attributes['payroll_group'];
        $item->attendance_days = $attributes['attendance_days'];
        $item->bank_account_number = $attributes['bank_account_number'];
        $item->base_salary = $attributes['base_salary'];
        $item->bpjs_kesehatan = $attributes['bpjs_kesehatan'];
        $item->bpjs_ketenagakerjaan = $attributes['bpjs_ketenagakerjaan'];
        $item->bonus = $attributes['bonus'];
        $item->overtime = $attributes['overtime'];
        $item->deduction = $attributes['deduction'];
        $item->thr = $attributes['thr'];
        $item->pph21 = $attributes['pph21'];
        $item->total_net = $totalNet;
        $item->status = $attributes['status'];
        $item->notes = $attributes['notes'];
        $item->finalized_by = $attributes['finalized_by'];
        $item->finalized_at ??= $attributes['finalized_at'];
        if ($attributes['finalized_at'] === null) {
            $item->finalized_at = null;
        }
        $item->deleted_at = null;
        $item->save();
        $existingByKey->put($key, $item);
    }

    /**
     * @param  EloquentCollection<int, Company>  $companies
     * @param  EloquentCollection<int, PacketVendor>  $packetVendors
     * @return EloquentCollection<int, Item>
     */
    private function seedCpoItems(EloquentCollection $companies, EloquentCollection $packetVendors): EloquentCollection
    {
        $primaryCompany = $companies->firstOrFail();
        $primaryVendor = $packetVendors->firstOrFail();

        $existingByCodeKey = Item::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (Item $item): string => ($item->company_id ?? 'v'.$item->packet_vendor_id).'|'.$item->code);

        $entries = [
            ['company_id' => $primaryCompany->id, 'packet_vendor_id' => null, 'code' => 'ITM-001', 'name' => 'Apple', 'type' => ItemType::Bahan, 'weight' => 1.00],
            ['company_id' => $primaryCompany->id, 'packet_vendor_id' => null, 'code' => 'ITM-002', 'name' => 'Banana', 'type' => ItemType::Bahan, 'weight' => 1.50],
            ['company_id' => $primaryCompany->id, 'packet_vendor_id' => null, 'code' => 'ITM-003', 'name' => 'Orange', 'type' => ItemType::Bahan, 'weight' => 1.25],
            ['company_id' => $primaryCompany->id, 'packet_vendor_id' => null, 'code' => 'ITM-004', 'name' => 'Jackfruit', 'type' => ItemType::Bahan, 'weight' => 2.50],
            ['company_id' => $primaryCompany->id, 'packet_vendor_id' => null, 'code' => 'ITM-005', 'name' => 'Blender Lab', 'type' => ItemType::Kelengkapan, 'weight' => 3.50],
            ['company_id' => $primaryCompany->id, 'packet_vendor_id' => null, 'code' => 'ITM-006', 'name' => 'Timbangan Digital', 'type' => ItemType::Sarpras, 'weight' => 2.00],
            ['company_id' => null, 'packet_vendor_id' => $primaryVendor->id, 'code' => 'VND-ITM-001', 'name' => 'Kemasan Vendor A', 'type' => ItemType::Kelengkapan, 'weight' => 0.50],
        ];

        $companyList = $companies->values();
        for ($i = 1; $i <= self::MIN_SEED_ROWS; $i++) {
            /** @var Company $company */
            $company = $companyList[($i - 1) % $companyList->count()];
            $entries[] = [
                'company_id' => $company->id,
                'packet_vendor_id' => null,
                'code' => sprintf('ITM-%04d', $i + 6),
                'name' => $i % 2 === 0
                    ? sprintf('Kelengkapan Uji %03d', $i)
                    : sprintf('Bahan Baku Uji %03d', $i),
                'type' => $i % 2 === 0 ? ItemType::Kelengkapan : ItemType::Bahan,
                'weight' => round(0.5 + (($i % 10) * 0.25), 2),
            ];
        }

        $items = new EloquentCollection;
        foreach ($entries as $entry) {
            $ownerKey = $entry['company_id'] ?? ('v'.$entry['packet_vendor_id']);
            $key = $ownerKey.'|'.$entry['code'];
            /** @var Item $item */
            $item = $existingByCodeKey->get($key) ?? new Item;
            $item->company_owner_id = $entry['company_id'] ?? $primaryCompany->id;
            $item->company_id = $entry['company_id'];
            $item->packet_vendor_id = $entry['packet_vendor_id'];
            $item->code = $entry['code'];
            $item->name = $entry['name'];
            $item->type = $entry['type'];
            $item->weight = $entry['weight'];
            $item->deleted_at = null;
            $item->save();
            $items->push($item);
        }

        return $items;
    }

    /**
     * @return EloquentCollection<int, Packet>
     */
    private function seedCpoPackets(Company $primaryCompany): EloquentCollection
    {
        $existingByName = Packet::query()->withTrashed()->get()->keyBy('name');

        $names = ['Paket A', 'Paket B'];
        for ($i = 1; $i <= self::MIN_SEED_ROWS; $i++) {
            $names[] = sprintf('Paket Uji %03d', $i);
        }

        $packets = new EloquentCollection;
        foreach ($names as $name) {
            /** @var Packet $packet */
            $packet = $existingByName->get($name) ?? new Packet;
            $packet->company_owner_id = $primaryCompany->id;
            $packet->name = $name;
            $packet->deleted_at = null;
            $packet->save();
            $packets->push($packet);
        }

        return $packets;
    }

    /**
     * @return EloquentCollection<int, PacketVendor>
     */
    private function seedCpoPacketVendors(Company $primaryCompany): EloquentCollection
    {
        $existingByName = PacketVendor::query()->withTrashed()->get()->keyBy('name');

        $names = ['Vendor A', 'Vendor B'];
        for ($i = 1; $i <= self::MIN_SEED_ROWS; $i++) {
            $names[] = sprintf('Vendor Paket %03d', $i);
        }

        $packetVendors = new EloquentCollection;
        $vendorTypes = PacketVendorType::cases();
        foreach ($names as $index => $name) {
            /** @var PacketVendor $packetVendor */
            $packetVendor = $existingByName->get($name) ?? new PacketVendor;
            $packetVendor->company_owner_id = $primaryCompany->id;
            $packetVendor->name = $name;
            $packetVendor->type = $vendorTypes[$index % count($vendorTypes)];
            $packetVendor->deleted_at = null;
            $packetVendor->save();
            $packetVendors->push($packetVendor);
        }

        return $packetVendors;
    }

    /**
     * @return EloquentCollection<int, PacketCategory>
     */
    private function seedCpoPacketCategories(Company $primaryCompany): EloquentCollection
    {
        $existingByName = PacketCategory::query()->withTrashed()->get()->keyBy('name');

        $names = ['Kategori A', 'Kategori B'];
        for ($i = 1; $i <= self::MIN_SEED_ROWS; $i++) {
            $names[] = sprintf('Kategori Paket %03d', $i);
        }

        $packetCategories = new EloquentCollection;
        foreach ($names as $name) {
            /** @var PacketCategory $packetCategory */
            $packetCategory = $existingByName->get($name) ?? new PacketCategory;
            $packetCategory->company_owner_id = $primaryCompany->id;
            $packetCategory->name = $name;
            $packetCategory->deleted_at = null;
            $packetCategory->save();
            $packetCategories->push($packetCategory);
        }

        return $packetCategories;
    }

    /**
     * @param  EloquentCollection<int, Item>  $items
     * @param  EloquentCollection<int, Packet>  $packets
     * @return EloquentCollection<int, ItemPacket>
     */
    private function seedCpoItemPackets(
        Company $primaryCompany,
        EloquentCollection $items,
        EloquentCollection $packets
    ): EloquentCollection {
        $packetsByName = $packets->keyBy('name');
        $primaryItemsByName = $items
            ->where('company_id', $primaryCompany->id)
            ->keyBy('name');

        $existingByKey = ItemPacket::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (ItemPacket $ip): string => ($ip->company_id ?? 'v'.$ip->packet_vendor_id).'|'.$ip->packet_id.'|'.$ip->item_id);

        $seededItemPackets = new EloquentCollection;

        $canonicalMappings = [
            'Paket A' => [
                ['item' => 'Apple', 'quantity' => 1],
                ['item' => 'Banana', 'quantity' => 1],
                ['item' => 'Orange', 'quantity' => 1],
            ],
            'Paket B' => [
                ['item' => 'Apple', 'quantity' => 1],
                ['item' => 'Jackfruit', 'quantity' => 1],
                ['item' => 'Blender Lab', 'quantity' => 1],
            ],
        ];

        foreach ($canonicalMappings as $packetName => $entries) {
            $packet = $packetsByName->get($packetName);
            if ($packet === null) {
                continue;
            }

            foreach ($entries as $entry) {
                $item = $primaryItemsByName->get($entry['item']);
                if ($item === null) {
                    continue;
                }

                $seededItemPackets->push($this->upsertItemPacket($existingByKey, $primaryCompany->id, null, $packet->id, $item->id, $entry['quantity']));
            }
        }

        $generatedPackets = $packets
            ->reject(fn (Packet $packet): bool => in_array($packet->name, ['Paket A', 'Paket B'], true))
            ->values();

        $canonicalCodes = ['ITM-001', 'ITM-002', 'ITM-003', 'ITM-004', 'ITM-005', 'ITM-006'];
        $generatedIndex = 0;

        foreach ($items as $item) {
            if (in_array($item->code, $canonicalCodes, true)) {
                continue;
            }

            /** @var Packet $packet */
            $packet = $generatedPackets[$generatedIndex % $generatedPackets->count()];
            $seededItemPackets->push($this->upsertItemPacket(
                $existingByKey,
                $item->company_id,
                $item->packet_vendor_id,
                $packet->id,
                $item->id,
                ($generatedIndex % 5) + 1
            ));
            $generatedIndex++;
        }

        return $seededItemPackets;
    }

    /**
     * @param  EloquentCollection<int, ItemPacket>  $existingByKey
     */
    private function upsertItemPacket(
        EloquentCollection $existingByKey,
        ?int $companyId,
        ?int $packetVendorId,
        int $packetId,
        int $itemId,
        int $quantity
    ): ItemPacket {
        $ownerKey = $companyId ?? ('v'.$packetVendorId);
        $key = $ownerKey.'|'.$packetId.'|'.$itemId;
        /** @var ItemPacket $itemPacket */
        $itemPacket = $existingByKey->get($key) ?? new ItemPacket;
        $itemPacket->company_owner_id = $companyId ?? 1;
        $itemPacket->company_id = $companyId;
        $itemPacket->packet_vendor_id = $packetVendorId;
        $itemPacket->packet_id = $packetId;
        $itemPacket->item_id = $itemId;
        $itemPacket->quantity = $quantity;
        $itemPacket->deleted_at = null;
        $itemPacket->save();
        $existingByKey->put($key, $itemPacket);

        return $itemPacket;
    }

    /**
     * @param  EloquentCollection<int, PacketVendor>  $packetVendors
     * @param  EloquentCollection<int, PacketCategory>  $packetCategories
     * @param  EloquentCollection<int, ItemPacket>  $itemPackets
     * @return EloquentCollection<int, DefaultPackage>
     */
    private function seedCpoDefaultPackages(
        Company $primaryCompany,
        EloquentCollection $packetVendors,
        EloquentCollection $packetCategories,
        EloquentCollection $itemPackets
    ): EloquentCollection {
        $existingByKey = DefaultPackage::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (DefaultPackage $dp): string => implode('|', [
                $dp->brand_name,
                $dp->company_id !== null ? 'c'.$dp->company_id : 'v'.$dp->packet_vendor_id,
                $dp->packet_category_id,
                $dp->item_packet_id ?? $dp->packet_id ?? '',
            ]));

        $canonicalVendor = $packetVendors->firstWhere('name', 'Vendor A') ?? $packetVendors->firstOrFail();
        $canonicalCategory = $packetCategories->firstWhere('name', 'Kategori A') ?? $packetCategories->firstOrFail();
        $canonicalItemPacket = $itemPackets
            ->first(fn (ItemPacket $ip): bool => (int) $ip->company_id === (int) $primaryCompany->id)
            ?? $itemPackets->firstOrFail();

        $seeded = new EloquentCollection;

        $seeded->push($this->upsertDefaultPackage(
            $existingByKey,
            'Brand A',
            null,
            $canonicalVendor->id,
            $canonicalCategory->id,
            (int) $canonicalItemPacket->packet_id,
            $canonicalItemPacket->id,
            15000.00,
            8.00
        ));

        $seeded->push($this->upsertDefaultPackage(
            $existingByKey,
            'Brand Internal A',
            $primaryCompany->id,
            null,
            $canonicalCategory->id,
            (int) $canonicalItemPacket->packet_id,
            $canonicalItemPacket->id,
            18000.00,
            25.00
        ));

        $vendorList = $packetVendors->values();
        $categoryList = $packetCategories->values();
        $itemPacketList = $itemPackets->values();
        $sampleWeights = [8.00, 15.00, 60.00, 150.00, 350.00];

        for ($i = 1; $i <= self::MIN_SEED_ROWS; $i++) {
            /** @var PacketVendor $pktVendor */
            $pktVendor = $vendorList[($i - 1) % $vendorList->count()];
            /** @var PacketCategory $pktCategory */
            $pktCategory = $categoryList[($i - 1) % $categoryList->count()];
            /** @var ItemPacket $itemPacket */
            $itemPacket = $itemPacketList[($i - 1) % $itemPacketList->count()];

            $seeded->push($this->upsertDefaultPackage(
                $existingByKey,
                sprintf('Brand Paket %03d', $i),
                null,
                $pktVendor->id,
                $pktCategory->id,
                (int) $itemPacket->packet_id,
                $itemPacket->id,
                round(10000.00 + ($i * 2500.00), 2),
                $sampleWeights[($i - 1) % count($sampleWeights)]
            ));
        }

        return $seeded;
    }

    /**
     * @param  EloquentCollection<int, DefaultPackage>  $existingByKey
     */
    private function upsertDefaultPackage(
        EloquentCollection $existingByKey,
        string $brandName,
        ?int $companyId,
        ?int $packetVendorId,
        int $packetCategoryId,
        int $packetId,
        ?int $itemPacketId,
        float $price,
        float $weight = 0.0
    ): DefaultPackage {
        $ownerKey = $companyId !== null ? 'c'.$companyId : 'v'.$packetVendorId;
        $key = implode('|', [
            $brandName,
            $ownerKey,
            $packetCategoryId,
            $itemPacketId ?? $packetId,
        ]);

        /** @var DefaultPackage $defaultPackage */
        $defaultPackage = $existingByKey->get($key) ?? new DefaultPackage([
            'brand_name' => $brandName,
            'company_id' => $companyId,
            'packet_vendor_id' => $packetVendorId,
            'packet_category_id' => $packetCategoryId,
            'packet_id' => $packetId,
            'item_packet_id' => $itemPacketId,
        ]);
        $defaultPackage->company_owner_id = $companyId ?? 1;
        $defaultPackage->company_id = $companyId;
        $defaultPackage->packet_vendor_id = $packetVendorId;
        $defaultPackage->packet_id = $packetId;
        $defaultPackage->price = $price;
        $defaultPackage->weight = $weight;
        $defaultPackage->deleted_at = null;
        $defaultPackage->save();
        $existingByKey->put($key, $defaultPackage);

        return $defaultPackage;
    }

    /**
     * @param  EloquentCollection<int, DefaultPackage>  $defaultPackages
     * @param  EloquentCollection<int, Item>  $items
     */
    private function seedCpoIngredients(
        Company $primaryCompany,
        EloquentCollection $defaultPackages,
        EloquentCollection $items
    ): void {
        $existingByKey = Ingredient::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (Ingredient $ing): string => $ing->default_package_id.'|'.$ing->item_id);

        $firstDefaultPackage = $defaultPackages->firstOrFail();
        $firstItem = $items->firstOrFail();

        $this->upsertIngredient($existingByKey, $firstDefaultPackage->company_owner_id ?? $primaryCompany->id, $firstDefaultPackage->id, $firstItem->id, 1.00);

        $dpList = $defaultPackages->values();
        $itemList = $items->values();

        for ($i = 1; $i <= self::MIN_SEED_ROWS; $i++) {
            /** @var DefaultPackage $dp */
            $dp = $dpList[($i - 1) % $dpList->count()];
            /** @var Item $item */
            $item = $itemList[$i % $itemList->count()];

            $this->upsertIngredient(
                $existingByKey,
                $dp->company_owner_id ?? $primaryCompany->id,
                $dp->id,
                $item->id,
                round(1500.00 + ($i * 500.00), 2)
            );
        }
    }

    /**
     * @param  EloquentCollection<int, Ingredient>  $existingByKey
     */
    private function upsertIngredient(
        EloquentCollection $existingByKey,
        int $companyOwnerId,
        int $defaultPackageId,
        int $itemId,
        float $price
    ): void {
        $key = $defaultPackageId.'|'.$itemId;
        /** @var Ingredient $ingredient */
        $ingredient = $existingByKey->get($key) ?? new Ingredient([
            'default_package_id' => $defaultPackageId,
            'item_id' => $itemId,
        ]);
        $ingredient->company_owner_id = $companyOwnerId;
        $ingredient->price = $price;
        $ingredient->deleted_at = null;
        $ingredient->save();
        $existingByKey->put($key, $ingredient);
    }

    /**
     * @return EloquentCollection<int, Expedition>
     */
    private function seedCmoExpeditions(Company $primaryCompany): EloquentCollection
    {
        $existingByKey = Expedition::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (Expedition $expedition): string => ($expedition->company_owner_id ?? '').'|'.$expedition->name);

        $entries = [
            ['name' => 'JNE', 'delivery_fee' => 15000.00],
            ['name' => 'J&T', 'delivery_fee' => 0.00],
            ['name' => 'SiCepat', 'delivery_fee' => 13500.00],
            ['name' => 'Internal Kurir', 'delivery_fee' => 0.00],
        ];

        for ($i = 1; $i <= self::MIN_SEED_ROWS; $i++) {
            $entries[] = [
                'name' => sprintf('Ekspedisi Uji %03d', $i),
                'delivery_fee' => round(10000.00 + ($i * 2500.00), 2),
            ];
        }

        $seeded = new EloquentCollection;

        foreach ($entries as $entry) {
            $key = $primaryCompany->id.'|'.$entry['name'];
            /** @var Expedition $expedition */
            $expedition = $existingByKey->get($key) ?? new Expedition([
                'company_owner_id' => $primaryCompany->id,
                'name' => $entry['name'],
            ]);
            $expedition->delivery_fee = $entry['delivery_fee'];
            $expedition->deleted_at = null;
            $expedition->save();
            $existingByKey->put($key, $expedition);
            $seeded->push($expedition);
        }

        return $seeded;
    }

    /**
     * @param  EloquentCollection<int, Expedition>  $expeditions
     */
    private function seedCmoExpeditionDeliveryFees(EloquentCollection $expeditions): void
    {
        /** @var Expedition|null $jntExpedition */
        $jntExpedition = $expeditions->firstWhere('name', 'J&T');
        if ($jntExpedition === null) {
            return;
        }

        $datasetPath = database_path('seeders/data/jnt_karanganyar_fast_track_rates.json');
        if (! file_exists($datasetPath)) {
            return;
        }

        $decoded = json_decode((string) file_get_contents($datasetPath), true);
        if (! is_array($decoded) || ! isset($decoded['brackets'], $decoded['rates'])) {
            return;
        }

        $provinsiIdsByCode = Provinsi::query()->pluck('id', 'code');
        $kabupatenIdsByCode = KabupatenKota::query()->pluck('id', 'code');

        $existingByKey = ExpeditionDeliveryFee::query()
            ->withTrashed()
            ->where('expedition_id', $jntExpedition->id)
            ->get()
            ->keyBy(fn (ExpeditionDeliveryFee $fee): string => implode('|', [
                (string) $fee->provinsi_id,
                $fee->kabupaten_kota_id !== null ? (string) $fee->kabupaten_kota_id : 'null',
                number_format((float) $fee->min_weight, 2, '.', ''),
                $fee->max_weight !== null ? number_format((float) $fee->max_weight, 2, '.', '') : 'null',
            ]));

        $now = now()->toDateTimeString();
        $toInsert = [];
        $brackets = $decoded['brackets'];

        foreach ($decoded['rates'] as $rateRow) {
            $provId = $provinsiIdsByCode->get((string) ($rateRow['provinsi_code'] ?? ''));
            if ($provId === null) {
                continue;
            }

            $kabCode = $rateRow['kabupaten_kota_code'] ?? null;
            $kabId = $kabCode !== null ? $kabupatenIdsByCode->get((string) $kabCode) : null;
            if ($kabCode !== null && $kabId === null) {
                continue;
            }

            $fees = $rateRow['fees'] ?? [];
            $estimasi = $rateRow['estimasi'] ?? null;

            foreach ($brackets as $idx => $bracket) {
                if (! isset($fees[$idx])) {
                    continue;
                }

                $minWeight = round((float) $bracket['min_weight'], 2);
                $maxWeight = $bracket['max_weight'] !== null ? round((float) $bracket['max_weight'], 2) : null;
                $deliveryFee = round((float) $fees[$idx], 2);

                $key = implode('|', [
                    (string) $provId,
                    $kabId !== null ? (string) $kabId : 'null',
                    number_format($minWeight, 2, '.', ''),
                    $maxWeight !== null ? number_format($maxWeight, 2, '.', '') : 'null',
                ]);

                /** @var ExpeditionDeliveryFee|null $existing */
                $existing = $existingByKey->get($key);
                if ($existing !== null) {
                    $needsUpdate = abs((float) $existing->delivery_fee - $deliveryFee) > 0.009
                        || $existing->estimasi !== $estimasi
                        || $existing->deleted_at !== null;
                    if ($needsUpdate) {
                        $existing->delivery_fee = $deliveryFee;
                        $existing->estimasi = $estimasi;
                        $existing->deleted_at = null;
                        $existing->save();
                    }

                    continue;
                }

                $toInsert[] = [
                    'expedition_id' => (int) $jntExpedition->id,
                    'provinsi_id' => (int) $provId,
                    'kabupaten_kota_id' => $kabId !== null ? (int) $kabId : null,
                    'min_weight' => $minWeight,
                    'max_weight' => $maxWeight,
                    'delivery_fee' => $deliveryFee,
                    'estimasi' => $estimasi,
                    'created_at' => $now,
                    'updated_at' => $now,
                    'deleted_at' => null,
                ];
            }
        }

        foreach (array_chunk($toInsert, 300) as $chunk) {
            DB::table('expedition_delivery_fees')->insert($chunk);
        }
    }

    /**
     * @param  EloquentCollection<int, DefaultPackage>  $defaultPackages
     * @param  EloquentCollection<int, Expedition>  $expeditions
     * @return EloquentCollection<int, PaymentPacket>
     */
    private function seedCmoPaymentPackets(
        Company $primaryCompany,
        EloquentCollection $defaultPackages,
        EloquentCollection $expeditions
    ): EloquentCollection {
        $kelurahan = Kelurahan::query()
            ->with('kecamatan.kabupatenKota')
            ->where('code', '32.73.01.1001')
            ->first()
            ?? Kelurahan::query()->with('kecamatan.kabupatenKota')->firstOrFail();

        $kecamatan = $kelurahan->kecamatan;
        $kabupatenKota = $kecamatan->kabupatenKota;
        $provinsiId = (int) $kabupatenKota->provinsi_id;

        $firstPackage = $defaultPackages->firstOrFail();
        $firstExpedition = $expeditions->firstOrFail();

        $existingByKey = PaymentPacket::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (PaymentPacket $packet): string => $packet->company_owner_id.'|'.$packet->nik.'|'.($packet->payment_type instanceof PaymentType ? $packet->payment_type->value : (string) $packet->payment_type));

        $entries = [
            [
                'payment_type' => PaymentType::Dp,
                'nik' => '3273010101900001',
                'name' => 'Budi Santoso',
                'jenis_kelamin' => 'Laki-laki',
                'email' => 'budi.santoso@example.com',
                'phone_number' => '081234567801',
                'wa_number' => '081234567801',
                'send_address' => 'Jl. Merdeka No. 10, Bandung',
                'latitude_longitude' => '-6.917464, 107.619123',
                'expedition_id' => $firstExpedition->id,
            ],
            [
                'payment_type' => PaymentType::Pelunasan,
                'nik' => '3273010101920002',
                'name' => 'Siti Rahmawati',
                'jenis_kelamin' => 'Perempuan',
                'email' => 'siti.rahmawati@example.com',
                'phone_number' => '081234567802',
                'wa_number' => '081234567802',
                'send_address' => 'Jl. Asia Afrika No. 25, Bandung',
                'latitude_longitude' => '-6.921857, 107.607058',
                'expedition_id' => $firstExpedition->id,
            ],
            [
                'payment_type' => PaymentType::LangsungLunas,
                'nik' => '3273010101950003',
                'name' => 'Agus Wijaya',
                'jenis_kelamin' => 'Laki-laki',
                'email' => 'agus.wijaya@example.com',
                'phone_number' => '081234567803',
                'wa_number' => null,
                'send_address' => 'Jl. Braga No. 88, Bandung',
                'latitude_longitude' => null,
                'expedition_id' => null,
            ],
            [
                'payment_type' => PaymentType::Pelunasan,
                'nik' => '3273010101930004',
                'name' => 'Dewi Lestari',
                'jenis_kelamin' => 'Perempuan',
                'email' => 'dewi.lestari@example.com',
                'phone_number' => '081234567804',
                'wa_number' => '081234567804',
                'send_address' => 'Jl. Dago No. 45, Bandung',
                'latitude_longitude' => '-6.890210, 107.613410',
                'expedition_id' => $firstExpedition->id,
            ],
            [
                'payment_type' => PaymentType::LangsungLunas,
                'nik' => '3273010101940005',
                'name' => 'Hendra Kusuma',
                'jenis_kelamin' => 'Laki-laki',
                'email' => 'hendra.kusuma@example.com',
                'phone_number' => '081234567805',
                'wa_number' => '081234567805',
                'send_address' => 'Jl. Riau No. 112, Bandung',
                'latitude_longitude' => '-6.906520, 107.624890',
                'expedition_id' => $firstExpedition->id,
            ],
        ];

        $seeded = new EloquentCollection;

        foreach ($entries as $entry) {
            $key = $primaryCompany->id.'|'.$entry['nik'].'|'.$entry['payment_type']->value;
            /** @var PaymentPacket $packet */
            $packet = $existingByKey->get($key) ?? new PaymentPacket([
                'company_owner_id' => $primaryCompany->id,
                'nik' => $entry['nik'],
                'payment_type' => $entry['payment_type'],
            ]);

            $packet->default_package_id = $firstPackage->id;
            $packet->expedition_id = $entry['expedition_id'];
            $packet->name = $entry['name'];
            $packet->jenis_kelamin = $entry['jenis_kelamin'];
            $packet->email = $entry['email'];
            $packet->phone_number = $entry['phone_number'];
            $packet->wa_number = $entry['wa_number'];
            $packet->send_address = $entry['send_address'];
            $packet->provinsi_id = $provinsiId;
            $packet->kabupaten_kota_id = $kabupatenKota->id;
            $packet->kecamatan_id = $kecamatan->id;
            $packet->kelurahan_id = $kelurahan->id;
            $packet->latitude_longitude = $entry['latitude_longitude'];
            $packet->deleted_at = null;
            $packet->save();

            $existingByKey->put($key, $packet);
            $seeded->push($packet);
        }

        return $seeded;
    }

    /**
     * @param  EloquentCollection<int, PaymentPacket>  $paymentPackets
     * @param  EloquentCollection<int, Item>  $items
     */
    private function seedCmoPaymentPacketItems(
        Company $primaryCompany,
        EloquentCollection $paymentPackets,
        EloquentCollection $items
    ): void {
        $ownerItems = $items
            ->filter(fn (Item $item): bool => $item->company_owner_id === null || (int) $item->company_owner_id === (int) $primaryCompany->id)
            ->values();

        if ($ownerItems->isEmpty()) {
            $ownerItems = $items->values();
        }

        $existingByKey = PaymentPacketItem::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (PaymentPacketItem $line): string => $line->payment_packet_id.'|'.$line->item_id.'|'.($line->is_addition ? '1' : '0'));

        foreach ($paymentPackets->values() as $index => $packet) {
            /** @var Item $item */
            $item = $ownerItems[$index % $ownerItems->count()];
            $quantity = $index + 1;
            $price = round(25000.00 + ($index * 15000.00), 2);
            $total = round($quantity * $price, 2);

            $key = $packet->id.'|'.$item->id.'|0';
            /** @var PaymentPacketItem $line */
            $line = $existingByKey->get($key) ?? new PaymentPacketItem([
                'payment_packet_id' => $packet->id,
                'item_id' => $item->id,
                'is_addition' => false,
            ]);

            $line->quantity = $quantity;
            $line->price = $price;
            $line->total = $total;
            $line->deleted_at = null;
            $line->save();

            $existingByKey->put($key, $line);
        }
    }

    /**
     * @param  EloquentCollection<int, PaymentPacket>  $paymentPackets
     */
    private function seedCmoPaymentPacketInvoices(
        Company $primaryCompany,
        EloquentCollection $paymentPackets
    ): void {
        $paymentPackets->load(['defaultPackage', 'expedition']);

        $existingByKey = PaymentPacketInvoice::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (PaymentPacketInvoice $invoice): string => $invoice->company_owner_id.'|'.$invoice->order_id);

        $presets = [
            [
                'order_id' => 'INV-CMO-DP-0001',
                'payment_status' => PaymentInvoiceStatus::Paid,
                'bank' => 'BCA',
                'va_number' => '880012340001',
                'expires_at' => now()->addDays(2),
                'paid_at' => now()->subHours(4),
            ],
            [
                'order_id' => 'INV-CMO-PL-0002',
                'payment_status' => PaymentInvoiceStatus::Pending,
                'bank' => 'Mandiri',
                'va_number' => '880012340002',
                'expires_at' => now()->addDay(),
                'paid_at' => null,
            ],
            [
                'order_id' => 'INV-CMO-LL-0003',
                'payment_status' => PaymentInvoiceStatus::Expired,
                'bank' => 'BNI',
                'va_number' => '880012340003',
                'expires_at' => now()->subDay(),
                'paid_at' => null,
            ],
            [
                'order_id' => 'INV-CMO-PL-0004',
                'payment_status' => PaymentInvoiceStatus::Paid,
                'bank' => 'BCA',
                'va_number' => '880012340004',
                'expires_at' => now()->addDays(2),
                'paid_at' => now()->subHours(2),
            ],
            [
                'order_id' => 'INV-CMO-LL-0005',
                'payment_status' => PaymentInvoiceStatus::Paid,
                'bank' => 'BRI',
                'va_number' => '880012340005',
                'expires_at' => now()->addDays(2),
                'paid_at' => now()->subHour(),
            ],
        ];

        foreach ($paymentPackets->values() as $index => $packet) {
            $preset = $presets[$index % count($presets)];
            $orderId = $index < count($presets)
                ? $preset['order_id']
                : sprintf('INV-CMO-%04d', $index + 1);

            $package = $packet->defaultPackage;
            $packagePrice = round((float) ($package?->price ?? 0), 2);
            $deliveryFee = $packet->expedition_id !== null
                ? app(ExpeditionDeliveryFeeService::class)->resolveDeliveryFee(
                    (int) $packet->expedition_id,
                    (int) $packet->provinsi_id,
                    $packet->kabupaten_kota_id !== null ? (int) $packet->kabupaten_kota_id : null,
                    (float) ($package?->weight ?? 0),
                    $packet->expedition
                )['delivery_fee']
                : 0.0;
            $grossAmount = round($packagePrice + $deliveryFee, 2);

            $key = $primaryCompany->id.'|'.$orderId;
            /** @var PaymentPacketInvoice $invoice */
            $invoice = $existingByKey->get($key) ?? new PaymentPacketInvoice([
                'company_owner_id' => $primaryCompany->id,
                'order_id' => $orderId,
            ]);

            $invoice->payment_packet_id = $packet->id;
            $invoice->default_package_id = $packet->default_package_id;
            $invoice->default_package_name = (string) ($package?->brand_name ?? 'Paket Standar');
            $invoice->default_package_price = $packagePrice;
            $invoice->expedition_delivery_fee = $deliveryFee;
            $invoice->payment_status = $preset['payment_status'];
            $invoice->gross_amount = $grossAmount;
            $invoice->bank = $preset['bank'];
            $invoice->va_number = $preset['va_number'];
            $invoice->expires_at = $preset['expires_at'];
            $invoice->paid_at = $preset['paid_at'];
            $invoice->deleted_at = null;
            $invoice->save();

            $existingByKey->put($key, $invoice);
        }
    }

    /**
     * @param  EloquentCollection<int, PaymentPacket>  $paymentPackets
     * @return EloquentCollection<int, PaymentPacketContract>
     */
    private function seedCmoPaymentPacketContracts(EloquentCollection $paymentPackets): EloquentCollection
    {
        $existingByPacket = PaymentPacketContract::query()
            ->withTrashed()
            ->get()
            ->keyBy('payment_packet_id');

        $seeded = new EloquentCollection;

        foreach ($paymentPackets->values() as $packet) {
            /** @var PaymentPacketContract $contract */
            $contract = $existingByPacket->get($packet->id) ?? new PaymentPacketContract([
                'payment_packet_id' => $packet->id,
                'payment_packet_contract_document_id' => null,
                'is_signed' => false,
                'signed_at' => null,
            ]);

            $contract->deleted_at = null;
            $contract->save();

            $existingByPacket->put($packet->id, $contract);
            $seeded->push($contract);
        }

        return $seeded;
    }

    /**
     * @param  EloquentCollection<int, PaymentPacketContract>  $contracts
     */
    private function seedCmoPaymentPacketContractDocuments(EloquentCollection $contracts): void
    {
        $existingByKey = PaymentPacketContractDocument::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (PaymentPacketContractDocument $doc): string => $doc->payment_packet_contract_id.'|'.($doc->document_type instanceof \BackedEnum ? $doc->document_type->value : $doc->document_type));

        $documentSpecs = [
            ContractDocumentType::AkadKredit,
            ContractDocumentType::Ktp,
        ];

        foreach ($contracts->values() as $index => $contract) {
            $primaryDocument = null;

            foreach ($documentSpecs as $docIndex => $docType) {
                $key = $contract->id.'|'.$docType->value;
                /** @var PaymentPacketContractDocument $document */
                $document = $existingByKey->get($key) ?? new PaymentPacketContractDocument([
                    'payment_packet_contract_id' => $contract->id,
                    'document_type' => $docType,
                ]);

                $document->file_url = sprintf('/storage/documents/contracts/contract-%d-%s.pdf', $contract->id, $docType->value);
                $document->deleted_at = null;
                $document->save();

                $existingByKey->put($key, $document);

                if ($docIndex === 0) {
                    $primaryDocument = $document;
                }
            }

            $isSigned = $index % 2 === 0 || $index >= 3;
            $contract->payment_packet_contract_document_id = $primaryDocument?->id;
            $contract->is_signed = $isSigned;
            $contract->signed_at = $isSigned ? ($contract->signed_at ?? now()->subDay()) : null;
            $contract->deleted_at = null;
            $contract->save();
        }
    }

    /**
     * @param  EloquentCollection<int, PaymentPacket>  $paymentPackets
     */
    private function seedCmoMitras(EloquentCollection $paymentPackets): void
    {
        $syncAction = app(SyncMitraFromPaymentPacketAction::class);

        foreach ($paymentPackets as $packet) {
            $syncAction->syncInsideTransaction($packet, createIfMissing: true);
        }
    }

    private function seedWhatsAppMessages(Company $primaryCompany): void
    {
        $existingByWamid = WhatsAppMessage::query()
            ->withTrashed()
            ->whereNotNull('wamid')
            ->get()
            ->keyBy('wamid');

        $samples = [
            [
                'wamid' => 'wamid.seed_outbound_text_001',
                'direction' => WhatsAppMessageDirection::Outbound,
                'message_type' => WhatsAppMessageType::Text,
                'status' => WhatsAppMessageStatus::Delivered,
                'recipient_phone' => '6281234567801',
                'sender_phone' => '6281100000001',
                'contact_name' => 'Mitra FoodLab 01',
                'body_text' => 'Halo Mitra, invoice Paket Usaha Anda telah diterbitkan.',
                'sent_at' => now()->subMinutes(15),
                'delivered_at' => now()->subMinutes(14),
            ],
            [
                'wamid' => 'wamid.seed_inbound_text_001',
                'direction' => WhatsAppMessageDirection::Inbound,
                'message_type' => WhatsAppMessageType::Text,
                'status' => WhatsAppMessageStatus::Received,
                'recipient_phone' => '6281100000001',
                'sender_phone' => '6281234567801',
                'contact_name' => 'Mitra FoodLab 01',
                'body_text' => 'Terima kasih, pembayaran sudah kami transfer.',
                'sent_at' => now()->subMinutes(10),
                'delivered_at' => null,
            ],
        ];

        foreach ($samples as $sample) {
            /** @var WhatsAppMessage $record */
            $record = $existingByWamid->get($sample['wamid']) ?? new WhatsAppMessage(['wamid' => $sample['wamid']]);
            $record->company_id = $primaryCompany->id;
            $record->direction = $sample['direction'];
            $record->message_type = $sample['message_type'];
            $record->status = $sample['status'];
            $record->phone_number_id = '100000000000001';
            $record->recipient_phone = $sample['recipient_phone'];
            $record->sender_phone = $sample['sender_phone'];
            $record->contact_name = $sample['contact_name'];
            $record->body_text = $sample['body_text'];
            $record->payload = ['seeded' => true];
            $record->response_payload = ['messaging_product' => 'whatsapp'];
            $record->sent_at = $sample['sent_at'];
            $record->delivered_at = $sample['delivered_at'];
            $record->deleted_at = null;
            $record->save();
        }
    }

    private function seedHolidays(): void
    {
        $samples = [
            ['holiday_date' => '2026-01-01', 'name' => 'Tahun Baru 2026 Masehi'],
            ['holiday_date' => '2026-08-17', 'name' => 'Hari Kemerdekaan Republik Indonesia'],
            ['holiday_date' => '2026-12-25', 'name' => 'Hari Raya Natal'],
        ];

        $existingByDate = Holiday::query()
            ->withTrashed()
            ->get()
            ->keyBy(fn (Holiday $holiday): string => $holiday->holiday_date->format('Y-m-d'));

        foreach ($samples as $sample) {
            /** @var Holiday $record */
            $record = $existingByDate->get($sample['holiday_date'])
                ?? new Holiday(['holiday_date' => $sample['holiday_date']]);

            $record->holiday_date = $sample['holiday_date'];
            $record->name = $sample['name'];
            $record->source = HolidaySource::MANUAL;
            $record->notes = 'Hari libur nasional resmi';
            $record->deleted_at = null;
            $record->save();
        }
    }
}
