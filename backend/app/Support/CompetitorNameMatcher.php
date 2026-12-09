<?php

namespace App\Support;

use Normalizer;

/**
 * Matches CompetitorPlace names against the parent Competitor master name
 * using case-insensitive and diacritic-folded comparison (e.g. Nescafe, NESCAFE, Nescafé).
 */
final class CompetitorNameMatcher
{
    public static function normalize(string $value): string
    {
        $normalized = InputNormalizer::text($value) ?? '';
        if ($normalized === '') {
            return '';
        }

        if (class_exists(Normalizer::class)) {
            $decomposed = Normalizer::normalize($normalized, Normalizer::FORM_KD);
            if (is_string($decomposed)) {
                $normalized = $decomposed;
            }
        }

        $withoutMarks = preg_replace('/\p{M}+/u', '', $normalized) ?? $normalized;
        $collapsed = InputNormalizer::text($withoutMarks) ?? '';

        return mb_strtolower($collapsed, 'UTF-8');
    }

    public static function matches(string $placeName, string $competitorName): bool
    {
        $normalizedPlace = self::normalize($placeName);
        $normalizedCompetitor = self::normalize($competitorName);

        if ($normalizedPlace === '' || $normalizedCompetitor === '') {
            return false;
        }

        return str_contains($normalizedPlace, $normalizedCompetitor);
    }
}
