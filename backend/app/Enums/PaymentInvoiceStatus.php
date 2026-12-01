<?php

namespace App\Enums;

use App\Enums\Concerns\HasEnumHelpers;

/**
 * Payment status lifecycle for CMO payment packet invoices.
 */
enum PaymentInvoiceStatus: string
{
    use HasEnumHelpers;

    case Pending = 'pending';
    case Paid = 'paid';
    case Expired = 'expired';
    case Failed = 'failed';
    case Void = 'void';

    /**
     * Human-readable Indonesian display name.
     */
    public function nama(): string
    {
        return match ($this) {
            self::Pending => 'Menunggu Pembayaran',
            self::Paid => 'Lunas',
            self::Expired => 'Kedaluwarsa',
            self::Failed => 'Gagal',
            self::Void => 'Dibatalkan',
        };
    }
}
