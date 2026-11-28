import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as stage from '../pwf/addons/space-stage/space-stage.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('the sun follows the clock and the season', () => {
  const noon = stage.sunPosition(new Date(Date.UTC(2026, 2, 21, 12)));
  assert.equal(noon.longitude, 0);
  assert.ok(Math.abs(noon.latitude) < 1.5, 'near the equator at the March equinox');
  assert.ok(stage.sunPosition(new Date(Date.UTC(2026, 5, 21, 12))).latitude > 23);
  assert.equal(stage.sunPosition(new Date(Date.UTC(2026, 2, 21, 18))).longitude, -90);
  const date = stage.dateAtUtcHour('14.5', new Date(Date.UTC(2026, 0, 5, 3, 7)));
  assert.equal(date.toISOString(), '2026-01-05T14:30:00.000Z');
  const unchanged = new Date(0);
  assert.equal(stage.dateAtUtcHour(null, unchanged), unchanged);
});

test('the glow rises in the east, sets in the west, and darkens the night', () => {
  const observer = { longitude: 0, latitude: 45 };
  const at = (hour) => stage.sunPosition(new Date(Date.UTC(2026, 2, 21, hour)));
  const morning = stage.describeSun(at(8), observer);
  const evening = stage.describeSun(at(16), observer);
  const noon = stage.describeSun(at(12), observer);
  assert.ok(morning.left > 50 && evening.left < 50);
  assert.ok(noon.top < morning.top && noon.size < morning.size);
  assert.equal(stage.describeSun(at(0), observer), null);
  assert.ok(stage.daylightDimming(at(0), observer) > stage.daylightDimming(at(12), observer));
  assert.equal(stage.daylightDimming(at(12), observer), 0);
});

test('a planet can be generated without any image', () => {
  const texture = stage.createProceduralTexture(64, 32);
  assert.equal(texture.data.length, 64 * 32 * 4);
  assert.ok(new Set(texture.data).size > 20, 'not a flat color');
});

test('stage addresses and tilt stay within bounds', () => {
  assert.equal(stage.panelFromHash('#news', ['news']), 'news');
  assert.equal(stage.panelFromHash('#other', ['news']), '');
  assert.equal(stage.panelFromHash('#%', ['news']), '');
  assert.deepEqual(stage.tiltFor(1200, -1200), { x: 18, y: 18 });
  assert.deepEqual(stage.tiltFor(24, 12), { x: -1, y: 2 });
});

test('feeds keep only safe, complete entries, newest first', () => {
  const items = stage.normalizeFeed([
    { title: 'Old', link: 'https://example.org/a', date: '2026-01-01', source: 'News', label: 'News' },
    { title: 'Script', link: 'javascript:alert(1)', date: '2026-01-02' },
    { title: 'No date', link: 'https://example.org/b', date: 'soon' },
    { title: 'New', link: '/c', date: '2026-02-01', source: 'a"b' },
    null
  ]);
  assert.deepEqual(items.map((item) => item.title), ['New', 'Old']);
  assert.equal(items[0].source, 'ab');
  assert.deepEqual(stage.normalizeFeed({}), []);
});

test('splash lines and escalation behave predictably', () => {
  assert.equal(stage.pickLine(['a', 'b'], { random: () => 0.99 }), 'b');
  assert.equal(stage.pickLine(['a'], { random: () => 0.01, timeLine: () => 'now' }), 'now');
  assert.equal(stage.pickLine([], { random: () => 0.5 }), '');

  let press;
  const button = { addEventListener: (type, listener) => { press = listener; }, removeEventListener() {}, textContent: '' };
  const seen = [];
  let exhausted = 0;
  stage.initEscalation(button, { steps: ['one', 'two'], finalLabel: 'last', onStep: (step, number) => seen.push(`${number}:${step}`), onExhausted: () => { exhausted += 1; } });
  const event = { preventDefault() {} };
  press(event);
  press(event);
  assert.equal(button.textContent, 'last');
  press(event);
  assert.deepEqual(seen, ['1:one', '2:two']);
  assert.equal(exhausted, 1);
});

test('the add-on is removable and free of branding, regional data, and markup injection', async () => {
  const manifest = JSON.parse(await read('../dist/addons/space-stage/manifest.json'));
  assert.equal(manifest.removable, true);
  for (const file of await readdir(new URL('../pwf/addons/space-stage/', import.meta.url))) {
    const source = await read(`../pwf/addons/space-stage/${file}`);
    assert.doesNotMatch(source, /pangom\.net|\bona\b|panplay|germany|localStorage/i, file);
    if (file.endsWith('.js')) assert.doesNotMatch(source, /innerHTML|insertAdjacentHTML|outerHTML/, file);
  }
  assert.doesNotMatch(await read('../dist/pwf.css'), /pwf-stage|pwf-orbit|pwf-scene/);
});

test('the example keeps a complete page without JavaScript and no private assets', async () => {
  const page = await read('../examples/pangom-site/index.html');
  for (const id of ['products', 'journal', 'about', 'contact']) {
    assert.match(page, new RegExp(`<a class="pwf-orbit__item"[^>]+href="#${id}"`));
    assert.match(page, new RegExp(`<section class="pwf-stage__panel" id="${id}"(?![^>]*hidden)`));
  }
  assert.doesNotMatch(page, /<(script|link)[^>]+(src|href)="https?:/, 'no third-party requests');
  assert.match(await read('../.gitignore'), /^examples\/pangom-site\/site-assets\/$/m);
  const strings = await import('../examples/pangom-site/strings.js');
  assert.deepEqual(Object.keys(strings.STRINGS.en).sort(), Object.keys(strings.STRINGS.de).sort());
  for (const [, key] of page.matchAll(/data-pwf-i18n(?:-label)?="([^"]+)"/g)) {
    assert.ok(key in strings.STRINGS.de, key);
  }
});

const php = [process.env.PWF_PHP, 'php', 'C:\\xampp\\php\\php.exe'].filter(Boolean).find((candidate) => {
  if (candidate.includes('\\') && !existsSync(candidate)) return false;
  try {
    execFileSync(candidate, ['-v'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
});

test('the WordPress feed adapter merges, sanitizes, and falls back to its cache', { skip: php ? false : 'PHP is not available (set PWF_PHP)' }, () => {
  const directory = mkdtempSync(join(tmpdir(), 'pwf-feed-'));
  try {
    const script = join(directory, 'run.php');
    const adapter = fileURLToPath(new URL('../pwf-w/php/wordpress-feed.php', import.meta.url));
    writeFileSync(script, `<?php
require ${JSON.stringify(adapter.replaceAll('\\', '/'))};
$posts = [
  ['title' => ['rendered' => 'A &amp; <em>B</em>'], 'link' => 'https://one.test/a', 'date' => '2026-01-01T00:00:00'],
  ['title' => ['rendered' => 'Bad'], 'link' => 'javascript:alert(1)', 'date' => '2026-03-01T00:00:00'],
  ['title' => ['rendered' => 'Newer'], 'link' => 'https://one.test/b', 'date' => '2026-02-01T00:00:00'],
];
$sources = ['one' => ['label' => 'One', 'site' => 'https://one.test/']];
$cache = $argv[1];
$urls = [];
echo \\Pangom\\Pwf\\WordPressFeed::json($sources, $cache, 900, 5, function (string $url) use ($posts, &$urls) { $urls[] = $url; return json_encode($posts); }), "\\n";
echo $urls[0], "\\n";
touch($cache, time() - 3600);
echo \\Pangom\\Pwf\\WordPressFeed::json($sources, $cache, 900, 5, fn (string $url) => false), "\\n";
echo \\Pangom\\Pwf\\WordPressFeed::json($sources, $cache . '.missing', 900, 5, fn (string $url) => 'not json'), "\\n";
`);
    const [fresh, url, stale, empty] = execFileSync(php, [script, join(directory, 'feed.json')], { encoding: 'utf8' }).trim().split('\n');
    assert.deepEqual(JSON.parse(fresh).map((item) => item.title), ['Newer', 'A & B']);
    assert.equal(url, 'https://one.test/wp-json/wp/v2/posts?per_page=5&_fields=title,date,link');
    assert.equal(stale, fresh);
    assert.equal(empty, '[]');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
