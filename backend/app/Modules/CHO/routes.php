<?php

use App\Modules\CHO\Controllers\ChoController;
use App\Modules\CHO\Controllers\ChoRoleController;
use App\Modules\CHO\Controllers\ChoUserController;
use App\Modules\CHO\Controllers\EmployeeController;
use App\Modules\CHO\Controllers\EmployeePositionController;
use App\Modules\CHO\Controllers\EmployeeTeamAssignmentController;
use App\Modules\CHO\Controllers\EmployeeTeamController;
use App\Modules\CHO\Controllers\EmploymentStatusController;
use App\Modules\CHO\Controllers\KabupatenKotaController;
use App\Modules\CHO\Controllers\KecamatanController;
use App\Modules\CHO\Controllers\KelurahanController;
use App\Modules\CHO\Controllers\PayrollController;
use App\Modules\CHO\Controllers\PayrollGradeController;
use App\Modules\CHO\Controllers\PayrollItemController;
use App\Modules\CHO\Controllers\PayrollRunController;
use App\Modules\CHO\Controllers\ProvinsiController;
use App\Modules\CHO\Controllers\TaxStatusController;
use Illuminate\Support\Facades\Route;

Route::prefix('cho')->group(function () {
    Route::get('/', [ChoController::class, 'index'])->name('api.modules.cho.index');
    Route::get('/enums', [ChoController::class, 'enums'])->name('api.modules.cho.enums');

    Route::get('/permissions', [ChoRoleController::class, 'permissions'])->name('api.modules.cho.permissions.index');
    Route::get('/role-companies', [ChoRoleController::class, 'companies'])->name('api.modules.cho.role-companies.index');

    Route::get('/roles', [ChoRoleController::class, 'index'])->name('api.modules.cho.roles.index');
    Route::post('/roles', [ChoRoleController::class, 'store'])->name('api.modules.cho.roles.store');
    Route::get('/roles/{role}', [ChoRoleController::class, 'show'])->name('api.modules.cho.roles.show');
    Route::put('/roles/{role}', [ChoRoleController::class, 'update'])->name('api.modules.cho.roles.update');
    Route::patch('/roles/{role}', [ChoRoleController::class, 'update'])->name('api.modules.cho.roles.patch');
    Route::delete('/roles/{role}', [ChoRoleController::class, 'destroy'])->name('api.modules.cho.roles.destroy');

    Route::get('/users', [ChoUserController::class, 'index'])->name('api.modules.cho.users.index');
    Route::post('/users', [ChoUserController::class, 'store'])->name('api.modules.cho.users.store');
    Route::get('/users/{user}', [ChoUserController::class, 'show'])->name('api.modules.cho.users.show');
    Route::put('/users/{user}', [ChoUserController::class, 'update'])->name('api.modules.cho.users.update');
    Route::patch('/users/{user}', [ChoUserController::class, 'update'])->name('api.modules.cho.users.patch');
    Route::put('/users/{user}/password', [ChoUserController::class, 'updatePassword'])->name('api.modules.cho.users.password');
    Route::delete('/users/{user}', [ChoUserController::class, 'destroy'])->name('api.modules.cho.users.destroy');

    Route::get('/employee-positions', [EmployeePositionController::class, 'index'])->name('api.modules.cho.employee-positions.index');
    Route::post('/employee-positions', [EmployeePositionController::class, 'store'])->name('api.modules.cho.employee-positions.store');
    Route::get('/employee-positions/{employeePosition}', [EmployeePositionController::class, 'show'])->name('api.modules.cho.employee-positions.show');
    Route::put('/employee-positions/{employeePosition}', [EmployeePositionController::class, 'update'])->name('api.modules.cho.employee-positions.update');
    Route::patch('/employee-positions/{employeePosition}', [EmployeePositionController::class, 'update'])->name('api.modules.cho.employee-positions.patch');
    Route::delete('/employee-positions/{employeePosition}', [EmployeePositionController::class, 'destroy'])->name('api.modules.cho.employee-positions.destroy');

    Route::get('/employment-statuses', [EmploymentStatusController::class, 'index'])->name('api.modules.cho.employment-statuses.index');
    Route::post('/employment-statuses', [EmploymentStatusController::class, 'store'])->name('api.modules.cho.employment-statuses.store');
    Route::get('/employment-statuses/{employmentStatus}', [EmploymentStatusController::class, 'show'])->name('api.modules.cho.employment-statuses.show');
    Route::put('/employment-statuses/{employmentStatus}', [EmploymentStatusController::class, 'update'])->name('api.modules.cho.employment-statuses.update');
    Route::patch('/employment-statuses/{employmentStatus}', [EmploymentStatusController::class, 'update'])->name('api.modules.cho.employment-statuses.patch');
    Route::delete('/employment-statuses/{employmentStatus}', [EmploymentStatusController::class, 'destroy'])->name('api.modules.cho.employment-statuses.destroy');

    Route::get('/payroll-grades', [PayrollGradeController::class, 'index'])->name('api.modules.cho.payroll-grades.index');
    Route::post('/payroll-grades', [PayrollGradeController::class, 'store'])->name('api.modules.cho.payroll-grades.store');
    Route::get('/payroll-grades/{payrollGrade}', [PayrollGradeController::class, 'show'])->name('api.modules.cho.payroll-grades.show');
    Route::put('/payroll-grades/{payrollGrade}', [PayrollGradeController::class, 'update'])->name('api.modules.cho.payroll-grades.update');
    Route::patch('/payroll-grades/{payrollGrade}', [PayrollGradeController::class, 'update'])->name('api.modules.cho.payroll-grades.patch');
    Route::delete('/payroll-grades/{payrollGrade}', [PayrollGradeController::class, 'destroy'])->name('api.modules.cho.payroll-grades.destroy');

    Route::get('/tax-statuses', [TaxStatusController::class, 'index'])->name('api.modules.cho.tax-statuses.index');
    Route::post('/tax-statuses', [TaxStatusController::class, 'store'])->name('api.modules.cho.tax-statuses.store');
    Route::get('/tax-statuses/{taxStatus}', [TaxStatusController::class, 'show'])->name('api.modules.cho.tax-statuses.show');
    Route::put('/tax-statuses/{taxStatus}', [TaxStatusController::class, 'update'])->name('api.modules.cho.tax-statuses.update');
    Route::patch('/tax-statuses/{taxStatus}', [TaxStatusController::class, 'update'])->name('api.modules.cho.tax-statuses.patch');
    Route::delete('/tax-statuses/{taxStatus}', [TaxStatusController::class, 'destroy'])->name('api.modules.cho.tax-statuses.destroy');

    Route::get('/employees', [EmployeeController::class, 'index'])->name('api.modules.cho.employees.index');
    Route::post('/employees', [EmployeeController::class, 'store'])->name('api.modules.cho.employees.store');
    Route::post('/employees/upload-document', [EmployeeController::class, 'uploadDocument'])->name('api.modules.cho.employees.upload-document');
    Route::get('/employees/{employee}', [EmployeeController::class, 'show'])->name('api.modules.cho.employees.show');
    Route::put('/employees/{employee}', [EmployeeController::class, 'update'])->name('api.modules.cho.employees.update');
    Route::patch('/employees/{employee}', [EmployeeController::class, 'update'])->name('api.modules.cho.employees.patch');
    Route::delete('/employees/{employee}', [EmployeeController::class, 'destroy'])->name('api.modules.cho.employees.destroy');

    Route::get('/employee-teams', [EmployeeTeamController::class, 'index'])->name('api.modules.cho.employee-teams.index');
    Route::post('/employee-teams', [EmployeeTeamController::class, 'store'])->name('api.modules.cho.employee-teams.store');
    Route::get('/employee-teams/{employeeTeam}', [EmployeeTeamController::class, 'show'])->name('api.modules.cho.employee-teams.show');
    Route::put('/employee-teams/{employeeTeam}', [EmployeeTeamController::class, 'update'])->name('api.modules.cho.employee-teams.update');
    Route::patch('/employee-teams/{employeeTeam}', [EmployeeTeamController::class, 'update'])->name('api.modules.cho.employee-teams.patch');
    Route::delete('/employee-teams/{employeeTeam}', [EmployeeTeamController::class, 'destroy'])->name('api.modules.cho.employee-teams.destroy');

    Route::get('/employee-team-assignments', [EmployeeTeamAssignmentController::class, 'index'])->name('api.modules.cho.employee-team-assignments.index');
    Route::post('/employee-team-assignments', [EmployeeTeamAssignmentController::class, 'store'])->name('api.modules.cho.employee-team-assignments.store');
    Route::get('/employee-team-assignments/{employeeTeamAssignment}', [EmployeeTeamAssignmentController::class, 'show'])->name('api.modules.cho.employee-team-assignments.show');
    Route::put('/employee-team-assignments/{employeeTeamAssignment}', [EmployeeTeamAssignmentController::class, 'update'])->name('api.modules.cho.employee-team-assignments.update');
    Route::patch('/employee-team-assignments/{employeeTeamAssignment}', [EmployeeTeamAssignmentController::class, 'update'])->name('api.modules.cho.employee-team-assignments.patch');
    Route::delete('/employee-team-assignments/{employeeTeamAssignment}', [EmployeeTeamAssignmentController::class, 'destroy'])->name('api.modules.cho.employee-team-assignments.destroy');

    Route::get('/payroll-runs', [PayrollRunController::class, 'index'])->name('api.modules.cho.payroll-runs.index');
    Route::post('/payroll-runs', [PayrollRunController::class, 'store'])->name('api.modules.cho.payroll-runs.store');
    Route::get('/payroll-runs/{payrollRun}', [PayrollRunController::class, 'show'])->name('api.modules.cho.payroll-runs.show');
    Route::put('/payroll-runs/{payrollRun}', [PayrollRunController::class, 'update'])->name('api.modules.cho.payroll-runs.update');
    Route::patch('/payroll-runs/{payrollRun}', [PayrollRunController::class, 'update'])->name('api.modules.cho.payroll-runs.patch');
    Route::delete('/payroll-runs/{payrollRun}', [PayrollRunController::class, 'destroy'])->name('api.modules.cho.payroll-runs.destroy');

    Route::get('/payroll-items', [PayrollItemController::class, 'index'])->name('api.modules.cho.payroll-items.index');
    Route::post('/payroll-items', [PayrollItemController::class, 'store'])->name('api.modules.cho.payroll-items.store');
    Route::get('/payroll-items/{payrollItem}', [PayrollItemController::class, 'show'])->name('api.modules.cho.payroll-items.show');
    Route::put('/payroll-items/{payrollItem}', [PayrollItemController::class, 'update'])->name('api.modules.cho.payroll-items.update');
    Route::patch('/payroll-items/{payrollItem}', [PayrollItemController::class, 'update'])->name('api.modules.cho.payroll-items.patch');
    Route::delete('/payroll-items/{payrollItem}', [PayrollItemController::class, 'destroy'])->name('api.modules.cho.payroll-items.destroy');

    Route::get('/payroll/workspace', [PayrollController::class, 'workspace'])->name('api.modules.cho.payroll.workspace');
    Route::post('/payroll/save-row', [PayrollController::class, 'saveRow'])->name('api.modules.cho.payroll.save-row');
    Route::post('/payroll/finalize-row', [PayrollController::class, 'finalizeRow'])->name('api.modules.cho.payroll.finalize-row');

    Route::prefix('wilayah')->group(function () {
        Route::get('/provinsi', [ProvinsiController::class, 'index'])->name('api.modules.cho.wilayah.provinsi.index');
        Route::post('/provinsi', [ProvinsiController::class, 'store'])->name('api.modules.cho.wilayah.provinsi.store');
        Route::get('/provinsi/{provinsi}', [ProvinsiController::class, 'show'])->name('api.modules.cho.wilayah.provinsi.show');
        Route::put('/provinsi/{provinsi}', [ProvinsiController::class, 'update'])->name('api.modules.cho.wilayah.provinsi.update');
        Route::patch('/provinsi/{provinsi}', [ProvinsiController::class, 'update'])->name('api.modules.cho.wilayah.provinsi.patch');
        Route::delete('/provinsi/{provinsi}', [ProvinsiController::class, 'destroy'])->name('api.modules.cho.wilayah.provinsi.destroy');

        Route::get('/kabupaten-kotas', [KabupatenKotaController::class, 'index'])->name('api.modules.cho.wilayah.kabupaten-kotas.index');
        Route::post('/kabupaten-kotas', [KabupatenKotaController::class, 'store'])->name('api.modules.cho.wilayah.kabupaten-kotas.store');
        Route::get('/kabupaten-kotas/{kabupatenKota}', [KabupatenKotaController::class, 'show'])->name('api.modules.cho.wilayah.kabupaten-kotas.show');
        Route::put('/kabupaten-kotas/{kabupatenKota}', [KabupatenKotaController::class, 'update'])->name('api.modules.cho.wilayah.kabupaten-kotas.update');
        Route::patch('/kabupaten-kotas/{kabupatenKota}', [KabupatenKotaController::class, 'update'])->name('api.modules.cho.wilayah.kabupaten-kotas.patch');
        Route::delete('/kabupaten-kotas/{kabupatenKota}', [KabupatenKotaController::class, 'destroy'])->name('api.modules.cho.wilayah.kabupaten-kotas.destroy');

        Route::get('/kecamatans', [KecamatanController::class, 'index'])->name('api.modules.cho.wilayah.kecamatans.index');
        Route::post('/kecamatans', [KecamatanController::class, 'store'])->name('api.modules.cho.wilayah.kecamatans.store');
        Route::get('/kecamatans/{kecamatan}', [KecamatanController::class, 'show'])->name('api.modules.cho.wilayah.kecamatans.show');
        Route::put('/kecamatans/{kecamatan}', [KecamatanController::class, 'update'])->name('api.modules.cho.wilayah.kecamatans.update');
        Route::patch('/kecamatans/{kecamatan}', [KecamatanController::class, 'update'])->name('api.modules.cho.wilayah.kecamatans.patch');
        Route::delete('/kecamatans/{kecamatan}', [KecamatanController::class, 'destroy'])->name('api.modules.cho.wilayah.kecamatans.destroy');

        Route::get('/kelurahans', [KelurahanController::class, 'index'])->name('api.modules.cho.wilayah.kelurahans.index');
        Route::post('/kelurahans', [KelurahanController::class, 'store'])->name('api.modules.cho.wilayah.kelurahans.store');
        Route::get('/kelurahans/{kelurahan}', [KelurahanController::class, 'show'])->name('api.modules.cho.wilayah.kelurahans.show');
        Route::put('/kelurahans/{kelurahan}', [KelurahanController::class, 'update'])->name('api.modules.cho.wilayah.kelurahans.update');
        Route::patch('/kelurahans/{kelurahan}', [KelurahanController::class, 'update'])->name('api.modules.cho.wilayah.kelurahans.patch');
        Route::delete('/kelurahans/{kelurahan}', [KelurahanController::class, 'destroy'])->name('api.modules.cho.wilayah.kelurahans.destroy');
    });
});
