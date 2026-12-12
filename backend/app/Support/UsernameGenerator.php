<?php

namespace App\Support;

use App\Models\User;

/**
 * Generates and normalizes unique lowercase usernames derived from the first
 * whitespace-delimited word of a user's display name.
 */
final class UsernameGenerator
{
    public const MAX_LENGTH = 150;

    private const MAX_BASE_LENGTH = 120;

    public static function baseFromName(string $name): string
    {
        $normalized = InputNormalizer::text($name) ?? '';
        $firstWord = preg_split('/\s+/u', $normalized, 2)[0] ?? '';

        if ($firstWord === '') {
            $firstWord = 'user';
        }

        $base = mb_strtolower($firstWord, 'UTF-8');

        return mb_substr($base, 0, self::MAX_BASE_LENGTH, 'UTF-8');
    }

    public static function normalize(?string $username): ?string
    {
        if ($username === null) {
            return null;
        }

        $trimmed = trim($username);
        if ($trimmed === '') {
            return '';
        }

        return mb_strtolower($trimmed, 'UTF-8');
    }

    public static function generateUnique(string $name, ?int $ignoreUserId = null, bool $sharedLock = false): string
    {
        $base = self::baseFromName($name);
        $candidate = $base;
        $suffix = 2;

        while (self::existsCaseInsensitive($candidate, $ignoreUserId, $sharedLock)) {
            $candidate = $base.$suffix;
            $suffix++;
        }

        return $candidate;
    }

    public static function existsCaseInsensitive(string $username, ?int $ignoreUserId = null, bool $sharedLock = false): bool
    {
        $normalized = self::normalize($username);
        if ($normalized === null || $normalized === '') {
            return false;
        }

        $query = User::query()
            ->whereRaw('LOWER(username) = ?', [$normalized])
            ->when($ignoreUserId !== null, static fn ($q) => $q->whereKeyNot($ignoreUserId));

        if ($sharedLock) {
            $query->sharedLock();
        }

        return $query->exists();
    }
}
