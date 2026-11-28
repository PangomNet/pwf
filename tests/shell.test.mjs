import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { checkShellMarkup } from '../scripts/check-shell.mjs';
import { initShellMenus } from '../src/js/shell.js';

const read = async (path) => (await readFile(new URL(path, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');

/** PHP is optional for contributors; PHP checks are skipped without it. */
function findPhp() {
  const candidates = [process.env.PWF_PHP, 'php', 'C:\\xampp\\php\\php.exe'].filter(Boolean);
  return candidates.find((candidate) => {
    if (candidate.includes('\\') && !existsSync(candidate)) return false;
    try {
      execFileSync(candidate, ['-v'], { stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  });
}

const php = findPhp();
const skip = php ? false : 'PHP is not available (set PWF_PHP)';
const runPhp = (args) => execFileSync(php, args, { encoding: 'utf8', cwd: fileURLToPath(new URL('..', import.meta.url)) }).replace(/\r\n/g, '\n');

test('every shipped shell page has a sound frame', async () => {
  for (const page of ['index', 'components', 'document', 'settings', 'template']) {
    assert.deepEqual(checkShellMarkup(await read(`../examples/shell/${page}.html`)), [], page);
  }
});

test('the frame check catches a missing header end tag', async () => {
  const template = await read('../examples/shell/template.html');
  const errors = checkShellMarkup(template.replace('</header>', ''));
  assert.ok(errors.some((error) => /<header> is never closed|<header> is not closed/.test(error)), errors.join('\n'));
  assert.ok(errors.some((error) => /secondary bar must be a direct child of <body>/.test(error)), errors.join('\n'));
});

test('the frame check reports unbalanced and missing parts', () => {
  assert.ok(checkShellMarkup('<body><div></section></body>').some((error) => /no matching start tag/.test(error)));
  assert.ok(checkShellMarkup('<body></body>').some((error) => /exactly one shell header, found 0/.test(error)));
});

test('the HTML template is the current PHP renderer output', { skip }, async () => {
  assert.equal(runPhp(['examples/php/demo.php', 'product']), await read('../examples/shell/template.html'),
    'Regenerate with: php examples/php/demo.php product > examples/shell/template.html');
});

test('every PHP view has a sound frame and one current page', { skip }, () => {
  for (const page of ['start', 'product', 'guide']) {
    const html = runPhp(['examples/php/demo.php', page]);
    assert.deepEqual(checkShellMarkup(html), [], page);
    const desktop = html.slice(html.indexOf('<nav class="pwf-app__tabs"'), html.indexOf('<details class="pwf-app__mobile-pages"'));
    assert.equal(desktop.match(/aria-current="page"/g)?.length, 1, page);
  }
  const product = runPhp(['examples/php/demo.php', 'product']);
  assert.match(product, /class="pwf-app__tab" href="\.\/demo\.php\?page=product" aria-current="page"/);
  assert.match(product, /✎ Bearbeiten/);
  assert.doesNotMatch(runPhp(['examples/php/demo.php', 'start']), /Beispielprodukt<\/a>|✎ Bearbeiten/);
  assert.match(runPhp(['examples/php/demo.php', 'guide']), /<summary class="pwf-app__tab" data-pwf-current="true">/);
});

test('the PHP renderer escapes text and neutralizes script URLs', { skip }, () => {
  const html = runPhp(['-r', `require 'integrations/php/shell.php';
    $evil = '"><script>alert(1)</script>';
    echo \\Pangom\\Pwf\\Shell::render([
      'title' => $evil, 'appName' => $evil, 'storageKey' => '</script><b>', 'assets' => 'assets/pwf',
      'tabs' => ['a' => ['label' => $evil, 'href' => "java\\tscript:alert(1)"]],
      'breadcrumbs' => [['label' => $evil, 'href' => 'data:text/html,x']],
      'context' => [['label' => 'ok', 'href' => 'https://example.org/?a=1&b=2']],
    ], '<p>content</p>');`]);
  assert.doesNotMatch(html, /<script>alert|<\/script><b>|javascript:|data:text/i);
  assert.match(html, /href="#"/);
  assert.match(html, /href="https:\/\/example\.org\/\?a=1&amp;b=2"/);
  assert.match(html, /import \{ initShell \} from "\.\/assets\/pwf\/pwf\.js";/);
  assert.deepEqual(checkShellMarkup(html), []);
});

test('the breadcrumb root may differ from the brand', { skip }, () => {
  const html = runPhp(['-r', "require 'integrations/php/shell.php';"
    + "echo \\Pangom\\Pwf\\Shell::render(['brand' => ['label' => 'Short', 'href' => './'],"
    + "'breadcrumbRoot' => ['label' => 'Long product name', 'href' => 'home'],"
    + "'breadcrumbs' => [['label' => 'Page']]], '');"]);
  assert.match(html, /<li><a href="home">Long product name<\/a><\/li>/);
});

test('header menus close on outside clicks and Escape', () => {
  const listeners = new Map();
  let focused = 0;
  const inside = {};
  const menu = { open: true, contains: (node) => node === inside, querySelector: () => ({ focus: () => { focused += 1; } }) };
  const root = {
    querySelectorAll: () => (menu.open ? [menu] : []),
    addEventListener: (type, listener) => listeners.set(type, listener),
    removeEventListener: (type) => listeners.delete(type)
  };
  const cleanup = initShellMenus(root);
  listeners.get('click')({ target: inside });
  assert.equal(menu.open, true);
  listeners.get('click')({ target: {} });
  assert.equal(menu.open, false);
  menu.open = true;
  listeners.get('keydown')({ key: 'Escape', target: inside });
  assert.equal(menu.open, false);
  assert.equal(focused, 1);
  cleanup();
  assert.equal(listeners.size, 0);
});
