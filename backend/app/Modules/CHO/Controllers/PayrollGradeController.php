<?php

namespace App\Modules\CHO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Concerns\RespondsWithApiList;
use App\Http\Controllers\Controller;
use App\Http\Resources\PayrollGradeResource;
use App\Models\PayrollGrade;
use App\Modules\CHO\Requests\SavePayrollGradeRequest;
use App\Modules\CHO\Services\PayrollGradeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class PayrollGradeController extends Controller implements HasMiddleware
{
    use RespondsWithApiList;

    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.implode('|', [
                    MenuPermission::CHO_MASTER_KARYAWAN->value,
                    MenuPermission::CHO_INPUT_KARYAWAN->value,
                    MenuPermission::CHO_VIEW_KARYAWAN->value,
                    MenuPermission::CHO_INPUT_PAYROLL->value,
                ]),
                only: ['index', 'show']
            ),
            new Middleware(
                'permission:'.MenuPermission::CHO_MASTER_KARYAWAN->value,
                only: ['store', 'update', 'destroy']
            ),
        ];
    }

    public function __construct(
        protected PayrollGradeService $payrollGradeService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->respondWithList(
            PayrollGradeResource::class,
            $this->payrollGradeService->list($request),
            ['cache_key' => PayrollGradeService::CACHE_KEY_LIST]
        );
    }

    public function store(SavePayrollGradeRequest $request): JsonResponse
    {
        $payrollGrade = $this->payrollGradeService->createPayrollGrade($request->payload());

        return (new PayrollGradeResource($payrollGrade))
            ->response()
            ->setStatusCode(201);
    }

    public function show(PayrollGrade $payrollGrade): JsonResponse
    {
        return (new PayrollGradeResource($payrollGrade))->response();
    }

    public function update(SavePayrollGradeRequest $request, PayrollGrade $payrollGrade): JsonResponse
    {
        $updated = $this->payrollGradeService->updatePayrollGrade($payrollGrade, $request->payload());

        return (new PayrollGradeResource($updated))->response();
    }

    public function destroy(PayrollGrade $payrollGrade): JsonResponse
    {
        $this->payrollGradeService->deletePayrollGrade($payrollGrade);

        return response()->json([
            'message' => 'Payroll grade deleted successfully.',
        ]);
    }
}
