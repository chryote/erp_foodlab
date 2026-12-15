<?php

namespace App\Modules\CMO\Support;

use App\Models\KabupatenKota;
use App\Models\Mitra;
use App\Models\PaymentPacket;
use App\Models\PaymentPacketContract;
use App\Models\PaymentPacketInvoice;
use App\Models\Provinsi;
use Illuminate\Support\Str;

class PacketDocumentCodeGenerator
{
    public const PREFIX_CONTRACT = 'KTR';

    public const PREFIX_INVOICE = 'INV';

    public const PREFIX_MITRA = 'MTR';

    /**
     * Two-letter codes keyed by Kemendagri 2-digit province code.
     *
     * @var array<string, string>
     */
    private const PROVINCE_BY_KEMENDAGRI_CODE = [
        '11' => 'AC',
        '12' => 'SU',
        '13' => 'SB',
        '14' => 'RI',
        '15' => 'JM',
        '16' => 'SS',
        '17' => 'BE',
        '18' => 'LA',
        '19' => 'BB',
        '21' => 'KR',
        '31' => 'JK',
        '32' => 'JB',
        '33' => 'JT',
        '34' => 'YK',
        '35' => 'JI',
        '36' => 'BT',
        '51' => 'BA',
        '52' => 'NB',
        '53' => 'NT',
        '61' => 'KB',
        '62' => 'KT',
        '63' => 'KS',
        '64' => 'KI',
        '65' => 'KU',
        '71' => 'SA',
        '72' => 'ST',
        '73' => 'SN',
        '74' => 'SG',
        '75' => 'GO',
        '76' => 'SR',
        '81' => 'MA',
        '82' => 'MU',
        '91' => 'PA',
        '92' => 'PB',
        '93' => 'PS',
        '94' => 'PT',
        '95' => 'PP',
        '96' => 'PD',
    ];

    /**
     * Two-letter codes keyed by normalized province name.
     *
     * @var array<string, string>
     */
    private const PROVINCE_BY_NAME = [
        'aceh' => 'AC',
        'nanggroe aceh darussalam' => 'AC',
        'sumatera utara' => 'SU',
        'sumatera barat' => 'SB',
        'riau' => 'RI',
        'jambi' => 'JM',
        'sumatera selatan' => 'SS',
        'bengkulu' => 'BE',
        'lampung' => 'LA',
        'kepulauan bangka belitung' => 'BB',
        'bangka belitung' => 'BB',
        'kepulauan riau' => 'KR',
        'daerah khusus ibukota jakarta' => 'JK',
        'dki jakarta' => 'JK',
        'jakarta' => 'JK',
        'jawa barat' => 'JB',
        'jawa tengah' => 'JT',
        'daerah istimewa yogyakarta' => 'YK',
        'di yogyakarta' => 'YK',
        'yogyakarta' => 'YK',
        'jogjakarta' => 'YK',
        'jawa timur' => 'JI',
        'banten' => 'BT',
        'bali' => 'BA',
        'nusa tenggara barat' => 'NB',
        'nusa tenggara timur' => 'NT',
        'kalimantan barat' => 'KB',
        'kalimantan tengah' => 'KT',
        'kalimantan selatan' => 'KS',
        'kalimantan timur' => 'KI',
        'kalimantan utara' => 'KU',
        'sulawesi utara' => 'SA',
        'sulawesi tengah' => 'ST',
        'sulawesi selatan' => 'SN',
        'sulawesi tenggara' => 'SG',
        'gorontalo' => 'GO',
        'sulawesi barat' => 'SR',
        'maluku' => 'MA',
        'maluku utara' => 'MU',
        'papua' => 'PA',
        'papua barat' => 'PB',
        'papua selatan' => 'PS',
        'papua tengah' => 'PT',
        'papua pegunungan' => 'PP',
        'papua barat daya' => 'PD',
    ];

    /**
     * Explicit overrides for common single-word/compound kabupaten/kota names.
     *
     * @var array<string, string>
     */
    private const KABUPATEN_OVERRIDES = [
        'yogyakarta' => 'YK',
        'jogjakarta' => 'YK',
        'sleman' => 'SL',
        'gunungkidul' => 'GK',
        'gunung kidul' => 'GK',
        'bandung' => 'BD',
        'semarang' => 'SM',
        'surabaya' => 'SB',
    ];

    public function generateContractCode(PaymentPacket $packet): string
    {
        return $this->generateUniqueCode(
            self::PREFIX_CONTRACT,
            $packet,
            static fn (string $candidate): bool => PaymentPacketContract::withTrashed()
                ->where('contract_code', $candidate)
                ->exists()
        );
    }

    public function generateInvoiceOrderId(PaymentPacket $packet): string
    {
        return $this->generateUniqueCode(
            self::PREFIX_INVOICE,
            $packet,
            static fn (string $candidate): bool => PaymentPacketInvoice::withTrashed()
                ->where('order_id', $candidate)
                ->exists()
        );
    }

    public function generateMitraCode(PaymentPacket $packet): string
    {
        return $this->generateUniqueCode(
            self::PREFIX_MITRA,
            $packet,
            static fn (string $candidate): bool => Mitra::withTrashed()
                ->where('mitra_code', $candidate)
                ->exists()
        );
    }

    public function formatForPacket(string $prefix, PaymentPacket $packet, ?string $randomDigits = null): string
    {
        $packet->loadMissing(['provinsi', 'kabupatenKota']);

        return $this->formatCode(
            $prefix,
            $packet->provinsi,
            $packet->kabupatenKota,
            $randomDigits
        );
    }

    public function formatCode(
        string $prefix,
        ?Provinsi $provinsi,
        ?KabupatenKota $kabupaten,
        ?string $randomDigits = null
    ): string {
        $cleanPrefix = strtoupper(trim($prefix));
        $provCode = $this->resolveProvinsiCode($provinsi);
        $kabCode = $this->resolveKabupatenCode($kabupaten);
        $digits = $randomDigits ?? $this->randomSixDigits();

        return sprintf('%s-%s-%s-%s', $cleanPrefix, $provCode, $kabCode, $digits);
    }

    public function resolveProvinsiCode(?Provinsi $provinsi): string
    {
        if ($provinsi === null) {
            return 'XX';
        }

        $normalizedName = $this->normalizeRegionName((string) $provinsi->name, [
            'provinsi',
            'prov',
        ]);

        if ($normalizedName !== '' && isset(self::PROVINCE_BY_NAME[$normalizedName])) {
            return self::PROVINCE_BY_NAME[$normalizedName];
        }

        if (str_contains($normalizedName, 'yogyakarta') || str_contains($normalizedName, 'jogjakarta')) {
            return 'YK';
        }

        if (str_contains($normalizedName, 'jakarta')) {
            return 'JK';
        }

        $rawCode = trim((string) $provinsi->code);
        if ($rawCode !== '' && isset(self::PROVINCE_BY_KEMENDAGRI_CODE[$rawCode])) {
            return self::PROVINCE_BY_KEMENDAGRI_CODE[$rawCode];
        }

        return $this->abbreviateWords($normalizedName);
    }

    public function resolveKabupatenCode(?KabupatenKota $kabupaten): string
    {
        if ($kabupaten === null) {
            return 'XX';
        }

        $normalizedName = $this->normalizeRegionName((string) $kabupaten->name, [
            'kabupaten administrasi',
            'kota administrasi',
            'kabupaten',
            'kab',
            'kota',
            'adm',
        ]);

        if ($normalizedName !== '' && isset(self::KABUPATEN_OVERRIDES[$normalizedName])) {
            return self::KABUPATEN_OVERRIDES[$normalizedName];
        }

        return $this->abbreviateWords($normalizedName);
    }

    /**
     * @param  callable(string): bool  $existsCheck
     */
    private function generateUniqueCode(string $prefix, PaymentPacket $packet, callable $existsCheck): string
    {
        $packet->loadMissing(['provinsi', 'kabupatenKota']);

        for ($attempt = 0; $attempt < 30; $attempt++) {
            $candidate = $this->formatCode(
                $prefix,
                $packet->provinsi,
                $packet->kabupatenKota,
                $this->randomSixDigits()
            );

            if (! $existsCheck($candidate)) {
                return $candidate;
            }
        }

        // Unlikely fallback using 8 digits if all 30 6-digit attempts collided
        return $this->formatCode(
            $prefix,
            $packet->provinsi,
            $packet->kabupatenKota,
            str_pad((string) random_int(0, 99999999), 8, '0', STR_PAD_LEFT)
        );
    }

    private function randomSixDigits(): string
    {
        return str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    }

    /**
     * @param  list<string>  $prefixesToStrip
     */
    private function normalizeRegionName(string $name, array $prefixesToStrip): string
    {
        $ascii = Str::lower(Str::ascii(trim($name)));
        $cleaned = preg_replace('/[^a-z0-9\s]+/', ' ', $ascii) ?? '';
        $collapsed = trim(preg_replace('/\s+/', ' ', $cleaned) ?? '');

        foreach ($prefixesToStrip as $prefix) {
            if ($collapsed === $prefix) {
                return '';
            }
            if (str_starts_with($collapsed, $prefix.' ')) {
                $collapsed = trim(substr($collapsed, strlen($prefix) + 1));
            }
        }

        return $collapsed;
    }

    private function abbreviateWords(string $normalizedName): string
    {
        if ($normalizedName === '') {
            return 'XX';
        }

        $tokens = preg_split('/\s+/', $normalizedName) ?: [];
        $alphaTokens = array_values(array_filter(
            array_map(
                static fn (string $token): string => preg_replace('/[^a-z]/', '', $token) ?? '',
                $tokens
            ),
            static fn (string $token): bool => $token !== ''
        ));

        if ($alphaTokens === []) {
            return 'XX';
        }

        if (count($alphaTokens) === 1) {
            $letters = strtoupper(substr($alphaTokens[0], 0, 2));

            return str_pad($letters, 2, 'X');
        }

        return strtoupper($alphaTokens[0][0].$alphaTokens[1][0]);
    }
}
