<?php

namespace App\Enums;

use App\Enums\Concerns\HasEnumHelpers;

/**
 * Supported bank providers for company bank accounts (Master Rekening Perusahaan).
 */
enum BankProvider: string
{
    use HasEnumHelpers;

    case BCA = 'BCA';
    case Mandiri = 'Mandiri';
    case BNI = 'BNI';
    case BRI = 'BRI';
    case BSI = 'BSI';
    case CIMBNiaga = 'CIMB Niaga';
    case Permata = 'Permata';
    case Danamon = 'Danamon';
    case BTN = 'BTN';
    case OCBCNISP = 'OCBC NISP';
    case BankJago = 'Bank Jago';
    case SeaBank = 'SeaBank';
    case BJB = 'BJB';
    case BankMega = 'Bank Mega';
    case Panin = 'Panin';
    case Lainnya = 'Lainnya';

    /**
     * Human-readable Indonesian display name.
     */
    public function nama(): string
    {
        return $this->value;
    }
}
