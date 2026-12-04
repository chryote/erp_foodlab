<?php

namespace App\Modules\CMO\Services;

use App\Enums\PaymentInvoiceStatus;
use Carbon\Carbon;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;

class MidtransService
{
    public const SUPPORTED_BANKS = ['bca', 'bni', 'bri', 'cimb', 'permata', 'mandiri'];

    public function hasServerKey(): bool
    {
        return trim((string) config('midtrans.server_key', '')) !== '';
    }

    public function shouldChargeAutomatically(): bool
    {
        if (! $this->hasServerKey()) {
            return false;
        }

        if (app()->runningUnitTests() && ! (bool) config('midtrans.charge_in_tests', false)) {
            return false;
        }

        return true;
    }

    public function normalizeBank(?string $bank): string
    {
        $resolved = strtolower(trim((string) ($bank ?? config('midtrans.default_bank', 'mandiri'))));
        if ($resolved === '') {
            $resolved = 'mandiri';
        }

        if (! in_array($resolved, self::SUPPORTED_BANKS, true)) {
            throw ValidationException::withMessages([
                'bank' => ['Bank tidak didukung untuk Virtual Account Midtrans. Pilihan: BCA, BNI, BRI, Mandiri, Permata, CIMB.'],
            ]);
        }

        return $resolved;
    }

    /**
     * Charge a Virtual Account transaction via Midtrans Core API `/v2/charge`.
     *
     * @param  array{name?: string|null, email?: string|null, phone?: string|null}  $customer
     * @return array{
     *     bank: string,
     *     va_number: string|null,
     *     payment_status: PaymentInvoiceStatus,
     *     expires_at: Carbon|null,
     *     raw: array<string, mixed>
     * }
     */
    public function chargeBankTransfer(
        string $orderId,
        float $grossAmount,
        ?string $bank = null,
        array $customer = []
    ): array {
        $serverKey = trim((string) config('midtrans.server_key', ''));
        if ($serverKey === '') {
            throw ValidationException::withMessages([
                'midtrans' => ['MIDTRANS server key belum dikonfigurasi.'],
            ]);
        }

        $normalizedBank = $this->normalizeBank($bank);
        $amountInt = (int) round($grossAmount);
        if ($amountInt < 1) {
            throw ValidationException::withMessages([
                'gross_amount' => ['Nominal tagihan Midtrans minimal Rp 1.'],
            ]);
        }

        $payload = [
            'transaction_details' => [
                'order_id' => $orderId,
                'gross_amount' => $amountInt,
            ],
            'customer_details' => array_filter([
                'first_name' => isset($customer['name']) ? mb_substr(trim((string) $customer['name']), 0, 100) : null,
                'email' => isset($customer['email']) && trim((string) $customer['email']) !== ''
                    ? trim((string) $customer['email'])
                    : null,
                'phone' => isset($customer['phone']) && trim((string) $customer['phone']) !== ''
                    ? trim((string) $customer['phone'])
                    : null,
            ], static fn (mixed $v): bool => $v !== null),
            'custom_expiry' => [
                'expiry_duration' => max(1, (int) config('midtrans.expiry_minutes', 10)),
                'unit' => 'minute',
            ],
        ];

        if ($normalizedBank === 'permata') {
            $payload['payment_type'] = 'permata';
        } elseif ($normalizedBank === 'mandiri') {
            $payload['payment_type'] = 'echannel';
            $payload['echannel'] = [
                'bill_info1' => 'Pembayaran:',
                'bill_info2' => mb_substr($orderId, 0, 30),
            ];
        } else {
            $payload['payment_type'] = 'bank_transfer';
            $payload['bank_transfer'] = [
                'bank' => $normalizedBank,
            ];
        }

        $baseUrl = rtrim((string) config('midtrans.base_url', 'https://api.sandbox.midtrans.com'), '/');

        try {
            $response = Http::withBasicAuth($serverKey, '')
                ->acceptJson()
                ->asJson()
                ->timeout(15)
                ->post("{$baseUrl}/v2/charge", $payload);
        } catch (ConnectionException $exception) {
            throw ValidationException::withMessages([
                'midtrans' => ['Gagal terhubung ke server Midtrans: '.$exception->getMessage()],
            ]);
        }

        $data = $response->json();
        if (! is_array($data)) {
            throw ValidationException::withMessages([
                'midtrans' => ['Respons Midtrans tidak valid.'],
            ]);
        }

        $statusCode = (string) ($data['status_code'] ?? $response->status());
        if (! $response->successful() || ! in_array($statusCode, ['200', '201'], true)) {
            $message = (string) ($data['status_message'] ?? 'Midtrans menolak permintaan pembuatan Virtual Account.');
            throw ValidationException::withMessages([
                'midtrans' => ["Midtrans ({$statusCode}): {$message}"],
            ]);
        }

        $extracted = $this->extractBankAndVa($data, strtoupper($normalizedBank));

        return [
            'bank' => $extracted['bank'] ?? strtoupper($normalizedBank),
            'va_number' => $extracted['va_number'],
            'payment_status' => $this->mapTransactionStatus(
                (string) ($data['transaction_status'] ?? 'pending'),
                isset($data['fraud_status']) ? (string) $data['fraud_status'] : null
            ),
            'expires_at' => $this->parseMidtransTimestamp($data['expiry_time'] ?? null),
            'raw' => $data,
        ];
    }

    /**
     * Fetch current transaction status from Midtrans `/v2/{order_id}/status`.
     *
     * @return array{
     *     bank: string|null,
     *     va_number: string|null,
     *     payment_status: PaymentInvoiceStatus,
     *     expires_at: Carbon|null,
     *     paid_at: Carbon|null,
     *     raw: array<string, mixed>
     * }
     */
    public function getTransactionStatus(string $orderId): array
    {
        $serverKey = trim((string) config('midtrans.server_key', ''));
        if ($serverKey === '') {
            throw ValidationException::withMessages([
                'midtrans' => ['MIDTRANS server key belum dikonfigurasi.'],
            ]);
        }

        $baseUrl = rtrim((string) config('midtrans.base_url', 'https://api.sandbox.midtrans.com'), '/');

        try {
            $response = Http::withBasicAuth($serverKey, '')
                ->acceptJson()
                ->timeout(15)
                ->get("{$baseUrl}/v2/".urlencode($orderId).'/status');
        } catch (ConnectionException $exception) {
            throw ValidationException::withMessages([
                'midtrans' => ['Gagal terhubung ke server Midtrans: '.$exception->getMessage()],
            ]);
        }

        $data = $response->json();
        if (! is_array($data)) {
            throw ValidationException::withMessages([
                'midtrans' => ['Respons status Midtrans tidak valid.'],
            ]);
        }

        $statusCode = (string) ($data['status_code'] ?? $response->status());
        if (! $response->successful() || $statusCode === '404') {
            $message = (string) ($data['status_message'] ?? 'Transaksi tidak ditemukan di Midtrans.');
            throw ValidationException::withMessages([
                'midtrans' => ["Midtrans ({$statusCode}): {$message}"],
            ]);
        }

        $mappedStatus = $this->mapTransactionStatus(
            (string) ($data['transaction_status'] ?? 'pending'),
            isset($data['fraud_status']) ? (string) $data['fraud_status'] : null
        );
        $extracted = $this->extractBankAndVa($data);

        $paidAt = $mappedStatus === PaymentInvoiceStatus::Paid
            ? ($this->parseMidtransTimestamp($data['settlement_time'] ?? $data['transaction_time'] ?? null) ?? now())
            : null;

        return [
            'bank' => $extracted['bank'],
            'va_number' => $extracted['va_number'],
            'payment_status' => $mappedStatus,
            'expires_at' => $this->parseMidtransTimestamp($data['expiry_time'] ?? null),
            'paid_at' => $paidAt,
            'raw' => $data,
        ];
    }

    public function verifySignature(
        string $orderId,
        string $statusCode,
        string $grossAmount,
        string $signatureKey
    ): bool {
        $normalizedSignature = strtolower(trim($signatureKey));
        if ($normalizedSignature === '') {
            return false;
        }

        $candidateKeys = array_values(array_unique(array_filter([
            trim((string) config('midtrans.server_key', '')),
            trim((string) config('midtrans.signature_secret_key', '')),
        ], static fn (string $k): bool => $k !== '')));

        foreach ($candidateKeys as $key) {
            $expected = hash('sha512', $orderId.$statusCode.$grossAmount.$key);
            if (hash_equals($expected, $normalizedSignature)) {
                return true;
            }
        }

        return false;
    }

    public function mapTransactionStatus(string $transactionStatus, ?string $fraudStatus = null): PaymentInvoiceStatus
    {
        $normalized = strtolower(trim($transactionStatus));
        $normalizedFraud = $fraudStatus !== null ? strtolower(trim($fraudStatus)) : null;

        return match ($normalized) {
            'capture' => $normalizedFraud === 'challenge'
                ? PaymentInvoiceStatus::Pending
                : PaymentInvoiceStatus::Paid,
            'settlement' => PaymentInvoiceStatus::Paid,
            'expire' => PaymentInvoiceStatus::Expired,
            'cancel' => PaymentInvoiceStatus::Void,
            'deny', 'failure' => PaymentInvoiceStatus::Failed,
            default => PaymentInvoiceStatus::Pending,
        };
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{bank: string|null, va_number: string|null}
     */
    public function extractBankAndVa(array $data, ?string $fallbackBank = null): array
    {
        if (isset($data['va_numbers']) && is_array($data['va_numbers']) && isset($data['va_numbers'][0]) && is_array($data['va_numbers'][0])) {
            $entry = $data['va_numbers'][0];
            $bank = isset($entry['bank']) ? strtoupper(trim((string) $entry['bank'])) : $fallbackBank;
            $va = isset($entry['va_number']) ? trim((string) $entry['va_number']) : null;

            return [
                'bank' => $bank !== '' ? $bank : $fallbackBank,
                'va_number' => $va !== '' ? $va : null,
            ];
        }

        if (isset($data['permata_va_number']) && trim((string) $data['permata_va_number']) !== '') {
            return [
                'bank' => 'PERMATA',
                'va_number' => trim((string) $data['permata_va_number']),
            ];
        }

        if (isset($data['bill_key']) && trim((string) $data['bill_key']) !== '') {
            $billerCode = isset($data['biller_code']) ? trim((string) $data['biller_code']) : '';
            $billKey = trim((string) $data['bill_key']);

            return [
                'bank' => 'MANDIRI',
                'va_number' => $billerCode !== '' ? "{$billerCode} - {$billKey}" : $billKey,
            ];
        }

        return [
            'bank' => $fallbackBank,
            'va_number' => null,
        ];
    }

    public function parseMidtransTimestamp(mixed $raw): ?Carbon
    {
        if (! is_string($raw) || trim($raw) === '') {
            return null;
        }

        try {
            return Carbon::parse(trim($raw), 'Asia/Jakarta')->utc();
        } catch (\Throwable) {
            return null;
        }
    }
}
