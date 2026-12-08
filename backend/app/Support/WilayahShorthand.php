<?php

namespace App\Support;

/**
 * Generates concise Indonesian display shorthands (e.g. "Jawa Barat" -> "JaBar")
 * for administrative regions across Provinsi, Kabupaten/Kota, Kecamatan, and Kelurahan.
 */
final class WilayahShorthand
{
    /**
     * @var array<string, string>
     */
    private const ALIASES = [
        'daerah khusus ibukota jakarta' => 'DKI Jakarta',
        'daerah istimewa yogyakarta' => 'DIY',
        'kepulauan bangka belitung' => 'Babel',
        'kepulauan riau' => 'Kepri',
        'nusa tenggara barat' => 'NTB',
        'nusa tenggara timur' => 'NTT',
    ];

    /**
     * @var array<string, string>
     */
    private const WORD_OVERRIDES = [
        'tenggara' => 'Tra',
    ];

    public static function generate(string $name): ?string
    {
        $normalized = InputNormalizer::nullableText($name);
        if ($normalized === null) {
            return null;
        }

        $lower = mb_strtolower($normalized);
        if (isset(self::ALIASES[$lower])) {
            return self::ALIASES[$lower];
        }

        $prefix = '';
        $body = $normalized;
        if (preg_match('/^(Kota\s+Administrasi|Kabupaten\s+Administrasi|Kabupaten|Kota)\s+(.+)$/iu', $normalized, $matches)) {
            $prefixLower = mb_strtolower($matches[1]);
            $prefix = str_starts_with($prefixLower, 'kota') ? 'Kota ' : 'Kab. ';
            $body = trim($matches[2]);
        }

        $words = preg_split('/[\s\-\/]+/u', $body, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        if (count($words) <= 1) {
            return mb_substr($prefix.$body, 0, 50);
        }

        $shortWords = [];
        $lastIndex = count($words) - 1;

        foreach ($words as $index => $word) {
            $wordLower = mb_strtolower($word);

            if (isset(self::WORD_OVERRIDES[$wordLower])) {
                $shortWords[] = self::WORD_OVERRIDES[$wordLower];
                continue;
            }

            if (mb_strlen($word) <= 3) {
                $shortWords[] = ucfirst($wordLower);
                continue;
            }

            // Capture open first syllable (e.g. "Jawa" -> "Ja") on short 4-char CVCV leading words
            if (
                $index < $lastIndex
                && mb_strlen($word) === 4
                && preg_match('/^([bcdfghjklmnpqrstvwxyz][aeiou])[bcdfghjklmnpqrstvwxyz][aeiou]$/iu', $word, $wordMatch)
            ) {
                $shortWords[] = ucfirst(mb_strtolower($wordMatch[1]));
                continue;
            }

            // Capture Indonesian initial syllable C* V (ng|ny|sy|kh|C)? (e.g. "Barat" -> "Bar", "Tengah" -> "Teng")
            if (preg_match('/^([bcdfghjklmnpqrstvwxyz]*[aeiou](?:ng|ny|sy|kh|[bcdfghjklmnpqrstvwxyz])?)/iu', $word, $wordMatch)) {
                $part = $wordMatch[1];
                if (mb_strlen($part) === 1 && preg_match('/^[aeiou][bcdfghjklmnpqrstvwxyz]/iu', $word)) {
                    $part = mb_substr($word, 0, 2);
                }
                $shortWords[] = ucfirst(mb_strtolower(mb_substr($part, 0, 4)));
                continue;
            }

            $shortWords[] = ucfirst(mb_strtolower(mb_substr($word, 0, 3)));
        }

        return mb_substr($prefix.implode('', $shortWords), 0, 50);
    }
}
