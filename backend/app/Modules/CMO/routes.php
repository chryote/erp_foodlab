<?php

use App\Modules\CMO\Controllers\BrandController;
use App\Modules\CMO\Controllers\CmoController;
use App\Modules\CMO\Controllers\CompetitorController;
use App\Modules\CMO\Controllers\CompetitorPlaceController;
use App\Modules\CMO\Controllers\ExpeditionController;
use App\Modules\CMO\Controllers\ExpeditionDeliveryFeeController;
use App\Modules\CMO\Controllers\MitraController;
use App\Modules\CMO\Controllers\PaymentPacketContractController;
use App\Modules\CMO\Controllers\PaymentPacketContractDocumentController;
use App\Modules\CMO\Controllers\PaymentPacketController;
use App\Modules\CMO\Controllers\PaymentPacketInvoiceController;
use App\Modules\CMO\Controllers\PaymentPacketItemController;
use Illuminate\Support\Facades\Route;

Route::prefix('cmo')->group(function () {
    Route::get('/', [CmoController::class, 'index'])->name('api.modules.cmo.index');
    Route::get('/enums', [CmoController::class, 'enums'])->name('api.modules.cmo.enums');

    Route::get('/brands', [BrandController::class, 'index'])->name('api.modules.cmo.brands.index');
    Route::post('/brands', [BrandController::class, 'store'])->name('api.modules.cmo.brands.store');
    Route::get('/brands/{brand}', [BrandController::class, 'show'])->name('api.modules.cmo.brands.show');
    Route::put('/brands/{brand}', [BrandController::class, 'update'])->name('api.modules.cmo.brands.update');
    Route::patch('/brands/{brand}', [BrandController::class, 'update'])->name('api.modules.cmo.brands.patch');
    Route::delete('/brands/{brand}', [BrandController::class, 'destroy'])->name('api.modules.cmo.brands.destroy');

    Route::get('/expeditions', [ExpeditionController::class, 'index'])->name('api.modules.cmo.expeditions.index');
    Route::post('/expeditions', [ExpeditionController::class, 'store'])->name('api.modules.cmo.expeditions.store');
    Route::get('/expeditions/{expedition}', [ExpeditionController::class, 'show'])->name('api.modules.cmo.expeditions.show');
    Route::put('/expeditions/{expedition}', [ExpeditionController::class, 'update'])->name('api.modules.cmo.expeditions.update');
    Route::patch('/expeditions/{expedition}', [ExpeditionController::class, 'update'])->name('api.modules.cmo.expeditions.patch');
    Route::delete('/expeditions/{expedition}', [ExpeditionController::class, 'destroy'])->name('api.modules.cmo.expeditions.destroy');

    Route::get('/expedition-delivery-fees/quote', [ExpeditionDeliveryFeeController::class, 'quote'])->name('api.modules.cmo.expedition-delivery-fees.quote');
    Route::get('/expedition-delivery-fees', [ExpeditionDeliveryFeeController::class, 'index'])->name('api.modules.cmo.expedition-delivery-fees.index');
    Route::post('/expedition-delivery-fees', [ExpeditionDeliveryFeeController::class, 'store'])->name('api.modules.cmo.expedition-delivery-fees.store');
    Route::get('/expedition-delivery-fees/{expeditionDeliveryFee}', [ExpeditionDeliveryFeeController::class, 'show'])->name('api.modules.cmo.expedition-delivery-fees.show');
    Route::put('/expedition-delivery-fees/{expeditionDeliveryFee}', [ExpeditionDeliveryFeeController::class, 'update'])->name('api.modules.cmo.expedition-delivery-fees.update');
    Route::patch('/expedition-delivery-fees/{expeditionDeliveryFee}', [ExpeditionDeliveryFeeController::class, 'update'])->name('api.modules.cmo.expedition-delivery-fees.patch');
    Route::delete('/expedition-delivery-fees/{expeditionDeliveryFee}', [ExpeditionDeliveryFeeController::class, 'destroy'])->name('api.modules.cmo.expedition-delivery-fees.destroy');

    Route::get('/payment-packets', [PaymentPacketController::class, 'index'])->name('api.modules.cmo.payment-packets.index');
    Route::post('/payment-packets', [PaymentPacketController::class, 'store'])->name('api.modules.cmo.payment-packets.store');
    Route::get('/payment-packets/{paymentPacket}', [PaymentPacketController::class, 'show'])->name('api.modules.cmo.payment-packets.show');
    Route::put('/payment-packets/{paymentPacket}', [PaymentPacketController::class, 'update'])->name('api.modules.cmo.payment-packets.update');
    Route::patch('/payment-packets/{paymentPacket}', [PaymentPacketController::class, 'update'])->name('api.modules.cmo.payment-packets.patch');
    Route::delete('/payment-packets/{paymentPacket}', [PaymentPacketController::class, 'destroy'])->name('api.modules.cmo.payment-packets.destroy');
    Route::post('/payment-packets/{paymentPacket}/sync-items', [PaymentPacketController::class, 'syncItems'])->name('api.modules.cmo.payment-packets.sync-items');
    Route::post('/payment-packets/{paymentPacket}/generate-invoice', [PaymentPacketController::class, 'generateInvoice'])->name('api.modules.cmo.payment-packets.generate-invoice');

    Route::get('/payment-packet-items', [PaymentPacketItemController::class, 'index'])->name('api.modules.cmo.payment-packet-items.index');
    Route::post('/payment-packet-items', [PaymentPacketItemController::class, 'store'])->name('api.modules.cmo.payment-packet-items.store');
    Route::get('/payment-packet-items/{paymentPacketItem}', [PaymentPacketItemController::class, 'show'])->name('api.modules.cmo.payment-packet-items.show');
    Route::put('/payment-packet-items/{paymentPacketItem}', [PaymentPacketItemController::class, 'update'])->name('api.modules.cmo.payment-packet-items.update');
    Route::patch('/payment-packet-items/{paymentPacketItem}', [PaymentPacketItemController::class, 'update'])->name('api.modules.cmo.payment-packet-items.patch');
    Route::delete('/payment-packet-items/{paymentPacketItem}', [PaymentPacketItemController::class, 'destroy'])->name('api.modules.cmo.payment-packet-items.destroy');

    Route::get('/payment-packet-invoices', [PaymentPacketInvoiceController::class, 'index'])->name('api.modules.cmo.payment-packet-invoices.index');
    Route::post('/payment-packet-invoices', [PaymentPacketInvoiceController::class, 'store'])->name('api.modules.cmo.payment-packet-invoices.store');
    Route::get('/payment-packet-invoices/{paymentPacketInvoice}', [PaymentPacketInvoiceController::class, 'show'])->name('api.modules.cmo.payment-packet-invoices.show');
    Route::put('/payment-packet-invoices/{paymentPacketInvoice}', [PaymentPacketInvoiceController::class, 'update'])->name('api.modules.cmo.payment-packet-invoices.update');
    Route::patch('/payment-packet-invoices/{paymentPacketInvoice}', [PaymentPacketInvoiceController::class, 'update'])->name('api.modules.cmo.payment-packet-invoices.patch');
    Route::delete('/payment-packet-invoices/{paymentPacketInvoice}', [PaymentPacketInvoiceController::class, 'destroy'])->name('api.modules.cmo.payment-packet-invoices.destroy');
    Route::post('/payment-packet-invoices/{paymentPacketInvoice}/sync-midtrans', [PaymentPacketInvoiceController::class, 'syncMidtrans'])->name('api.modules.cmo.payment-packet-invoices.sync-midtrans');

    Route::get('/payment-packet-contracts', [PaymentPacketContractController::class, 'index'])->name('api.modules.cmo.payment-packet-contracts.index');
    Route::post('/payment-packet-contracts', [PaymentPacketContractController::class, 'store'])->name('api.modules.cmo.payment-packet-contracts.store');
    Route::get('/payment-packet-contracts/{paymentPacketContract}', [PaymentPacketContractController::class, 'show'])->name('api.modules.cmo.payment-packet-contracts.show');
    Route::put('/payment-packet-contracts/{paymentPacketContract}', [PaymentPacketContractController::class, 'update'])->name('api.modules.cmo.payment-packet-contracts.update');
    Route::patch('/payment-packet-contracts/{paymentPacketContract}', [PaymentPacketContractController::class, 'update'])->name('api.modules.cmo.payment-packet-contracts.patch');
    Route::delete('/payment-packet-contracts/{paymentPacketContract}', [PaymentPacketContractController::class, 'destroy'])->name('api.modules.cmo.payment-packet-contracts.destroy');

    Route::get('/payment-packet-contract-documents', [PaymentPacketContractDocumentController::class, 'index'])->name('api.modules.cmo.payment-packet-contract-documents.index');
    Route::post('/payment-packet-contract-documents', [PaymentPacketContractDocumentController::class, 'store'])->name('api.modules.cmo.payment-packet-contract-documents.store');
    Route::get('/payment-packet-contract-documents/{paymentPacketContractDocument}', [PaymentPacketContractDocumentController::class, 'show'])->name('api.modules.cmo.payment-packet-contract-documents.show');
    Route::put('/payment-packet-contract-documents/{paymentPacketContractDocument}', [PaymentPacketContractDocumentController::class, 'update'])->name('api.modules.cmo.payment-packet-contract-documents.update');
    Route::patch('/payment-packet-contract-documents/{paymentPacketContractDocument}', [PaymentPacketContractDocumentController::class, 'update'])->name('api.modules.cmo.payment-packet-contract-documents.patch');
    Route::delete('/payment-packet-contract-documents/{paymentPacketContractDocument}', [PaymentPacketContractDocumentController::class, 'destroy'])->name('api.modules.cmo.payment-packet-contract-documents.destroy');

    Route::get('/mitras', [MitraController::class, 'index'])->name('api.modules.cmo.mitras.index');
    Route::post('/mitras', [MitraController::class, 'store'])->name('api.modules.cmo.mitras.store');
    Route::get('/mitras/{mitra}', [MitraController::class, 'show'])->name('api.modules.cmo.mitras.show');
    Route::put('/mitras/{mitra}', [MitraController::class, 'update'])->name('api.modules.cmo.mitras.update');
    Route::patch('/mitras/{mitra}', [MitraController::class, 'update'])->name('api.modules.cmo.mitras.patch');
    Route::delete('/mitras/{mitra}', [MitraController::class, 'destroy'])->name('api.modules.cmo.mitras.destroy');

    Route::get('/competitors', [CompetitorController::class, 'index'])->name('api.modules.cmo.competitors.index');
    Route::post('/competitors', [CompetitorController::class, 'store'])->name('api.modules.cmo.competitors.store');
    Route::get('/competitors/{competitor}', [CompetitorController::class, 'show'])->name('api.modules.cmo.competitors.show');
    Route::put('/competitors/{competitor}', [CompetitorController::class, 'update'])->name('api.modules.cmo.competitors.update');
    Route::patch('/competitors/{competitor}', [CompetitorController::class, 'update'])->name('api.modules.cmo.competitors.patch');
    Route::delete('/competitors/{competitor}', [CompetitorController::class, 'destroy'])->name('api.modules.cmo.competitors.destroy');

    Route::post('/competitor-places/sync', [CompetitorPlaceController::class, 'sync'])->name('api.modules.cmo.competitor-places.sync');
    Route::post('/competitor-places/consolidate-provinces', [CompetitorPlaceController::class, 'consolidateProvinces'])->name('api.modules.cmo.competitor-places.consolidate-provinces');
    Route::get('/competitor-places', [CompetitorPlaceController::class, 'index'])->name('api.modules.cmo.competitor-places.index');
    Route::post('/competitor-places', [CompetitorPlaceController::class, 'store'])->name('api.modules.cmo.competitor-places.store');
    Route::get('/competitor-places/{competitorPlace}', [CompetitorPlaceController::class, 'show'])->name('api.modules.cmo.competitor-places.show');
    Route::put('/competitor-places/{competitorPlace}', [CompetitorPlaceController::class, 'update'])->name('api.modules.cmo.competitor-places.update');
    Route::patch('/competitor-places/{competitorPlace}', [CompetitorPlaceController::class, 'update'])->name('api.modules.cmo.competitor-places.patch');
    Route::delete('/competitor-places/{competitorPlace}', [CompetitorPlaceController::class, 'destroy'])->name('api.modules.cmo.competitor-places.destroy');
});
