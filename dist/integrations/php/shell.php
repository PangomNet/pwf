<?php
/**
 * Pangom Web Framework: server-side application shell for PHP 8.0 or newer.
 *
 * Renders the complete page frame so that applications do not retype it. The
 * adapter reads no globals, sessions, or cookies; everything arrives through
 * the configuration array. See docs/components/shell.md, "PHP renderer".
 *
 * Plain text is escaped. Only these values are trusted markup and must never
 * contain user input: icon (SVG child elements), headHtml, footerMetaHtml,
 * and dialogsHtml.
 *
 * SPDX-License-Identifier: MIT
 */

declare(strict_types=1);

namespace Pangom\Pwf;

final class Shell
{
    private const ICON_FALLBACK = '<circle cx="12" cy="12" r="9"/>';
    private const ICON_SETTINGS = '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>';
    private const ICON_CARET = '<path d="m6 9 6 6 6-6"/>';
    private const ICON_AUTO = '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>';
    private const ICON_LIGHT = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>';
    private const ICON_DARK = '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>';
    private const ICON_SCALE = '<path d="M4 20 10 6l6 14M6.5 15h7M17 8h4M19 6v4"/>';
    private const ICON_CONTRAST = '<circle cx="12" cy="12" r="9"/><path d="M12 3v18"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>';

    private const STRINGS = [
        'en' => [
            'skip' => 'Skip to content', 'tabs' => 'Sections', 'mobileTabs' => 'Sections (mobile)',
            'breadcrumbs' => 'Breadcrumbs', 'context' => 'Quick links', 'footerNav' => 'Footer',
            'home' => 'Home', 'display' => 'Display', 'displaySettings' => 'Display settings',
            'scheme' => 'Color scheme', 'schemeHint' => 'Automatic, light, or dark',
            'schemeAuto' => 'Automatic', 'schemeLight' => 'Light', 'schemeDark' => 'Dark',
            'scale' => 'Scale', 'scaleHint' => 'Text size of the whole interface',
            'contrast' => 'Increased contrast', 'contrastLabel' => 'Use increased contrast',
            'settingsEyebrow' => 'Interface', 'close' => 'Close',
        ],
        'de' => [
            'skip' => 'Zum Inhalt springen', 'tabs' => 'Bereiche', 'mobileTabs' => 'Bereiche mobil',
            'breadcrumbs' => 'Brotkrumen', 'context' => 'Schnellzugriff', 'footerNav' => 'Fußnavigation',
            'home' => 'Startseite', 'display' => 'Darstellung', 'displaySettings' => 'Darstellung einstellen',
            'scheme' => 'Farbschema', 'schemeHint' => 'Automatisch, hell oder dunkel',
            'schemeAuto' => 'Automatisch', 'schemeLight' => 'Hell', 'schemeDark' => 'Dunkel',
            'scale' => 'Skalierung', 'scaleHint' => 'Schriftgröße der gesamten Oberfläche',
            'contrast' => 'Erhöhter Kontrast', 'contrastLabel' => 'Erhöhten Kontrast verwenden',
            'settingsEyebrow' => 'Interface', 'close' => 'Schließen',
        ],
    ];

    /** @var array<string,mixed> */
    private array $config;
    /** @var array<string,string> */
    private array $text;
    private bool $isOpen = false;

    /** @param array<string,mixed> $config */
    public function __construct(array $config)
    {
        $this->config = $config + [
            'lang' => 'en', 'title' => '', 'appName' => 'Application', 'assets' => 'assets/pwf/',
            'theme' => 'standard', 'themeVariant' => null, 'colorScheme' => 'auto', 'accent' => 'blue', 'layout' => 'normal',
            'stylesheets' => [], 'headHtml' => '', 'brand' => [], 'tabs' => [], 'active' => null,
            'dynamicTab' => null, 'actions' => [], 'breadcrumbRoot' => null, 'breadcrumbs' => [], 'context' => [],
            'footerLinks' => [], 'footerMetaHtml' => '', 'divider' => null, 'dialogsHtml' => '',
            'preferences' => true, 'storageKey' => null, 'bootstrap' => true, 'scripts' => [],
            'nonce' => null, 'strings' => [],
        ];
        $language = strtolower(substr((string)$this->config['lang'], 0, 2));
        $this->text = $this->config['strings'] + (self::STRINGS[$language] ?? self::STRINGS['en']);
    }

    /** Print everything up to the start of the page content. */
    public function open(): void
    {
        if ($this->isOpen) {
            throw new \LogicException('The shell is already open.');
        }
        $this->isOpen = true;
        $tabs = $this->tabs();
        echo $this->head(),
            '<body class="pwf-app" data-pwf-accent="', $this->e($this->config['accent']), '" data-pwf-layout-mode="', $this->e($this->config['layout']), "\">\n",
            '<a class="pwf-skip-link" href="#main">', $this->t('skip'), "</a>\n",
            $this->header($tabs),
            $this->subbar(),
            "<main class=\"pwf-app__main\" id=\"main\">\n<div class=\"pwf-app__stage\">\n<div class=\"pwf-app__content pwf-content-stack\">\n";
    }

    /** Close the content area and print footer, dialogs, and scripts. */
    public function close(): void
    {
        if (!$this->isOpen) {
            throw new \LogicException('The shell is not open.');
        }
        $this->isOpen = false;
        $divider = $this->config['divider'] ?? $this->config['appName'] . ' · Pangom Web Framework';
        echo "\n</div>\n</div>\n</main>\n",
            '<div class="pwf-app__framework-divider"><span>', $this->e($divider), "</span></div>\n",
            $this->footer(),
            $this->config['preferences'] ? $this->settingsDialog() : '',
            $this->config['dialogsHtml'] === '' ? '' : $this->config['dialogsHtml'] . "\n",
            $this->scripts(),
            "</body>\n</html>\n";
    }

    /**
     * Render a complete page around trusted content markup.
     *
     * @param array<string,mixed> $config
     */
    public static function render(array $config, string $contentHtml): string
    {
        $shell = new self($config);
        ob_start();
        try {
            $shell->open();
            echo $contentHtml;
            $shell->close();
        } catch (\Throwable $error) {
            ob_end_clean();
            throw $error;
        }
        return (string)ob_get_clean();
    }

    private function head(): string
    {
        $assets = $this->assets();
        $theme = (string)$this->config['theme'];
        if (!preg_match('/^[a-z0-9-]+$/', $theme)) {
            throw new \InvalidArgumentException('Theme names use lowercase letters, digits, and hyphens.');
        }
        $title = (string)$this->config['title'];
        $title = $title === '' ? (string)$this->config['appName'] : $title . ' · ' . $this->config['appName'];
        $variant = $this->config['themeVariant'] === null ? '' : ' data-pwf-theme-variant="' . $this->e($this->config['themeVariant']) . '"';
        $html = '<!doctype html>' . "\n"
            . '<html lang="' . $this->e($this->config['lang']) . '" data-pwf-theme="' . $theme . '"' . $variant . ' data-pwf-color-scheme="' . $this->e($this->config['colorScheme'])
            . '" data-pwf-contrast="standard" data-pwf-motion="auto">' . "\n<head>\n"
            . '<meta charset="utf-8">' . "\n"
            . '<meta name="viewport" content="width=device-width, initial-scale=1">' . "\n"
            . '<meta name="color-scheme" content="light dark">' . "\n"
            . '<title>' . $this->e($title) . "</title>\n"
            . '<link rel="stylesheet" href="' . $this->url($assets . 'pwf.css') . "\">\n"
            . '<link rel="stylesheet" href="' . $this->url($assets . 'themes/' . $theme . '.css') . '" data-pwf-theme-style="' . $theme . "\">\n";
        foreach ($this->config['stylesheets'] as $stylesheet) {
            $html .= '<link rel="stylesheet" href="' . $this->url($stylesheet) . "\">\n";
        }
        if ($this->config['headHtml'] !== '') {
            $html .= $this->config['headHtml'] . "\n";
        }
        return $html . "</head>\n";
    }

    /**
     * The configured tabs, with the contextual tab inserted when present.
     *
     * @return array<string,array<string,mixed>>
     */
    private function tabs(): array
    {
        $tabs = $this->config['tabs'];
        $dynamic = $this->config['dynamicTab'];
        if ($dynamic === null) {
            return $tabs;
        }
        $keys = array_keys($tabs);
        $after = array_search($dynamic['after'] ?? ($keys[0] ?? null), $keys, true);
        $position = $after === false ? count($keys) : $after + 1;
        return array_slice($tabs, 0, $position, true)
            + ['pwf-dynamic' => ['label' => $dynamic['label'], 'href' => $dynamic['href'], 'icon' => $dynamic['icon'] ?? self::ICON_FALLBACK]]
            + array_slice($tabs, $position, null, true);
    }

    private function activeKey(): ?string
    {
        if ($this->config['dynamicTab'] !== null) {
            return 'pwf-dynamic';
        }
        return $this->config['active'] === null ? null : (string)$this->config['active'];
    }

    /** @param array<string,array<string,mixed>> $tabs */
    private function header(array $tabs): string
    {
        $active = $this->activeKey();
        $desktop = '';
        $mobile = '';
        $current = (string)$this->config['appName'];
        $currentIcon = null;
        foreach ($tabs as $key => $tab) {
            $children = $tab['children'] ?? [];
            if ($children) {
                $containsActive = $active !== null && array_key_exists($active, $children);
                $desktop .= '<details class="pwf-app__tab-group" data-pwf-menu>' . "\n"
                    . '<summary class="pwf-app__tab"' . ($containsActive ? ' data-pwf-current="true"' : '') . '>' . $this->icon($tab['icon'] ?? null)
                    . $this->e($tab['label']) . $this->icon(self::ICON_CARET, 'pwf-icon pwf-app__tab-caret') . "</summary>\n"
                    . '<div class="pwf-app__tab-menu">' . "\n";
                foreach ($children as $childKey => $child) {
                    $isActive = (string)$childKey === $active;
                    $link = $this->link($child, $isActive);
                    $desktop .= $link . $this->icon($child['icon'] ?? null) . $this->e($child['label']) . "</a>\n";
                    $mobile .= $link . $this->e($child['label']) . "</a>\n";
                    if ($isActive) {
                        $current = (string)$child['label'];
                        $currentIcon = $child['icon'] ?? null;
                    }
                }
                $desktop .= "</div>\n</details>\n";
                continue;
            }
            $isActive = (string)$key === $active;
            $desktop .= $this->link($tab, $isActive, 'pwf-app__tab') . $this->icon($tab['icon'] ?? null) . $this->e($tab['label']) . "</a>\n";
            $mobile .= $this->link($tab, $isActive) . $this->e($tab['label']) . "</a>\n";
            if ($isActive) {
                $current = (string)$tab['label'];
                $currentIcon = $tab['icon'] ?? null;
            }
        }

        return "<header class=\"pwf-app__header\">\n<div class=\"pwf-app__header-inner\">\n<div class=\"pwf-app__header-primary\">\n"
            . $this->brand()
            . '<nav class="pwf-app__tabs" aria-label="' . $this->t('tabs') . "\">\n" . $desktop . "</nav>\n"
            . '<details class="pwf-app__mobile-pages" data-pwf-menu>' . "\n<summary>"
            . ($currentIcon === null ? '' : $this->icon($currentIcon))
            . '<span class="pwf-app__mobile-current">' . $this->e($current) . '</span><span class="pwf-app__mobile-disclosure" aria-hidden="true"></span></summary>' . "\n"
            . '<nav class="pwf-app__mobile-menu" aria-label="' . $this->t('mobileTabs') . "\">\n" . $mobile . "</nav>\n</details>\n"
            . "</div>\n"
            . $this->actions()
            . "</div>\n</header>\n";
    }

    private function brand(): string
    {
        $brand = $this->config['brand'] + ['label' => $this->config['appName'], 'href' => './', 'logo' => null];
        $logo = $brand['logo'] === null ? '' : '<img class="pwf-app__brand-logo" src="' . $this->url($brand['logo']) . '" alt="" width="28" height="28">';
        return '<a class="pwf-app__brand pwf-app__brand--wordmark" href="' . $this->url($brand['href']) . '" aria-label="'
            . $this->e($brand['label']) . ' – ' . $this->t('home') . '">' . $logo
            . '<span class="pwf-app__brand-name pwf-display">' . $this->e($brand['label']) . "</span></a>\n";
    }

    private function actions(): string
    {
        $html = '<div class="pwf-app__actions">' . "\n";
        foreach ($this->config['actions'] as $action) {
            $label = $this->e($action['label']);
            $attributes = ' class="pwf-app__action" aria-label="' . $label . '" title="' . $label . '"';
            $icon = $this->icon($action['icon'] ?? self::ICON_FALLBACK);
            if (isset($action['dialog'])) {
                $html .= '<button type="button"' . $attributes . ' data-pwf-dialog-open="' . $this->e($action['dialog']) . '">' . $icon . "</button>\n";
            } else {
                $html .= '<a href="' . $this->url($action['href'] ?? './') . '"' . $attributes . (empty($action['current']) ? '' : ' aria-current="page"') . '>' . $icon . "</a>\n";
            }
        }
        if ($this->config['preferences']) {
            $html .= '<button type="button" class="pwf-app__action" aria-label="' . $this->t('displaySettings') . '" title="' . $this->t('display')
                . '" data-pwf-dialog-open="pwf-settings">' . $this->icon(self::ICON_SETTINGS) . "</button>\n";
        }
        return $html . "</div>\n";
    }

    private function subbar(): string
    {
        $brand = $this->config['brand'] + ['label' => $this->config['appName'], 'href' => './'];
        $root = $this->config['breadcrumbRoot'] ?? $brand;
        $crumbs = $this->config['breadcrumbs'];
        $html = "<div class=\"pwf-app__subbar\">\n<div class=\"pwf-app__subbar-inner\">\n"
            . '<nav class="pwf-breadcrumb" aria-label="' . $this->t('breadcrumbs') . "\">\n<ol>\n"
            . ($crumbs
                ? '<li><a href="' . $this->url($root['href']) . '">' . $this->e($root['label']) . "</a></li>\n"
                : '<li aria-current="page">' . $this->e($root['label']) . "</li>\n");
        $last = count($crumbs) - 1;
        foreach (array_values($crumbs) as $index => $crumb) {
            if (isset($crumb['href'])) {
                $html .= '<li><a href="' . $this->url($crumb['href']) . '">' . $this->e($crumb['label']) . "</a></li>\n";
            } else {
                $html .= '<li' . ($index === $last ? ' aria-current="page"' : '') . '>' . $this->e($crumb['label']) . "</li>\n";
            }
        }
        $html .= "</ol>\n</nav>\n";
        if ($this->config['context']) {
            $html .= '<nav class="pwf-context-nav" aria-label="' . $this->t('context') . "\">\n";
            foreach ($this->config['context'] as $item) {
                $html .= $this->link($item, !empty($item['current'])) . $this->e($item['label']) . "</a>\n";
            }
            $html .= "</nav>\n";
        }
        return $html . "</div>\n</div>\n";
    }

    private function footer(): string
    {
        $html = "<footer class=\"pwf-app__footer\">\n<div class=\"pwf-app__footer-inner\">\n"
            . ($this->config['preferences'] ? $this->preferenceToolbar() : "<div></div>\n")
            . '<nav class="pwf-app__footer-links" aria-label="' . $this->t('footerNav') . "\">\n";
        foreach ($this->config['footerLinks'] as $item) {
            $html .= $this->link($item, false) . $this->e($item['label']) . "</a>\n";
        }
        return $html . "</nav>\n"
            . '<div class="pwf-app__footer-meta">' . $this->config['footerMetaHtml'] . "</div>\n"
            . "</div>\n</footer>\n";
    }

    private function preferenceToolbar(): string
    {
        $button = fn (string $attributes, string $label, string $icon): string =>
            '<button class="pwf-prefs__button" type="button" ' . $attributes . ' aria-label="' . $label . '" title="' . $label . '">' . $this->icon($icon) . "</button>\n";
        $schemes = '';
        foreach (['auto' => ['schemeAuto', self::ICON_AUTO], 'light' => ['schemeLight', self::ICON_LIGHT], 'dark' => ['schemeDark', self::ICON_DARK]] as $value => [$key, $icon]) {
            $schemes .= $button('data-pwf-pref="colorScheme" data-pwf-pref-value="' . $value . '"', $this->t('scheme') . ': ' . $this->t($key), $icon);
        }
        // A hidden container keeps the grid column free until JavaScript reveals it.
        return '<div class="pwf-prefs" role="group" aria-label="' . $this->t('display') . '" data-pwf-pref-container hidden>' . "\n"
            . '<span class="pwf-segmented" role="group" aria-label="' . $this->t('scheme') . "\">\n" . $schemes . "</span>\n"
            . '<label class="pwf-prefs__scale" title="' . $this->t('scale') . '">' . $this->icon(self::ICON_SCALE)
            . '<input class="pwf-range" data-pwf-pref="scale" type="range" min="0.75" max="1.5" step="0.05" value="1" aria-label="' . $this->t('scale') . '"><output data-pwf-pref-output="scale">100 %</output></label>' . "\n"
            . $button('data-pwf-pref="contrast" data-pwf-pref-value="more" data-pwf-pref-off="standard" aria-pressed="false"', $this->t('contrast'), self::ICON_CONTRAST)
            . "</div>\n";
    }

    private function settingsDialog(): string
    {
        $heading = fn (string $title, string $hint): string =>
            '<span class="pwf-quick-setting__heading"><span><strong>' . $this->t($title) . '</strong><small>' . $this->t($hint) . '</small></span></span>';
        return '<dialog class="pwf-overlay" id="pwf-settings" data-pwf-overlay-placement="bottom" data-pwf-dialog-backdrop-close aria-labelledby="pwf-settings-title">' . "\n"
            . '<div class="pwf-overlay__header"><div><p class="pwf-eyebrow">' . $this->t('settingsEyebrow') . '</p><h2 id="pwf-settings-title">' . $this->t('display') . '</h2></div>'
            . '<button class="pwf-overlay__close" type="button" data-pwf-dialog-close aria-label="' . $this->t('close') . "\">×</button></div>\n"
            . "<div class=\"pwf-overlay__body pwf-quick-settings\">\n"
            . '<label class="pwf-quick-setting">' . $heading('scheme', 'schemeHint') . '<select class="pwf-select" data-pwf-pref="colorScheme">'
            . '<option value="auto">' . $this->t('schemeAuto') . '</option><option value="light">' . $this->t('schemeLight') . '</option><option value="dark">' . $this->t('schemeDark') . "</option></select></label>\n"
            . '<label class="pwf-quick-setting">' . $heading('scale', 'scaleHint') . '<output data-pwf-pref-output="scale">100 %</output>' . "<input class=\"pwf-range\" data-pwf-pref=\"scale\" type=\"range\" min=\"0.75\" max=\"1.5\" step=\"0.05\" value=\"1\"></label>\n"
            . '<label class="pwf-choice"><input type="checkbox" data-pwf-pref="contrast"><span>' . $this->t('contrastLabel') . "</span></label>\n"
            . "</div>\n</dialog>\n";
    }

    private function scripts(): string
    {
        $nonce = $this->config['nonce'] === null ? '' : ' nonce="' . $this->e($this->config['nonce']) . '"';
        $html = '';
        if ($this->config['bootstrap']) {
            $module = $this->assets() . 'pwf.js';
            // Bare relative paths are not valid module specifiers.
            if (!preg_match('#^(\.{1,2}/|/|https?://)#', $module)) {
                $module = './' . $module;
            }
            $flags = JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_THROW_ON_ERROR;
            $html .= '<script type="module"' . $nonce . ">\n"
                . 'import { initShell } from ' . json_encode($module, $flags) . ";\n";
            if ($this->config['storageKey'] === null) {
                $html .= "initShell(document);\n";
            } else {
                // Configuring a storage key is the application's decision to persist.
                $html .= "let storage = null;\ntry { storage = window.localStorage; } catch { /* Preferences then last for this page only. */ }\n"
                    . 'initShell(document, { storage, storageKey: ' . json_encode((string)$this->config['storageKey'], $flags) . " });\n";
            }
            $html .= "</script>\n";
        }
        foreach ($this->config['scripts'] as $script) {
            $html .= '<script type="module" src="' . $this->url($script) . '"' . $nonce . "></script>\n";
        }
        return $html;
    }

    private function assets(): string
    {
        return rtrim((string)$this->config['assets'], '/') . '/';
    }

    /** @param array<string,mixed> $item */
    private function link(array $item, bool $current, string $class = ''): string
    {
        return '<a' . ($class === '' ? '' : ' class="' . $class . '"') . ' href="' . $this->url($item['href']) . '"' . ($current ? ' aria-current="page"' : '') . '>';
    }

    private function icon(?string $paths, string $class = 'pwf-icon'): string
    {
        return $paths === null ? '' : '<svg class="' . $class . '" aria-hidden="true" viewBox="0 0 24 24">' . $paths . '</svg>';
    }

    /** Escape a link target and neutralize script-capable URL schemes. */
    private function url(mixed $value): string
    {
        $url = trim((string)$value);
        // Browsers ignore control characters and whitespace inside a scheme.
        $probe = (string)preg_replace('/[\x00-\x20]+/', '', $url);
        if (preg_match('/^([a-z][a-z0-9+.-]*):/i', $probe, $match) && !in_array(strtolower($match[1]), ['http', 'https', 'mailto', 'tel'], true)) {
            return '#';
        }
        return $this->e($url);
    }

    private function t(string $key): string
    {
        return $this->e($this->text[$key] ?? $key);
    }

    private function e(mixed $value): string
    {
        return htmlspecialchars((string)$value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }
}
