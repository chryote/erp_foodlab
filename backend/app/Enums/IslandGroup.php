<?php

namespace App\Enums;

use App\Enums\Concerns\HasEnumHelpers;

/**
 * Major island grouping for Indonesian provinces (Provinsi).
 */
enum IslandGroup: string
{
    use HasEnumHelpers;

    case SUMATERA = 'sumatera';
    case JAWA = 'jawa';
    case BALI = 'bali';
    case LOMBOK = 'lombok';
    case KALIMANTAN = 'kalimantan';
    case SULAWESI = 'sulawesi';
    case MALUKU = 'maluku';
    case PAPUA = 'papua';

    /**
     * Human-readable Indonesian display name.
     */
    public function nama(): string
    {
        return match ($this) {
            self::SUMATERA => 'Sumatera',
            self::JAWA => 'Jawa',
            self::BALI => 'Bali',
            self::LOMBOK => 'Lombok',
            self::KALIMANTAN => 'Kalimantan',
            self::SULAWESI => 'Sulawesi',
            self::MALUKU => 'Maluku',
            self::PAPUA => 'Papua',
        };
    }

    /**
     * Resolve the major island group from an authoritative 2-digit Kemendagri province code.
     */
    public static function fromProvinsiCode(?string $code): ?self
    {
        if ($code === null) {
            return null;
        }

        $trimmed = trim($code);

        return match ($trimmed) {
            '11', '12', '13', '14', '15', '16', '17', '18', '19', '21' => self::SUMATERA,
            '31', '32', '33', '34', '35', '36' => self::JAWA,
            '51' => self::BALI,
            '52', '53' => self::LOMBOK,
            '61', '62', '63', '64', '65' => self::KALIMANTAN,
            '71', '72', '73', '74', '75', '76' => self::SULAWESI,
            '81', '82' => self::MALUKU,
            '91', '92', '93', '94', '95', '96' => self::PAPUA,
            default => null,
        };
    }
}
