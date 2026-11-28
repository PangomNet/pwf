<?php
declare(strict_types=1);

require __DIR__ . '/../../integrations/php/shell.php';

use Pangom\Pwf\Shell;

// Command line use renders a page for tests: php demo.php product
$page = (string)($_GET['page'] ?? ($argv[1] ?? 'start'));
if (!in_array($page, ['start', 'product', 'guide'], true)) {
    $page = 'start';
}
$config = (require __DIR__ . '/demo-config.php')($page);
$shell = new Shell($config);
$shell->open();
?>
<section class="pwf-page-hero" aria-labelledby="demo-title">
<div><p class="pwf-eyebrow">PHP-Adapter</p><h1 id="demo-title"><?= htmlspecialchars((string)$config['title'], ENT_QUOTES, 'UTF-8') ?></h1><p>Header, Tabs, Aktionsleiste, Subbar, Footer und Darstellungsdialog stammen aus einem gemeinsamen Renderer.</p></div>
</section>
<?php if ($page === 'start'): ?>
<div class="pwf-card-grid">
<a class="pwf-showcase pwf-showcase--violet" href="./demo.php?page=product"><div class="pwf-showcase__header"><span class="pwf-showcase__logo" aria-hidden="true">B</span><div><span class="pwf-showcase__eyebrow">Produkt</span><h2 class="pwf-showcase__title">Beispielprodukt</h2></div></div><p class="pwf-showcase__text">Öffnet einen kontextabhängigen Tab neben „Übersicht“.</p></a>
</div>
<?php endif; ?>
<?php if ($page === 'product'): ?>
<section class="pwf-panel pwf-panel--solid" id="edit"><h2 class="pwf-panel__title">Bearbeiten</h2>
<button class="pwf-button pwf-button--glass-accent" type="button" data-pwf-dialog-open="demo-edit">Bearbeiten-Dialog öffnen</button></section>
<?php endif; ?>
<section class="pwf-panel pwf-panel--solid"><h2 class="pwf-panel__title">Inhalt</h2>
<?php for ($paragraph = 1; $paragraph <= 8; $paragraph++): ?>
<p>Beispielabsatz <?= $paragraph ?>: Beim Scrollen bleiben Header und Subbar oben stehen.</p>
<?php endfor; ?>
</section>
<?php
$shell->close();
