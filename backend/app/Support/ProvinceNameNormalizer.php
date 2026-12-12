<?php

namespace App\Support;

use App\Models\Provinsi;

/**
 * Normalizes English, abbreviated, and prefixed Indonesian province names
 * (such as Google Places API results) to the canonical `provinsi.name`.
 */
final class ProvinceNameNormalizer
{
    /**
     * Map normalized alias keys to canonical Indonesian province keys (lowercase).
     *
     * @var array<string, string>
     */
    private const ALIAS_TO_CANONICAL_KEY = [
        'aceh' => 'aceh',
        'nanggroe aceh darussalam' => 'aceh',
        'nad' => 'aceh',
        'daerah istimewa aceh' => 'aceh',
        'special region of aceh' => 'aceh',

        'sumatera utara' => 'sumatera utara',
        'sumatra utara' => 'sumatera utara',
        'north sumatra' => 'sumatera utara',
        'north sumatera' => 'sumatera utara',
        'sumut' => 'sumatera utara',

        'sumatera barat' => 'sumatera barat',
        'sumatra barat' => 'sumatera barat',
        'west sumatra' => 'sumatera barat',
        'west sumatera' => 'sumatera barat',
        'sumbar' => 'sumatera barat',

        'riau' => 'riau',
        'jambi' => 'jambi',

        'sumatera selatan' => 'sumatera selatan',
        'sumatra selatan' => 'sumatera selatan',
        'south sumatra' => 'sumatera selatan',
        'south sumatera' => 'sumatera selatan',
        'sumsel' => 'sumatera selatan',

        'bengkulu' => 'bengkulu',
        'lampung' => 'lampung',

        'kepulauan bangka belitung' => 'kepulauan bangka belitung',
        'kep bangka belitung' => 'kepulauan bangka belitung',
        'kep. bangka belitung' => 'kepulauan bangka belitung',
        'bangka belitung' => 'kepulauan bangka belitung',
        'bangka belitung islands' => 'kepulauan bangka belitung',
        'bangka-belitung islands' => 'kepulauan bangka belitung',
        'babel' => 'kepulauan bangka belitung',

        'kepulauan riau' => 'kepulauan riau',
        'kep riau' => 'kepulauan riau',
        'kep. riau' => 'kepulauan riau',
        'riau islands' => 'kepulauan riau',
        'kepri' => 'kepulauan riau',

        'daerah khusus ibukota jakarta' => 'daerah khusus ibukota jakarta',
        'dki jakarta' => 'daerah khusus ibukota jakarta',
        'jakarta' => 'daerah khusus ibukota jakarta',
        'daerah khusus jakarta' => 'daerah khusus ibukota jakarta',
        'special capital region of jakarta' => 'daerah khusus ibukota jakarta',
        'jakarta special capital region' => 'daerah khusus ibukota jakarta',
        'dkj' => 'daerah khusus ibukota jakarta',

        'jawa barat' => 'jawa barat',
        'west java' => 'jawa barat',
        'jabar' => 'jawa barat',

        'jawa tengah' => 'jawa tengah',
        'central java' => 'jawa tengah',
        'jateng' => 'jawa tengah',

        'daerah istimewa yogyakarta' => 'daerah istimewa yogyakarta',
        'd.i. yogyakarta' => 'daerah istimewa yogyakarta',
        'di yogyakarta' => 'daerah istimewa yogyakarta',
        'diy' => 'daerah istimewa yogyakarta',
        'yogyakarta' => 'daerah istimewa yogyakarta',
        'special region of yogyakarta' => 'daerah istimewa yogyakarta',
        'yogyakarta special region' => 'daerah istimewa yogyakarta',
        'jogjakarta' => 'daerah istimewa yogyakarta',
        'jogja' => 'daerah istimewa yogyakarta',

        'jawa timur' => 'jawa timur',
        'east java' => 'jawa timur',
        'jatim' => 'jawa timur',

        'banten' => 'banten',
        'bali' => 'bali',

        'nusa tenggara barat' => 'nusa tenggara barat',
        'west nusa tenggara' => 'nusa tenggara barat',
        'ntb' => 'nusa tenggara barat',

        'nusa tenggara timur' => 'nusa tenggara timur',
        'east nusa tenggara' => 'nusa tenggara timur',
        'ntt' => 'nusa tenggara timur',

        'kalimantan barat' => 'kalimantan barat',
        'west kalimantan' => 'kalimantan barat',
        'west borneo' => 'kalimantan barat',
        'kalbar' => 'kalimantan barat',

        'kalimantan tengah' => 'kalimantan tengah',
        'central kalimantan' => 'kalimantan tengah',
        'central borneo' => 'kalimantan tengah',
        'kalteng' => 'kalimantan tengah',

        'kalimantan selatan' => 'kalimantan selatan',
        'south kalimantan' => 'kalimantan selatan',
        'south borneo' => 'kalimantan selatan',
        'kalsel' => 'kalimantan selatan',

        'kalimantan timur' => 'kalimantan timur',
        'east kalimantan' => 'kalimantan timur',
        'east borneo' => 'kalimantan timur',
        'kaltim' => 'kalimantan timur',

        'kalimantan utara' => 'kalimantan utara',
        'north kalimantan' => 'kalimantan utara',
        'north borneo' => 'kalimantan utara',
        'kalut' => 'kalimantan utara',
        'kaltara' => 'kalimantan utara',

        'sulawesi utara' => 'sulawesi utara',
        'north sulawesi' => 'sulawesi utara',
        'sulut' => 'sulawesi utara',

        'sulawesi tengah' => 'sulawesi tengah',
        'central sulawesi' => 'sulawesi tengah',
        'sulteng' => 'sulawesi tengah',

        'sulawesi selatan' => 'sulawesi selatan',
        'south sulawesi' => 'sulawesi selatan',
        'sulsel' => 'sulawesi selatan',

        'sulawesi tenggara' => 'sulawesi tenggara',
        'southeast sulawesi' => 'sulawesi tenggara',
        'south east sulawesi' => 'sulawesi tenggara',
        'south-east sulawesi' => 'sulawesi tenggara',
        'sultra' => 'sulawesi tenggara',

        'gorontalo' => 'gorontalo',

        'sulawesi barat' => 'sulawesi barat',
        'west sulawesi' => 'sulawesi barat',
        'sulbar' => 'sulawesi barat',

        'maluku' => 'maluku',
        'moluccas' => 'maluku',

        'maluku utara' => 'maluku utara',
        'north maluku' => 'maluku utara',
        'north moluccas' => 'maluku utara',
        'malut' => 'maluku utara',

        'papua' => 'papua',

        'papua barat' => 'papua barat',
        'west papua' => 'papua barat',
        'pabar' => 'papua barat',

        'papua selatan' => 'papua selatan',
        'south papua' => 'papua selatan',
        'pasel' => 'papua selatan',

        'papua tengah' => 'papua tengah',
        'central papua' => 'papua tengah',
        'pateng' => 'papua tengah',

        'papua pegunungan' => 'papua pegunungan',
        'highland papua' => 'papua pegunungan',
        'papeg' => 'papua pegunungan',

        'papua barat daya' => 'papua barat daya',
        'southwest papua' => 'papua barat daya',
        'south west papua' => 'papua barat daya',
        'south-west papua' => 'papua barat daya',
        'pbd' => 'papua barat daya',
    ];

    /**
     * Formal Indonesian fallback names by canonical key (used when `provinsi` table is empty, e.g. unit tests).
     *
     * @var array<string, string>
     */
    private const CANONICAL_FALLBACK_NAMES = [
        'aceh' => 'Aceh',
        'sumatera utara' => 'Sumatera Utara',
        'sumatera barat' => 'Sumatera Barat',
        'riau' => 'Riau',
        'jambi' => 'Jambi',
        'sumatera selatan' => 'Sumatera Selatan',
        'bengkulu' => 'Bengkulu',
        'lampung' => 'Lampung',
        'kepulauan bangka belitung' => 'Kepulauan Bangka Belitung',
        'kepulauan riau' => 'Kepulauan Riau',
        'daerah khusus ibukota jakarta' => 'Daerah Khusus Ibukota Jakarta',
        'jawa barat' => 'Jawa Barat',
        'jawa tengah' => 'Jawa Tengah',
        'daerah istimewa yogyakarta' => 'Daerah Istimewa Yogyakarta',
        'jawa timur' => 'Jawa Timur',
        'banten' => 'Banten',
        'bali' => 'Bali',
        'nusa tenggara barat' => 'Nusa Tenggara Barat',
        'nusa tenggara timur' => 'Nusa Tenggara Timur',
        'kalimantan barat' => 'Kalimantan Barat',
        'kalimantan tengah' => 'Kalimantan Tengah',
        'kalimantan selatan' => 'Kalimantan Selatan',
        'kalimantan timur' => 'Kalimantan Timur',
        'kalimantan utara' => 'Kalimantan Utara',
        'sulawesi utara' => 'Sulawesi Utara',
        'sulawesi tengah' => 'Sulawesi Tengah',
        'sulawesi selatan' => 'Sulawesi Selatan',
        'sulawesi tenggara' => 'Sulawesi Tenggara',
        'gorontalo' => 'Gorontalo',
        'sulawesi barat' => 'Sulawesi Barat',
        'maluku' => 'Maluku',
        'maluku utara' => 'Maluku Utara',
        'papua' => 'Papua',
        'papua barat' => 'Papua Barat',
        'papua selatan' => 'Papua Selatan',
        'papua tengah' => 'Papua Tengah',
        'papua pegunungan' => 'Papua Pegunungan',
        'papua barat daya' => 'Papua Barat Daya',
    ];

    public static function normalizeKey(string $name): string
    {
        $cleaned = InputNormalizer::text($name) ?? '';
        if ($cleaned === '') {
            return '';
        }

        $lower = mb_strtolower($cleaned, 'UTF-8');
        $lower = preg_replace('/^(provinsi|province of|prov\.?)\s+/u', '', $lower) ?? $lower;
        $lower = preg_replace('/\s+province$/u', '', $lower) ?? $lower;
        $lower = trim(preg_replace('/\s+/u', ' ', $lower) ?? $lower);

        return self::ALIAS_TO_CANONICAL_KEY[$lower] ?? $lower;
    }

    /**
     * Build a lookup map of canonical key -> database `provinsi.name`.
     *
     * @return array<string, string>
     */
    public static function databaseProvinceMap(): array
    {
        $map = [];
        $names = Provinsi::query()
            ->whereNull('deleted_at')
            ->orderBy('id')
            ->pluck('name');

        foreach ($names as $dbName) {
            if (! is_string($dbName) || trim($dbName) === '') {
                continue;
            }
            $key = self::normalizeKey($dbName);
            if ($key !== '' && ! isset($map[$key])) {
                $map[$key] = $dbName;
            }
        }

        return $map;
    }

    /**
     * Resolve a raw province string to its canonical database `provinsi.name`.
     *
     * @param  array<string, string>|null  $databaseMap
     */
    public static function canonicalize(?string $name, ?array $databaseMap = null): string
    {
        $trimmed = $name !== null ? (InputNormalizer::nullableText($name) ?? '') : '';
        if ($trimmed === '') {
            return 'Belum diketahui';
        }

        $key = self::normalizeKey($trimmed);
        if ($key === '' || $key === 'belum diketahui') {
            return 'Belum diketahui';
        }

        $map = $databaseMap ?? self::databaseProvinceMap();
        if (isset($map[$key])) {
            return $map[$key];
        }

        return self::CANONICAL_FALLBACK_NAMES[$key] ?? $trimmed;
    }
}
