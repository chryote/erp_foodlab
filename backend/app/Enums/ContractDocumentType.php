<?php

namespace App\Enums;

use App\Enums\Concerns\HasEnumHelpers;

/**
 * Document types attached to CMO payment packet contracts.
 */
enum ContractDocumentType: string
{
    use HasEnumHelpers;

    case AkadKredit = 'akad_kredit';
    case SuratPerjanjian = 'surat_perjanjian';
    case Ktp = 'ktp';
    case BeritaAcara = 'berita_acara';
    case Other = 'other';

    /**
     * Human-readable Indonesian display name.
     */
    public function nama(): string
    {
        return match ($this) {
            self::AkadKredit => 'Akad Kredit',
            self::SuratPerjanjian => 'Surat Perjanjian',
            self::Ktp => 'KTP',
            self::BeritaAcara => 'Berita Acara',
            self::Other => 'Lainnya',
        };
    }
}
