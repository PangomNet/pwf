<?php
/**
 * Pangom Web Framework: choose a language on the server, with the same order of
 * precedence as the browser module language.js: the address, the saved choice,
 * the browser's Accept-Language header, then the fallback.
 *
 * The class reads no globals and sets no cookies; pass the values in.
 *
 *   $language = \Pangom\Pwf\Language::negotiate(
 *       ['de', 'en'], 'en',
 *       requested: $_GET['hl'] ?? null,
 *       saved: $_COOKIE['lang'] ?? null,
 *       header: $_SERVER['HTTP_ACCEPT_LANGUAGE'] ?? null,
 *   );
 *
 * Send "Vary: Accept-Language" when a cached response depends on the header.
 *
 * SPDX-License-Identifier: MIT
 */

declare(strict_types=1);

namespace Pangom\Pwf;

final class Language
{
    /** @param list<string> $available */
    public static function negotiate(
        array $available,
        string $fallback = 'en',
        mixed $requested = null,
        mixed $saved = null,
        mixed $header = null
    ): string {
        foreach ([$requested, $saved, ...self::preferred($header)] as $candidate) {
            $match = self::match($candidate, $available);
            if ($match !== null) {
                return $match;
            }
        }
        return self::match($fallback, $available) ?? ($available[0] ?? $fallback);
    }

    /**
     * Exactly, then by base language, then a regional offer of that base.
     * The result is always one of $available, so it is safe in a file name.
     *
     * @param list<string> $available
     */
    public static function match(mixed $code, array $available): ?string
    {
        if (!is_string($code) || trim($code) === '') {
            return null;
        }
        $wanted = self::normalize($code);
        $base = explode('-', $wanted)[0];
        foreach ([$wanted, $base] as $probe) {
            foreach ($available as $item) {
                if (self::normalize($item) === $probe) {
                    return $item;
                }
            }
        }
        foreach ($available as $item) {
            if (explode('-', self::normalize($item))[0] === $base) {
                return $item;
            }
        }
        return null;
    }

    /** @return list<string> codes of an Accept-Language header, most wanted first */
    public static function preferred(mixed $header): array
    {
        if (!is_string($header)) {
            return [];
        }
        $weighted = [];
        foreach (explode(',', substr($header, 0, 1000)) as $position => $entry) {
            $parts = array_map('trim', explode(';', $entry));
            $weight = 1.0;
            foreach (array_slice($parts, 1) as $part) {
                if (preg_match('/^q\s*=\s*([0-9.]+)$/i', $part, $found)) {
                    $weight = (float)$found[1];
                }
            }
            if ($parts[0] !== '' && $parts[0] !== '*' && $weight > 0) {
                $weighted[] = [$weight, $position, $parts[0]];
            }
        }
        usort($weighted, static fn (array $a, array $b): int => [$b[0], $a[1]] <=> [$a[0], $b[1]]);
        return array_column($weighted, 2);
    }

    private static function normalize(string $code): string
    {
        return strtolower(str_replace('_', '-', trim($code)));
    }
}
