<?php
/**
 * Named adapter: merge recent WordPress posts into one same-origin JSON feed.
 *
 * Visitors only ever talk to your own server, so the source sites never see
 * their addresses. The result is cached; when every source fails, an older
 * cache is served instead of an empty list. Requires PHP 8.0 or newer and
 * allow_url_fopen.
 *
 *   require __DIR__ . '/pwf/integrations/php/wordpress-feed.php';
 *   \Pangom\Pwf\WordPressFeed::send([
 *       'news' => ['label' => 'News', 'site' => 'https://news.example.org/'],
 *   ], __DIR__ . '/cache/feed.json');
 *
 * Sources and cache path come from your code. Never build them from request data.
 */

declare(strict_types=1);

namespace Pangom\Pwf;

final class WordPressFeed
{
    private const MAX_BYTES = 1_048_576;

    /**
     * @param array<string, array{label: string, site: string}> $sources
     * @param (callable(string): (string|false))|null $fetch replaces the HTTP request, for tests
     * @return string JSON list of {source, label, title, link, date}, newest first
     */
    public static function json(
        array $sources,
        string $cacheFile,
        int $ttl = 900,
        int $perSource = 5,
        ?callable $fetch = null
    ): string {
        if (is_file($cacheFile) && time() - (int) filemtime($cacheFile) < $ttl) {
            $cached = file_get_contents($cacheFile);
            if ($cached !== false && $cached !== '') {
                return $cached;
            }
        }

        $fetch ??= self::request(...);
        $items = [];
        foreach ($sources as $key => $source) {
            $url = rtrim($source['site'], '/') . '/wp-json/wp/v2/posts?per_page='
                . max(1, min(20, $perSource)) . '&_fields=title,date,link';
            $raw = $fetch($url);
            if (is_string($raw)) {
                array_push($items, ...self::parse($raw, (string) $key, $source['label']));
            }
        }
        usort($items, static fn (array $a, array $b): int => strcmp($b['date'], $a['date']));

        if ($items !== []) {
            $json = json_encode($items, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
            if ($json !== false) {
                $directory = dirname($cacheFile);
                if (is_dir($directory) || @mkdir($directory, 0755, true)) {
                    @file_put_contents($cacheFile, $json, LOCK_EX);
                }
                return $json;
            }
        }
        $stale = is_file($cacheFile) ? file_get_contents($cacheFile) : false;
        return $stale !== false && $stale !== '' ? $stale : '[]';
    }

    /** Send the feed as the response. */
    public static function send(array $sources, string $cacheFile, int $ttl = 900, int $perSource = 5): void
    {
        $json = self::json($sources, $cacheFile, $ttl, $perSource);
        header('Content-Type: application/json; charset=utf-8');
        header('X-Content-Type-Options: nosniff');
        echo $json;
    }

    /** @return list<array{source: string, label: string, title: string, link: string, date: string}> */
    private static function parse(string $raw, string $key, string $label): array
    {
        $posts = json_decode($raw, true);
        if (!is_array($posts)) {
            return [];
        }
        $items = [];
        foreach ($posts as $post) {
            $title = $post['title']['rendered'] ?? null;
            $link = $post['link'] ?? null;
            $date = $post['date'] ?? null;
            if (!is_string($title) || !is_string($link) || !is_string($date) || !preg_match('#^https?://#i', $link)) {
                continue;
            }
            // Plain text only; clients still insert it as text.
            $items[] = [
                'source' => $key,
                'label' => $label,
                'title' => trim(html_entity_decode(strip_tags($title), ENT_QUOTES | ENT_HTML5, 'UTF-8')),
                'link' => $link,
                'date' => $date,
            ];
        }
        return $items;
    }

    private static function request(string $url): string|false
    {
        $context = stream_context_create([
            'http' => ['timeout' => 5, 'header' => "User-Agent: PWF-Feed-Adapter/1.0\r\nAccept: application/json\r\n"],
        ]);
        return @file_get_contents($url, false, $context, 0, self::MAX_BYTES);
    }
}
