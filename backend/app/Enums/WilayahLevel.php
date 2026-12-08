<?php

namespace App\Enums;

use App\Enums\Concerns\HasEnumHelpers;

/**
 * Administrative hierarchy levels for Indonesian Wilayah spatial boundaries.
 */
enum WilayahLevel: string
{
    use HasEnumHelpers;

    case Provinsi = 'provinsi';
    case KabupatenKota = 'kabupaten_kota';
    case Kecamatan = 'kecamatan';
    case Kelurahan = 'kelurahan';

    public function label(): string
    {
        return match ($this) {
            self::Provinsi => 'Provinsi',
            self::KabupatenKota => 'Kabupaten / Kota',
            self::Kecamatan => 'Kecamatan',
            self::Kelurahan => 'Kelurahan / Desa',
        };
    }
}
