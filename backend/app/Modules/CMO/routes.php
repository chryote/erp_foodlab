<?php

use App\Modules\CMO\Controllers\CmoController;
use App\Modules\CMO\Controllers\ExpeditionController;
use Illuminate\Support\Facades\Route;

Route::prefix('cmo')->group(function () {
    Route::get('/', [CmoController::class, 'index'])->name('api.modules.cmo.index');

    Route::get('/expeditions', [ExpeditionController::class, 'index'])->name('api.modules.cmo.expeditions.index');
    Route::post('/expeditions', [ExpeditionController::class, 'store'])->name('api.modules.cmo.expeditions.store');
    Route::get('/expeditions/{expedition}', [ExpeditionController::class, 'show'])->name('api.modules.cmo.expeditions.show');
    Route::put('/expeditions/{expedition}', [ExpeditionController::class, 'update'])->name('api.modules.cmo.expeditions.update');
    Route::patch('/expeditions/{expedition}', [ExpeditionController::class, 'update'])->name('api.modules.cmo.expeditions.patch');
    Route::delete('/expeditions/{expedition}', [ExpeditionController::class, 'destroy'])->name('api.modules.cmo.expeditions.destroy');
});
