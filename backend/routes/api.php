<?php

use App\Http\Controllers\ActiveCompanyController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\DocumentController;
use App\Http\Controllers\ErpMenuController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\LabSampleController;
use App\Http\Controllers\MetricsController;
use App\Http\Controllers\WilayahController;
use App\Http\Middleware\ResolveActiveCompany;
use App\Modules\CMO\Controllers\MidtransWebhookController;
use App\Modules\CMO\Controllers\PublicContractController;
use Illuminate\Support\Facades\Route;

Route::get('/health', HealthController::class)->name('api.health');
Route::get('/metrics', MetricsController::class)->name('api.metrics');

Route::prefix('v1')->group(function () {
    Route::post('/auth/login', [AuthController::class, 'login'])
        ->middleware('throttle:5,1')
        ->name('api.auth.login');

    // Public payment gateway webhook (verified via Midtrans SHA-512 signature)
    Route::post('/webhooks/midtrans', [MidtransWebhookController::class, 'handle'])
        ->name('api.webhooks.midtrans');

    // Public payment packet contract viewing and e-signature (verified via HMAC token)
    Route::get('/public/contracts/{paymentPacketContract}', [PublicContractController::class, 'show'])
        ->name('api.public.contracts.show');
    Route::post('/public/contracts/{paymentPacketContract}/sign', [PublicContractController::class, 'sign'])
        ->name('api.public.contracts.sign');

    Route::middleware(['auth:sanctum', ResolveActiveCompany::class])->group(function () {
        Route::get('/auth/me', [AuthController::class, 'me'])->name('api.auth.me');
        Route::post('/auth/logout', [AuthController::class, 'logout'])->name('api.auth.logout');

        // Active Company global context
        Route::get('/active-company', [ActiveCompanyController::class, 'show'])->name('api.active-company.show');
        Route::post('/active-company', [ActiveCompanyController::class, 'update'])->name('api.active-company.update');

        // ERP Main Menu Modules Summary + Dedicated Module Routes
        Route::get('/modules', ErpMenuController::class)->name('api.modules.index');

        Route::prefix('modules')->group(function () {
            require base_path('app/Modules/CFO/routes.php');
            require base_path('app/Modules/CHO/routes.php');
            require base_path('app/Modules/CPO/routes.php');
            require base_path('app/Modules/CDO/routes.php');
            require base_path('app/Modules/CMO/routes.php');
            require base_path('app/Modules/HR/routes.php');
        });

        // FoodLab Quality Control Samples
        Route::get('/samples', [LabSampleController::class, 'index'])->name('api.samples.index');
        Route::post('/samples', [LabSampleController::class, 'store'])->name('api.samples.store');
        Route::get('/samples/{labSample}', [LabSampleController::class, 'show'])->name('api.samples.show');

        // Document Uploads
        Route::post('/documents', [DocumentController::class, 'store'])->name('api.documents.store');

        // Wilayah Master Lookup (Provinsi, Kabupaten/Kota, Kecamatan, Kelurahan)
        Route::prefix('wilayah')->group(function () {
            Route::get('/provinsi', [WilayahController::class, 'provinsi'])->name('api.wilayah.provinsi');
            Route::get('/kabupaten-kotas', [WilayahController::class, 'kabupatenKotas'])->name('api.wilayah.kabupaten-kotas');
            Route::get('/kecamatans', [WilayahController::class, 'kecamatans'])->name('api.wilayah.kecamatans');
            Route::get('/kelurahans', [WilayahController::class, 'kelurahans'])->name('api.wilayah.kelurahans');
        });
    });
});
