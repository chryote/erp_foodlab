<?php

namespace App\Modules\CMO\Controllers;

use App\Http\Controllers\Controller;
use App\Http\Resources\PaymentPacketInvoiceResource;
use App\Models\PaymentPacketInvoice;
use App\Modules\CMO\Services\MidtransService;
use App\Modules\CMO\Services\PaymentPacketInvoiceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MidtransWebhookController extends Controller
{
    public function __construct(
        protected MidtransService $midtransClient,
        protected PaymentPacketInvoiceService $paymentPacketInvoiceService,
    ) {}

    public function handle(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'order_id' => ['required', 'string', 'max:100'],
            'status_code' => ['required', 'string', 'max:20'],
            'gross_amount' => ['required', 'string', 'max:50'],
            'signature_key' => ['required', 'string', 'max:256'],
            'transaction_status' => ['required', 'string', 'max:50'],
            'fraud_status' => ['sometimes', 'nullable', 'string', 'max:50'],
            'payment_type' => ['sometimes', 'nullable', 'string', 'max:50'],
            'expiry_time' => ['sometimes', 'nullable', 'string', 'max:50'],
            'settlement_time' => ['sometimes', 'nullable', 'string', 'max:50'],
            'transaction_time' => ['sometimes', 'nullable', 'string', 'max:50'],
            'va_numbers' => ['sometimes', 'nullable', 'array'],
            'permata_va_number' => ['sometimes', 'nullable', 'string', 'max:100'],
            'biller_code' => ['sometimes', 'nullable', 'string', 'max:50'],
            'bill_key' => ['sometimes', 'nullable', 'string', 'max:100'],
        ]);

        if (! $this->midtransClient->verifySignature(
            $validated['order_id'],
            $validated['status_code'],
            $validated['gross_amount'],
            $validated['signature_key']
        )) {
            return response()->json([
                'message' => 'Invalid Midtrans signature.',
            ], 403);
        }

        $invoice = PaymentPacketInvoice::query()
            ->where('order_id', $validated['order_id'])
            ->whereNull('deleted_at')
            ->first();

        if ($invoice === null) {
            return response()->json([
                'message' => 'Payment packet invoice not found.',
            ], 404);
        }

        if (! is_numeric($validated['gross_amount']) || (int) round((float) $validated['gross_amount']) !== (int) round((float) $invoice->gross_amount)) {
            return response()->json([
                'message' => 'Midtrans gross_amount mismatch.',
            ], 422);
        }

        $updated = $this->paymentPacketInvoiceService->applyMidtransPayload($invoice, $request->all());

        return (new PaymentPacketInvoiceResource($updated))->response();
    }
}
