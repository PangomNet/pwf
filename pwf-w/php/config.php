<?php
/**
 * Pangom Web Framework: read a PWF configuration (JSON, INI, or XML) on the
 * server, so that the page already arrives as configured. It follows the same
 * rules as the browser module config.js; a test keeps both tables equal.
 *
 *   $config = \Pangom\Pwf\Config::load(__DIR__ . '/pwf.conf.ini');
 *   $shell = new \Pangom\Pwf\Shell(\Pangom\Pwf\Config::shellOptions($config) + $options);
 *
 * The path comes from your code, never from a request. The browser may read the
 * same file, so it must not contain secrets.
 *
 * SPDX-License-Identifier: MIT
 */

declare(strict_types=1);

namespace Pangom\Pwf;

final class Config
{
    private const MAX_BYTES = 65536;

    /** [type, default, delegable, rule]; rule: choices, or [min, max] */
    public const SETTINGS = [
        'appearance.theme' => ['name', 'standard', true, null],
        'appearance.themeVariant' => ['name', '', true, null],
        'appearance.colorScheme' => ['choice', 'auto', true, ['auto', 'light', 'dark']],
        'appearance.contrast' => ['choice', 'auto', true, ['auto', 'more']],
        'appearance.motion' => ['choice', 'auto', true, ['auto', 'reduce']],
        'appearance.scale' => ['number', 1, true, [0.75, 1.5]],
        'appearance.layout' => ['choice', 'normal', true, ['normal', 'wide', 'fluid']],
        'shell.stickyHeader' => ['boolean', true, false, null],
        'shell.stickySubbar' => ['boolean', true, false, null],
        'shell.divider' => ['boolean', true, false, null],
        'progress.enabled' => ['boolean', true, true, null],
        'preloader.enabled' => ['boolean', true, false, null],
        'preloader.delay' => ['number', 150, false, [0, 5000]],
        'preloader.minimum' => ['number', 0, false, [0, 5000]],
        'preloader.maximum' => ['number', 8000, false, [1000, 30000]],
        'language.available' => ['list', ['en', 'de'], false, null],
        'language.fallback' => ['name', 'en', false, null],
    ];

    public const DEFAULT_USER_SETTINGS = [
        'appearance.colorScheme', 'appearance.contrast', 'appearance.motion', 'appearance.scale',
    ];

    /** @return array{values: array<string,mixed>, user: list<string>, problems: list<string>} */
    public static function load(string $path): array
    {
        try {
            if (!is_file($path) || !is_readable($path)) {
                throw new \RuntimeException('The configuration file cannot be read.');
            }
            $text = file_get_contents($path, false, null, 0, self::MAX_BYTES);
            return self::normalize(self::parse((string)$text, strtolower(pathinfo($path, PATHINFO_EXTENSION))));
        } catch (\Throwable $error) {
            $result = self::normalize([]);
            $result['problems'] = [$error->getMessage()];
            return $result;
        }
    }

    /** @return array<string,mixed> */
    public static function parse(string $text, string $format): array
    {
        $text = (string)preg_replace('/^\xEF\xBB\xBF/', '', $text);
        if ($format === 'json') {
            $data = json_decode($text, true, 8, JSON_THROW_ON_ERROR);
        } elseif ($format === 'ini') {
            // Raw mode: no constants, no variable interpolation.
            $data = @parse_ini_string($text, true, INI_SCANNER_RAW);
        } elseif ($format === 'xml') {
            $data = self::parseXml($text);
        } else {
            throw new \InvalidArgumentException('Unknown configuration format.');
        }
        if (!is_array($data)) {
            throw new \RuntimeException('The configuration is not valid ' . strtoupper($format) . '.');
        }
        return $data;
    }

    /** @return array<string,mixed> */
    private static function parseXml(string $text): array
    {
        if (preg_match('/<!DOCTYPE|<!ENTITY/i', $text)) {
            throw new \RuntimeException('Document type declarations are not allowed.');
        }
        if (!function_exists('simplexml_load_string')) {
            throw new \RuntimeException('Reading XML needs the SimpleXML extension.');
        }
        $previous = libxml_use_internal_errors(true);
        $xml = simplexml_load_string($text, \SimpleXMLElement::class, LIBXML_NONET);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);
        if ($xml === false || $xml->getName() !== 'pwf-config') {
            throw new \RuntimeException('Expected one <pwf-config> element.');
        }
        $data = [];
        foreach ($xml->children() as $section) {
            foreach ($section->children() as $entry) {
                $name = $section->getName();
                $key = $entry->getName();
                $value = trim((string)$entry);
                // Repeated elements, such as <allow>, form a list.
                $data[$name][$key] = isset($data[$name][$key]) ? [...(array)$data[$name][$key], $value] : $value;
            }
            $data[$section->getName()] ??= [];
        }
        return $data;
    }

    /** @param array<string,mixed> $raw @return array{values: array<string,mixed>, user: list<string>, problems: list<string>} */
    public static function normalize(array $raw): array
    {
        $values = array_map(static fn (array $rule): mixed => $rule[1], self::SETTINGS);
        $user = self::DEFAULT_USER_SETTINGS;
        $problems = [];
        foreach ($raw as $section => $entries) {
            if ($section === '$schema') {
                continue;
            }
            if (!is_array($entries)) {
                $problems[] = "\"$section\" is not a section.";
                continue;
            }
            if ($section === 'user') {
                if (!isset($entries['allow'])) {
                    continue;
                }
                $user = [];
                foreach (self::asList($entries['allow']) as $key) {
                    if (self::SETTINGS[$key][2] ?? false) {
                        $user[] = $key;
                    } else {
                        $problems[] = "\"$key\" cannot be handed to visitors.";
                    }
                }
                continue;
            }
            foreach ($entries as $name => $input) {
                $key = "$section.$name";
                $value = self::coerce($key, $input);
                if ($value === null) {
                    $problems[] = isset(self::SETTINGS[$key]) ? "Invalid value for \"$key\"." : "Unknown setting \"$key\".";
                } else {
                    $values[$key] = $value;
                }
            }
        }
        return ['values' => $values, 'user' => array_values(array_unique($user)), 'problems' => $problems];
    }

    /** The options of the PHP shell that a configuration decides. @return array<string,mixed> */
    public static function shellOptions(array $config): array
    {
        $values = $config['values'];
        return [
            'theme' => $values['appearance.theme'],
            'themeVariant' => $values['appearance.themeVariant'] === '' ? null : $values['appearance.themeVariant'],
            'colorScheme' => $values['appearance.colorScheme'],
            'layout' => $values['appearance.layout'],
        ];
    }

    /** @return list<string> */
    private static function asList(mixed $value): array
    {
        $items = is_array($value) ? $value : explode(',', is_scalar($value) ? (string)$value : '');
        return array_values(array_filter(array_map(static fn (mixed $item): string => is_scalar($item) ? trim((string)$item) : '', $items), static fn (string $item): bool => $item !== ''));
    }

    private static function coerce(string $key, mixed $input): mixed
    {
        if (!isset(self::SETTINGS[$key])) {
            return null;
        }
        [$type, , , $rule] = self::SETTINGS[$key];
        $name = '/^(?:[A-Za-z0-9][A-Za-z0-9-]{0,63})?$/D';
        if ($type === 'list') {
            $items = self::asList($input);
            return $items !== [] && count(preg_grep($name, $items)) === count($items) ? $items : null;
        }
        if (!is_scalar($input)) {
            return null;
        }
        $text = trim(is_bool($input) ? ($input ? 'true' : 'false') : (string)$input);
        if ($type === 'boolean') {
            $lower = strtolower($text);
            return in_array($lower, ['true', '1', 'yes', 'on'], true) ? true : (in_array($lower, ['false', '0', 'no', 'off'], true) ? false : null);
        }
        if ($type === 'number') {
            return is_numeric($text) && (float)$text >= $rule[0] && (float)$text <= $rule[1] ? $text + 0 : null;
        }
        if ($type === 'choice') {
            return in_array($text, $rule, true) ? $text : null;
        }
        return preg_match($name, $text) ? $text : null;
    }
}
