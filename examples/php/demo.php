<?php
declare(strict_types=1);

require __DIR__ . '/../../pwf-w/php/shell.php';

require __DIR__ . '/../../pwf-w/php/language.php';

use Pangom\Pwf\Language;
use Pangom\Pwf\Shell;

// Command line use renders a page for tests: php demo.php product
$page = (string)($_GET['page'] ?? ($argv[1] ?? 'start'));
if (!in_array($page, ['start', 'product', 'guide'], true)) {
    $page = 'start';
}
// German and English. ?hl= wins over the browser; the demo sets no cookie.
// Command line use takes the language as its second argument: php demo.php product en
$requested = PHP_SAPI === 'cli' ? ($argv[2] ?? 'de') : ($_GET['hl'] ?? null);
$language = Language::negotiate(['de', 'en'], 'en', $requested, null, $_SERVER['HTTP_ACCEPT_LANGUAGE'] ?? null);
$chosen = PHP_SAPI !== 'cli' && is_string($requested) && Language::match($requested, ['de', 'en']) !== null;
if (PHP_SAPI !== 'cli') {
    header('Vary: Accept-Language');
}
$english = require __DIR__ . '/strings.php';
$t = static fn (string $text): string => $language === 'en' ? ($english[$text] ?? $text) : $text;
// An explicit choice travels with the demo's own links.
$url = static function (string $href) use ($chosen, $language): string {
    if (!$chosen) {
        return $href;
    }
    [$address, $fragment] = array_pad(explode('#', $href, 2), 2, null);
    $address .= (str_contains($address, '?') ? '&' : '?') . 'hl=' . $language;
    return $fragment === null ? $address : $address . '#' . $fragment;
};
$other = $language === 'de' ? 'en' : 'de';
$config = (require __DIR__ . '/demo-config.php')($page, $t, $url, [
    'current' => $language,
    'label' => $other === 'en' ? 'English' : 'Deutsch',
    'href' => './demo.php?page=' . $page . '&hl=' . $other,
]);
$e = static fn (string $text): string => htmlspecialchars($t($text), ENT_QUOTES, 'UTF-8');
$shell = new Shell($config);
$shell->open();
?>
<section class="pwf-page-hero" aria-labelledby="demo-title">
<div><p class="pwf-eyebrow"><?= $e('PHP-Adapter') ?></p><h1 id="demo-title"><?= htmlspecialchars((string)$config['title'], ENT_QUOTES, 'UTF-8') ?></h1><p><?= $e('Header, Tabs, Aktionsleiste, Subbar, Footer und Darstellungsdialog stammen aus einem gemeinsamen Renderer.') ?></p></div>
</section>
<?php if ($page === 'start'): ?>
<div class="pwf-card-grid">
<a class="pwf-showcase pwf-showcase--violet" href="<?= htmlspecialchars($url('./demo.php?page=product'), ENT_QUOTES, 'UTF-8') ?>"><div class="pwf-showcase__header"><span class="pwf-showcase__logo" aria-hidden="true">B</span><div><span class="pwf-showcase__eyebrow"><?= $e('Produkt') ?></span><h2 class="pwf-showcase__title"><?= $e('Beispielprodukt') ?></h2></div></div><p class="pwf-showcase__text"><?= $e('Öffnet einen kontextabhängigen Tab neben „Übersicht“.') ?></p></a>
</div>
<?php endif; ?>
<?php if ($page === 'product'): ?>
<section class="pwf-panel pwf-panel--solid" id="edit"><h2 class="pwf-panel__title"><?= $e('Bearbeiten') ?></h2>
<button class="pwf-button pwf-button--glass-accent" type="button" data-pwf-dialog-open="demo-edit"><?= $e('Bearbeiten-Dialog öffnen') ?></button></section>
<?php endif; ?>
<section class="pwf-panel pwf-panel--solid"><h2 class="pwf-panel__title"><?= $e('Inhalt') ?></h2>
<?php for ($paragraph = 1; $paragraph <= 8; $paragraph++): ?>
<p><?= str_replace('{number}', (string)$paragraph, $e('Beispielabsatz {number}: Beim Scrollen bleiben Header und Subbar oben stehen.')) ?></p>
<?php endfor; ?>
</section>
<?php
$shell->close();
