import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { DEFAULT_USER_SETTINGS, SETTINGS, coerceSetting, configFormat, loadConfig, normalizeConfig, parseConfig } from '../pwf/src/js/config.js';
import { createSettingsStore } from '../pwf/src/js/settings.js';
import { createProgress, isPageNavigation } from '../pwf/src/js/page-progress.js';
import english from '../examples/i18n/en.js';
import same from '../examples/i18n/same.js';
import { demoStrings } from './demo-strings.mjs';

const read = async (path) => (await readFile(new URL(path, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const example = async (format) => normalizeConfig(parseConfig(await read(`../examples/settings/pwf.conf.${format}`), format));

test('JSON, INI, and XML configurations mean the same', async () => {
  const [json, ini, xml] = await Promise.all(['json', 'ini', 'xml'].map(example));
  assert.deepEqual(json.problems, []);
  assert.deepEqual(ini, json);
  assert.deepEqual(xml, json);
  assert.equal(json.values['preloader.minimum'], 400);
  assert.equal(json.user.length, 8);
  assert.equal(configFormat('/a/pwf.conf.INI?v=2'), 'ini');
  assert.equal(configFormat('/a/pwf.conf.yaml'), '');
});

test('invalid input is reported and replaced by defaults', async () => {
  const result = normalizeConfig({ appearance: { scale: '9', layout: 'wide', nope: 1, theme: '../x' }, user: { allow: 'appearance.scale, shell.divider' } });
  assert.equal(result.values['appearance.scale'], 1);
  assert.equal(result.values['appearance.layout'], 'wide');
  assert.equal(result.values['appearance.theme'], 'standard');
  assert.deepEqual(result.user, ['appearance.scale']);
  assert.equal(result.problems.length, 4);
  assert.deepEqual(normalizeConfig().user, [...DEFAULT_USER_SETTINGS]);
  assert.deepEqual(normalizeConfig({ user: { allow: '' } }).user, []);
  assert.throws(() => parseConfig('<!DOCTYPE x [<!ENTITY a "b">]><pwf-config/>', 'xml'), /not allowed/);
  assert.throws(() => parseConfig('<pwf-config><a></b></pwf-config>', 'xml'), SyntaxError);
  assert.throws(() => parseConfig('orphan = 1', 'ini'), SyntaxError);
  const failed = await loadConfig('missing.json', { fetch: async () => ({ ok: false, status: 404 }) });
  assert.equal(failed.values['appearance.theme'], 'standard');
  assert.match(failed.problems[0], /404/);
});

test('an operator cannot force motion or take contrast away', () => {
  assert.equal(coerceSetting('appearance.motion', 'full').ok, false);
  assert.equal(coerceSetting('appearance.motion', 'full', { fromUser: true }).ok, true);
  assert.equal(coerceSetting('appearance.contrast', 'standard').ok, false);
  assert.equal(coerceSetting('constructor', 'x').ok, false);
});

test('visitors change only what was handed to them', () => {
  const saved = new Map([['pwf.settings', JSON.stringify({ 'appearance.scale': 1.2, 'appearance.layout': 'wide' })]]);
  const storage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: (key) => saved.delete(key) };
  const store = createSettingsStore({ config: normalizeConfig({ user: { allow: 'appearance.scale' } }), storage });
  assert.equal(store.get('appearance.scale'), 1.2);
  assert.equal(store.get('appearance.layout'), 'normal', 'a setting taken back no longer applies');
  assert.equal(store.set('appearance.layout', 'wide'), false);
  assert.equal(store.set('appearance.scale', 99), false);
  let seen;
  store.subscribe((values) => { seen = values['appearance.scale']; });
  assert.equal(store.set('appearance.scale', '0.9'), true);
  assert.equal(seen, 0.9);
  store.reset();
  assert.equal(seen, 1);
  assert.equal(saved.size, 0);
  const broken = createSettingsStore({ storage: { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } } });
  assert.equal(broken.set('appearance.scale', 1.1), true);
  assert.equal(broken.get('appearance.scale'), 1.1);
});

test('the loading bar fills, shares tasks, and never claims to be done early', () => {
  let queued = [];
  const timers = { setTimeout: (callback) => queued.push(callback), clearTimeout: () => { queued = []; } };
  const seen = [];
  const progress = createProgress((value) => seen.push(value), timers);
  progress.done();
  progress.start();
  progress.start();
  for (let step = 0; step < 100; step += 1) queued.shift()();
  assert.ok(progress.value() > 0.8 && progress.value() < 0.92);
  progress.done();
  assert.notEqual(progress.value(), 1, 'one task is still running');
  progress.done();
  assert.equal(progress.value(), 1);
  queued.shift()();
  assert.equal(progress.value(), null);
});

test('only real page changes move the loading bar', () => {
  const location = new URL('https://example.org/a?x=1');
  const link = (href, extra = {}) => ({ getAttribute: (name) => (name === 'href' ? href : extra[name] ?? null), hasAttribute: (name) => name in extra });
  const click = {};
  assert.equal(isPageNavigation(click, link('b'), location), true);
  assert.equal(isPageNavigation(click, link('/a?x=2'), location), true);
  assert.equal(isPageNavigation(click, link('?x=1#part'), location), false);
  assert.equal(isPageNavigation(click, link('#part'), location), false);
  assert.equal(isPageNavigation(click, link('https://other.test/'), location), false);
  assert.equal(isPageNavigation(click, link('mailto:a@example.org'), location), false);
  assert.equal(isPageNavigation(click, link('b', { target: '_blank' }), location), false);
  assert.equal(isPageNavigation(click, link('b', { download: '' }), location), false);
  assert.equal(isPageNavigation({ ctrlKey: true }, link('b'), location), false);
  assert.equal(isPageNavigation({ defaultPrevented: true }, link('b'), location), false);
});

test('the settings example and panel are available in German and English', async () => {
  const missing = demoStrings(await read('../examples/settings/index.html')).filter((text) => !Object.hasOwn(english, text) && !same.includes(text));
  assert.deepEqual(missing, []);
  const panel = await read('../pwf/src/js/settings-panel.js');
  const keys = (language) => [...panel.match(new RegExp(`\\n  ${language}: \\{(.*)\\}`))[1].matchAll(/(?:'([\w.]+)'|(\w+)): '/g)].map((match) => match[1] || match[2]).sort();
  assert.deepEqual(keys('de'), keys('en'));
  for (const key of Object.keys(SETTINGS).filter((name) => SETTINGS[name].delegable)) assert.ok(keys('en').includes(key), key);
});

test('the JSON schema covers exactly the registry', async () => {
  const schema = JSON.parse(await read('../pwf/schemas/config.schema.json'));
  const keys = Object.entries(schema.properties).filter(([name]) => !['user', '$schema'].includes(name))
    .flatMap(([section, item]) => Object.keys(item.properties).map((name) => `${section}.${name}`));
  assert.deepEqual(keys.sort(), Object.keys(SETTINGS).sort());
  const documentation = await read('../docs/configuration.md');
  for (const key of keys) assert.ok(documentation.includes(`| \`${key}\` |`), `${key} is documented`);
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

test('PHP knows the same settings and reads all three formats alike', { skip: php ? false : 'PHP is not available (set PWF_PHP)' }, async () => {
  const code = "require 'pwf-w/php/config.php'; use Pangom\\Pwf\\Config; $out = ['settings' => Config::SETTINGS, 'defaults' => Config::DEFAULT_USER_SETTINGS];"
    + " foreach (['json', 'ini', 'xml'] as $f) { $out[$f] = Config::load('examples/settings/pwf.conf.' . $f); }"
    + " $out['bad'] = Config::normalize(['appearance' => ['motion' => 'full', 'theme' => [1]]])['problems'];"
    + " try { Config::parse('<!DOCTYPE a><pwf-config/>', 'xml'); } catch (\\RuntimeException $e) { $out['doctype'] = true; } echo json_encode($out);";
  const out = JSON.parse(execFileSync(php, ['-r', code], { encoding: 'utf8', cwd: fileURLToPath(new URL('..', import.meta.url)) }));
  const expected = await example('json');
  for (const format of ['json', 'ini', 'xml']) {
    assert.deepEqual(out[format].problems, [], format);
    assert.deepEqual(out[format].values, expected.values, format);
    assert.deepEqual(out[format].user, expected.user, format);
  }
  assert.deepEqual(out.defaults, [...DEFAULT_USER_SETTINGS]);
  assert.deepEqual(Object.keys(out.settings), Object.keys(SETTINGS));
  for (const [key, [type, fallback, delegable, rule]] of Object.entries(out.settings)) {
    const mine = SETTINGS[key];
    assert.deepEqual([type, fallback, delegable], [mine.type, mine.default, Boolean(mine.delegable)], key);
    if (type === 'choice') assert.deepEqual(rule, mine.values, key);
    if (type === 'number') assert.deepEqual(rule, [mine.min, mine.max], key);
  }
  assert.equal(out.bad.length, 2);
  assert.equal(out.doctype, true);
});
