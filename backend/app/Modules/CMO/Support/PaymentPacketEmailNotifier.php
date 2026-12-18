<?php

namespace App\Modules\CMO\Support;

use App\Mail\TransactionalNotificationMail;
use App\Models\PaymentPacketContract;
use App\Models\PaymentPacketInvoice;
use App\Services\TransactionalEmailService;
use Carbon\Carbon;

class PaymentPacketEmailNotifier
{
    public function __construct(
        protected TransactionalEmailService $emailService,
    ) {}

    public function sendInvoiceDetail(PaymentPacketInvoice $invoice): bool
    {
        $invoice->loadMissing([
            'companyOwner',
            'defaultPackage.packet',
            'paymentPacket.expedition',
        ]);

        $packet = $invoice->paymentPacket;
        $recipient = $packet?->email;
        if ($recipient === null || $this->emailService->normalizeRecipients($recipient) === []) {
            return false;
        }

        $packageName = $invoice->default_package_name
            ?: ($invoice->defaultPackage?->packet?->name ?? $invoice->defaultPackage?->brand_name ?? 'Paket Usaha');

        $rawVaNumber = $invoice->va_number !== null ? trim($invoice->va_number) : '';
        $displayVaNumber = $rawVaNumber !== ''
            ? (preg_replace('/\s*-\s*/', '', $rawVaNumber) ?? $rawVaNumber)
            : 'Menunggu VA';

        $details = [
            'Order ID' => $invoice->order_id,
            'Paket Usaha' => $packageName,
            'Harga Paket' => $this->formatIdr((float) $invoice->default_package_price),
            'Bahan Baku Tambahan' => $this->formatIdr((float) $invoice->additional_items_total),
            'Ongkos Kirim' => $this->formatIdr((float) $invoice->expedition_delivery_fee),
            'Total Tagihan' => $this->formatIdr((float) $invoice->gross_amount),
            'Metode Pembayaran' => $invoice->bank ? "{$invoice->bank} Virtual Account" : 'Mandiri Virtual Account',
            'Nomor VA' => $displayVaNumber,
        ];

        if ($rawVaNumber !== '' && str_contains($rawVaNumber, ' - ')) {
            [$billerCode, $billKey] = array_map('trim', explode(' - ', $rawVaNumber, 2));
            if ($billerCode !== '' && $billKey !== '') {
                $details['Kode Perusahaan (Biller)'] = $billerCode;
                $details['Kode Bayar (Bill Key)'] = $billKey;
            }
        }

        if ($invoice->expires_at !== null) {
            $details['Batas Waktu Pembayaran'] = $this->formatWibTimestamp($invoice->expires_at);
        }

        $isReorder = (bool) ($packet?->is_reorder ?? false);
        $customerName = $packet?->name ?: 'Mitra';
        $mailable = new TransactionalNotificationMail(
            emailSubject: $isReorder
                ? "Tagihan Pembayaran Reorder ({$invoice->order_id})"
                : "Tagihan Pembayaran Paket Usaha ({$invoice->order_id})",
            heading: $isReorder ? 'Rincian Tagihan Reorder' : 'Rincian Tagihan Paket Usaha',
            introLines: [
                "Halo {$customerName},",
                $isReorder
                    ? "Tagihan pembayaran Reorder Anda telah dibuat dengan Order ID {$invoice->order_id}. Silakan selesaikan pembayaran melalui Virtual Account berikut sebelum batas waktu berakhir."
                    : "Tagihan pembayaran Paket Usaha Anda telah dibuat dengan Order ID {$invoice->order_id}. Silakan selesaikan pembayaran melalui Virtual Account berikut sebelum batas waktu berakhir.",
            ],
            details: $details,
            outroLines: $isReorder
                ? ['Terima kasih telah melakukan pemesanan ulang bersama kami.']
                : [
                    'Setelah pembayaran berhasil diverifikasi, tautan Surat Kontrak Kemitraan akan dikirimkan ke email ini secara otomatis.',
                ],
        );

        return $this->dispatchSafely($recipient, $mailable);
    }

    public function sendContractSigningLink(
        PaymentPacketInvoice $invoice,
        ?PaymentPacketContract $contract = null
    ): bool {
        $invoice->loadMissing([
            'companyOwner',
            'defaultPackage.packet',
            'paymentPacket.contract',
        ]);

        $packet = $invoice->paymentPacket;
        $recipient = $packet?->email;
        $resolvedContract = $contract ?? $packet?->contract;

        if (
            $resolvedContract === null
            || $recipient === null
            || $this->emailService->normalizeRecipients($recipient) === []
        ) {
            return false;
        }

        $packageName = $invoice->default_package_name
            ?: ($invoice->defaultPackage?->packet?->name ?? $invoice->defaultPackage?->brand_name ?? 'Paket Usaha');
        $contractNumber = $resolvedContract->contract_code ?: sprintf('KTR-CMO-%05d', (int) $resolvedContract->getKey());
        $signingUrl = $this->emailService->buildFrontendUrl($resolvedContract->signingPath());

        $details = [
            'Nomor Kontrak' => $contractNumber,
            'Order ID Invoice' => $invoice->order_id,
            'Paket Usaha' => $packageName,
            'Total Dibayar' => $this->formatIdr((float) $invoice->gross_amount),
            'Status Pembayaran' => 'Lunas',
        ];

        if ($invoice->paid_at !== null) {
            $details['Waktu Lunas'] = $this->formatWibTimestamp($invoice->paid_at);
        }

        $customerName = $packet?->name ?: 'Mitra';
        $mailable = new TransactionalNotificationMail(
            emailSubject: "Pembayaran Lunas & Link Surat Kontrak ({$contractNumber})",
            heading: 'Pembayaran Diterima — Tandatangani Surat Kontrak',
            introLines: [
                "Halo {$customerName},",
                "Terima kasih, pembayaran untuk tagihan {$invoice->order_id} telah kami terima. Silakan buka tautan di bawah ini untuk membaca dan menandatangani Surat Kontrak Kemitraan Paket Usaha Anda secara digital.",
            ],
            details: $details,
            actionLabel: 'Buka & Tandatangani Surat Kontrak',
            actionUrl: $signingUrl,
            outroLines: [
                'Simpan tautan ini sebagai referensi dokumen kontrak resmi Anda.',
            ],
        );

        return $this->dispatchSafely($recipient, $mailable);
    }

    private function dispatchSafely(string $recipient, TransactionalNotificationMail $mailable): bool
    {
        try {
            return $this->emailService->sendIfValid($recipient, $mailable);
        } catch (\Throwable $exception) {
            report($exception);

            return false;
        }
    }

    private function formatIdr(float $amount): string
    {
        return 'Rp '.number_format($amount, 0, ',', '.');
    }

    private function formatWibTimestamp(Carbon $timestamp): string
    {
        return $timestamp->copy()->setTimezone('Asia/Jakarta')->format('d M Y, H:i').' WIB';
    }
}
