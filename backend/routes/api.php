<?php

use App\Http\Controllers\ActiveCompanyController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\DocumentController;
use App\Http\Controllers\ErpMenuController;
use App\Http\Controllers\ErrorReportController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\LabSampleController;
use App\Http\Controllers\MetricsController;
use App\Http\Controllers\PosSyncController;
use App\Http\Controllers\WhatsAppController;
use App\Http\Controllers\WhatsAppWebhookController;
use App\Http\Controllers\WilayahController;
use App\Http\Middleware\ResolveActiveCompany;
use App\Http\Middleware\VerifyPosSyncSignature;
use App\Modules\CMO\Controllers\MidtransWebhookController;
use App\Modules\CMO\Controllers\PublicContractController;
use Illuminate\Support\Facades\Route;

Route::get('/health', HealthController::class)->name('api.health');
Route::get('/metrics', MetricsController::class)->name('api.metrics');

Route::prefix('v1')->group(function () {
    Route::post('/auth/login', [AuthController::class, 'login'])
        ->middleware('throttle:5,1')
        ->name('api.auth.login');

    // Frontend runtime error reporting (optional auth, throttled)
    Route::post('/error-reports', [ErrorReportController::class, 'store'])
        ->middleware('throttle:20,1')
        ->name('api.error-reports.store');

    // Public payment gateway webhook (verified via Midtrans SHA-512 signature)
    Route::post('/webhooks/midtrans', [MidtransWebhookController::class, 'handle'])
        ->middleware('throttle:60,1')
        ->name('api.webhooks.midtrans');

    // Public Meta WhatsApp Cloud API webhook (verified via verify token & X-Hub-Signature-256)
    Route::get('/webhooks/whatsapp', [WhatsAppWebhookController::class, 'verify'])
        ->middleware('throttle:60,1')
        ->name('api.webhooks.whatsapp.verify');
    Route::post('/webhooks/whatsapp', [WhatsAppWebhookController::class, 'handle'])
        ->middleware('throttle:60,1')
        ->name('api.webhooks.whatsapp.handle');

    // Public payment packet contract viewing and e-signature (verified via HMAC token)
    Route::get('/public/contracts/{paymentPacketContract}', [PublicContractController::class, 'show'])
        ->middleware('throttle:30,1')
        ->name('api.public.contracts.show');
    Route::post('/public/contracts/{paymentPacketContract}/sign', [PublicContractController::class, 'sign'])
        ->middleware('throttle:15,1')
        ->name('api.public.contracts.sign');

    // Internal master-data snapshot & POS attendance sync endpoints (verified via HMAC signature)
    Route::post('/pos-sync/master-data', [PosSyncController::class, 'snapshot'])
        ->middleware([VerifyPosSyncSignature::class, 'throttle:60,1'])
        ->name('api.pos-sync.master-data');
    Route::post('/pos-sync/attendance', [PosSyncController::class, 'attendance'])
        ->middleware([VerifyPosSyncSignature::class, 'throttle:120,1'])
        ->name('api.pos-sync.attendance');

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

        // Meta Facebook WhatsApp Cloud API Groundwork
        Route::prefix('whatsapp')->group(function () {
            Route::get('/status', [WhatsAppController::class, 'status'])->name('api.whatsapp.status');
            Route::get('/enums', [WhatsAppController::class, 'enums'])->name('api.whatsapp.enums');
            Route::get('/templates', [WhatsAppController::class, 'templates'])->name('api.whatsapp.templates');
            Route::get('/messages', [WhatsAppController::class, 'index'])->name('api.whatsapp.messages.index');
            Route::get('/messages/{whatsappMessage}', [WhatsAppController::class, 'show'])->name('api.whatsapp.messages.show');
            Route::post('/messages/text', [WhatsAppController::class, 'sendText'])->name('api.whatsapp.messages.send-text');
            Route::post('/messages/template', [WhatsAppController::class, 'sendTemplate'])->name('api.whatsapp.messages.send-template');
            Route::post('/messages/media', [WhatsAppController::class, 'sendMedia'])->name('api.whatsapp.messages.send-media');
            Route::post('/messages/{whatsappMessage}/read', [WhatsAppController::class, 'markRead'])->name('api.whatsapp.messages.mark-read');
            Route::delete('/messages/{whatsappMessage}', [WhatsAppController::class, 'destroy'])->name('api.whatsapp.messages.destroy');
        });

        // Wilayah Master Lookup (Provinsi, Kabupaten/Kota, Kecamatan, Kelurahan)
        Route::prefix('wilayah')->group(function () {
            Route::get('/enums', [WilayahController::class, 'enums'])->name('api.wilayah.enums');
            Route::get('/provinsi', [WilayahController::class, 'provinsi'])->name('api.wilayah.provinsi');
            Route::get('/kabupaten-kotas', [WilayahController::class, 'kabupatenKotas'])->name('api.wilayah.kabupaten-kotas');
            Route::get('/kecamatans', [WilayahController::class, 'kecamatans'])->name('api.wilayah.kecamatans');
            Route::get('/kelurahans', [WilayahController::class, 'kelurahans'])->name('api.wilayah.kelurahans');
            Route::get('/boundary', [WilayahController::class, 'boundary'])->name('api.wilayah.boundary');
            Route::get('/boundaries', [WilayahController::class, 'boundaries'])->name('api.wilayah.boundaries');
        });
    });
});
