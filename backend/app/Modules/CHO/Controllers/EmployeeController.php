<?php

namespace App\Modules\CHO\Controllers;

use App\Enums\JenisDokumen;
use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\EmployeeResource;
use App\Models\Employee;
use App\Modules\CHO\Requests\SaveEmployeeRequest;
use App\Modules\CHO\Services\EmployeeService;
use App\Services\DocumentService;
use App\Support\CompanyAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;
use Illuminate\Validation\Rule;

class EmployeeController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.implode('|', [
                    MenuPermission::CHO_INPUT_KARYAWAN->value,
                    MenuPermission::CHO_VIEW_KARYAWAN->value,
                    MenuPermission::CHO_TIM_KARYAWAN->value,
                    MenuPermission::CHO_INPUT_ABSENSI->value,
                    MenuPermission::CHO_VIEW_PRESENSI->value,
                    MenuPermission::CHO_INPUT_PAYROLL->value,
                    MenuPermission::CHO_KELOLA_USER->value,
                    MenuPermission::CFO_ITEM_OPERASIONAL->value,
                ]),
                only: ['index', 'show']
            ),
            new Middleware(
                'permission:'.MenuPermission::CHO_INPUT_KARYAWAN->value,
                except: ['index', 'show']
            ),
        ];
    }

    public function __construct(
        protected EmployeeService $employeeService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            EmployeeResource::class,
            $this->employeeService->list($request),
            ['cache_key' => EmployeeService::CACHE_KEY_LIST]
        );
    }

    public function store(SaveEmployeeRequest $request): JsonResponse
    {
        $employee = $this->employeeService->createEmployee($request->payload());

        return (new EmployeeResource($employee))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Employee $employee): JsonResponse
    {
        CompanyAccessGuard::assertCanAccess((int) $employee->company_id);

        return (new EmployeeResource(
            $employee->load([
                'company',
                'employeePosition',
                'employmentStatus',
                'payrollGrade',
                'taxStatus',
                'user.roles',
                'documents',
            ])
        ))->response();
    }

    public function update(SaveEmployeeRequest $request, Employee $employee): JsonResponse
    {
        $updated = $this->employeeService->updateEmployee($employee, $request->payload());

        return (new EmployeeResource($updated))->response();
    }

    public function destroy(Employee $employee): JsonResponse
    {
        $this->employeeService->deleteEmployee($employee);

        return response()->json([
            'message' => 'Employee deleted successfully.',
        ]);
    }

    public function uploadDocument(Request $request, DocumentService $documents): JsonResponse
    {
        $documentType = $request->filled('document_type')
            ? JenisDokumen::tryFrom($request->string('document_type')->toString())
            : null;

        $request->validate([
            'document_type' => ['sometimes', 'nullable', Rule::enum(JenisDokumen::class)],
            'document' => $documents->rules(documentType: $documentType),
        ]);

        $directory = $documentType !== null
            ? $documentType->storageDirectory('employees')
            : 'employees/documents';

        $uploaded = $documents->upload(
            file: $request->file('document'),
            directory: $directory,
            skipValidation: true,
            documentType: $documentType,
        );

        return response()->json($uploaded, 201);
    }
}
