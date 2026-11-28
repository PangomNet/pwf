<?php
/**
 * Demo configuration for the PWF PHP shell. $page selects the view; a product
 * page shows how a contextual tab and contextual subbar links appear.
 */
declare(strict_types=1);

return static function (string $page, callable $t, callable $url, array $languageLink): array {
    $isProduct = $page === 'product';
    $isGuide = $page === 'guide';
    // Translates the text nodes and labels of the trusted dialog markup below.
    $markup = static fn (string $html): string => (string)preg_replace_callback(
        '/(>|(?:aria-label|title|data-pwf-confirm-dirty)=")([^<>"]*\p{L}[^<>"]*)(?=[<"])/u',
        static fn (array $match): string => trim($match[2]) === ''
            ? $match[0]
            : $match[1] . htmlspecialchars($t($match[2]), ENT_QUOTES, 'UTF-8'),
        $html
    );

    $config = [
        'lang' => $languageLink['current'],
        'title' => $t($isProduct ? 'Beispielprodukt' : ($isGuide ? 'Anleitung' : 'Übersicht')),
        'appName' => $t('PWF PHP-Demo'),
        'assets' => '../../dist/',
        'storageKey' => 'pwf-php-demo.preferences',
        'accent' => 'blue',
        'brand' => ['label' => 'Demo', 'href' => $url('./demo.php'), 'logo' => null],
        'tabs' => [
            'start' => ['label' => $t('Übersicht'), 'href' => $url('./demo.php'), 'icon' => '<path d="M4 4h16v16H4z"/><path d="M4 9h16M9 9v11"/>'],
            'docs' => ['label' => $t('Doku'), 'href' => $url('./demo.php?page=guide'), 'icon' => '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5z"/>', 'children' => [
                'guide' => ['label' => $t('Anleitung'), 'href' => $url('./demo.php?page=guide'), 'icon' => '<path d="M8 8h8M8 12h8M8 16h5"/>'],
                'showcase' => ['label' => $t('Showcase'), 'href' => '../shell/components.html', 'icon' => '<rect x="3" y="4" width="18" height="16" rx="2"/>'],
            ]],
        ],
        'active' => $isGuide ? 'guide' : 'start',
        'dynamicTab' => $isProduct ? ['label' => $t('Beispielprodukt'), 'href' => $url('./demo.php?page=product')] : null,
        'actions' => [
            ['label' => $t('Abmelden'), 'dialog' => 'demo-confirm', 'icon' => '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.5-7 8-7s8 3 8 7"/>'],
        ],
        'breadcrumbs' => $isProduct
            ? [['label' => $t('Produkte'), 'href' => $url('./demo.php')], ['label' => $t('Beispielprodukt')]]
            : [['label' => $t($isGuide ? 'Anleitung' : 'Übersicht')]],
        'context' => [
            ['label' => $t('Quelltext der Konfiguration'), 'href' => './demo-config.php'],
            ['label' => $t('Shell-Doku'), 'href' => '../shell/document.html?doc=shell'],
        ],
        'footerLinks' => [
            ['label' => $languageLink['label'], 'href' => $languageLink['href']],
            ['label' => $t('Showcase'), 'href' => '../shell/index.html'],
            ['label' => $t('Dokumentation'), 'href' => '../shell/document.html?doc=docs'],
        ],
        'footerMetaHtml' => '<span>' . $t('PWF PHP-Adapter') . '</span>',
        'dialogsHtml' => $markup(<<<'HTML'
<dialog class="pwf-overlay" id="demo-confirm" data-pwf-overlay-placement="bottom" data-pwf-dialog-backdrop-close aria-labelledby="demo-confirm-title">
<div class="pwf-overlay__header"><div><p class="pwf-eyebrow">Beispiel</p><h2 id="demo-confirm-title">Abmelden?</h2></div><button class="pwf-overlay__close" type="button" data-pwf-dialog-close aria-label="Schließen">×</button></div>
<div class="pwf-overlay__body"><p>Dies ist nur eine Demonstration; es gibt keine Sitzung.</p><div class="pwf-cluster"><button class="pwf-button pwf-button--glass-accent" type="button" data-pwf-dialog-close>Ja, abmelden</button><button class="pwf-button pwf-button--glass" type="button" data-pwf-dialog-close>Abbrechen</button></div></div>
</dialog>
HTML),
    ];
    if ($isProduct) {
        array_unshift($config['context'], ['label' => $t('✎ Bearbeiten'), 'href' => $url('./demo.php?page=product#edit')]);
        $config['dialogsHtml'] .= "\n" . $markup(<<<'HTML'
<dialog class="pwf-dialog pwf-dialog--framed pwf-dialog--responsive" id="demo-edit" aria-labelledby="demo-edit-title" data-pwf-dialog-backdrop-close data-pwf-confirm-dirty="Es gibt ungespeicherte Änderungen. Fenster trotzdem schließen?">
<form class="pwf-dialog__frame" method="dialog">
<header class="pwf-dialog__header"><h2 class="pwf-dialog__title" id="demo-edit-title">Produkt bearbeiten</h2><div class="pwf-dialog__controls"><button class="pwf-dialog__control" type="button" data-pwf-dialog-maximize aria-pressed="false" aria-label="Maximieren" title="Maximieren"><svg class="pwf-icon" aria-hidden="true" viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="1.5"/></svg></button><button class="pwf-dialog__control" type="button" data-pwf-dialog-close aria-label="Schließen" title="Schließen"><svg class="pwf-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div></header>
<div class="pwf-dialog__body pwf-stack"><label class="pwf-field"><span class="pwf-label">Name</span><input class="pwf-input" name="name" value="Beispielprodukt"></label><label class="pwf-field"><span class="pwf-label">Beschreibung</span><textarea class="pwf-textarea" name="description" rows="5"></textarea></label></div>
<footer class="pwf-dialog__footer"><button class="pwf-button pwf-button--secondary" type="button" data-pwf-dialog-close>Abbrechen</button><button class="pwf-button" type="submit">Speichern (Demo)</button></footer>
</form>
</dialog>
HTML);
    }
    return $config;
};
