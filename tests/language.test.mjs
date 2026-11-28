import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  createTranslator, detectLanguage, languageAddress, matchLanguage, negotiateLanguage, rememberLanguage, translateDocument, TRANSLATABLE_ATTRIBUTES
} from '../pwf/src/js/language.js';
import english from '../examples/i18n/en.js';
import german from '../examples/i18n/de.js';
import same from '../examples/i18n/same.js';
import { DOCUMENTS } from '../examples/shell/documents.js';
import { SHOWCASE_THEMES } from '../examples/shell/themes.js';
import { MOTION_GROUPS } from '../pwf/addons/motion-library/motion-library.js';
import { demoStrings } from './demo-strings.mjs';

const read = async (path) => (await readFile(new URL(path, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');

test('languages match exactly, then by base language', () => {
  assert.equal(matchLanguage('de-AT', ['de', 'en']), 'de');
  assert.equal(matchLanguage('EN_us', ['de', 'en']), 'en');
  assert.equal(matchLanguage('en-GB', ['en', 'en-GB']), 'en-GB');
  assert.equal(matchLanguage('zh', ['en', 'zh-Hans']), 'zh-Hans');
  assert.equal(matchLanguage('fr', ['de', 'en']), '');
  assert.equal(matchLanguage('', ['de']), '');
});

test('the address wins over the saved choice, which wins over the browser', () => {
  const available = ['de', 'en'];
  const preferred = ['fr-FR', 'de-DE', 'en'];
  assert.deepEqual(negotiateLanguage({ available, requested: 'en', stored: 'de', preferred }), { language: 'en', source: 'address' });
  assert.deepEqual(negotiateLanguage({ available, requested: 'xx', stored: 'en', preferred }), { language: 'en', source: 'saved' });
  assert.deepEqual(negotiateLanguage({ available, preferred }), { language: 'de', source: 'browser' });
  assert.deepEqual(negotiateLanguage({ available, preferred: ['fr'] }), { language: 'en', source: 'fallback' });
});

test('detection and saving survive missing or broken storage', () => {
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const navigator = { languages: [], language: 'de-CH' };
  assert.equal(detectLanguage({ available: ['de', 'en'], storage: broken, location: { search: '' }, navigator }).language, 'de');
  assert.equal(detectLanguage({ available: ['de', 'en'], location: { search: '?hl=en' }, navigator }).source, 'address');
  assert.equal(rememberLanguage('en', { storage: broken }), false);
  assert.equal(rememberLanguage('en'), false);
  assert.equal(languageAddress('en', 'https://example.org/a?x=1&hl=de#part'), 'https://example.org/a?x=1&hl=en#part');
});

test('translation keeps whitespace, code, and opted-out content', () => {
  const t = createTranslator({ Hallo: 'Hello', '{n} Treffer': 'Results: {n}', 'Ein Satz': 'A sentence' });
  assert.equal(t('{n} Treffer', { n: 3 }), 'Results: 3');
  assert.equal(t('Unbekannt'), 'Unbekannt');
  const text = (value) => ({ nodeType: 3, nodeValue: value });
  const element = (tagName, attributes, childNodes) => ({
    nodeType: 1, tagName, childNodes,
    getAttribute: (name) => attributes[name] ?? null,
    setAttribute: (name, value) => { attributes[name] = value; },
    attributes
  });
  const spaced = text('  Ein\n   Satz ');
  const code = text('Hallo');
  const kept = text('Hallo');
  const button = element('BUTTON', { title: 'Hallo', value: 'Hallo' }, [text('Hallo')]);
  translateDocument(element('DIV', {}, [spaced, element('CODE', {}, [code]), element('P', { translate: 'no' }, [kept]), button]), t);
  assert.equal(spaced.nodeValue, ' A sentence ');
  assert.equal(code.nodeValue, 'Hallo');
  assert.equal(kept.nodeValue, 'Hallo');
  assert.deepEqual([button.attributes.title, button.attributes.value, button.childNodes[0].nodeValue], ['Hello', 'Hallo', 'Hello']);
});

const known = (dictionary, text) => Object.hasOwn(dictionary, text) || same.includes(text);

test('the demo check looks at every attribute the translator translates', () => {
  for (const name of TRANSLATABLE_ATTRIBUTES) assert.deepEqual(demoStrings(`<p ${name}="Beispieltext"></p>`), ['Beispieltext'], name);
});

test('every text of the demo pages exists in German and English', async () => {
  const pages = [
    ['../examples/shell/index.html', english], ['../examples/shell/components.html', english],
    ['../examples/shell/settings.html', english], ['../examples/shell/document.html', english],
    ['../examples/foundation/index.html', german]
  ];
  for (const [page, dictionary] of pages) {
    const missing = demoStrings(await read(page)).filter((text) => !known(dictionary, text));
    assert.deepEqual(missing, [], `${page}: add these to examples/i18n/`);
  }
});

test('texts created by scripts exist in both languages too', async () => {
  const generated = new Set();
  for (const script of ['shell.js', 'components.js', 'document.js']) {
    const source = await read(`../examples/shell/${script}`);
    for (const [, call] of source.matchAll(/\bt\(((?:[^()]|\([^()]*\))*)\)/g)) {
      for (const [, literal] of call.matchAll(/'((?:[^'\\]|\\.)*)'/g)) {
        if (/\p{L}{2}/u.test(literal) && /[A-ZÄÖÜ{]|\s/.test(literal[0] + literal)) generated.add(literal);
      }
    }
  }
  Object.values(DOCUMENTS).forEach((item) => { generated.add(item.title); generated.add(item.section); });
  SHOWCASE_THEMES.forEach((theme) => { generated.add(theme.name); (theme.variants || []).forEach((variant) => generated.add(variant.name)); });
  MOTION_GROUPS.forEach((group) => generated.add(group.title));
  const shell = await read('../examples/shell/shell.js');
  for (const [, label] of shell.match(/const THEME_GROUPS = \{([\s\S]*?)\};/)[1].matchAll(/'([^']+)'/g)) generated.add(label);
  // Names are the same in both languages; everything else needs an English text.
  const names = new Set([...same, ...SHOWCASE_THEMES.map((theme) => theme.name), 'PWF Core', 'Retro', 'Artwork', 'Media',
    'Pink', 'Teal', 'Rose', 'Orange', 'Indigo', 'Modern', 'Standard', 'Variation', 'Roadmap', 'Bounce', 'Back', 'Fade', 'Flip', 'Zoom', 'Slide', 'Rotate', 'Special', 'Light Speed']);
  const missing = [...generated].filter((text) => !Object.hasOwn(english, text) && !names.has(text));
  assert.deepEqual(missing, [], 'add these to examples/i18n/en.js');
});

test('modules with built-in wording offer German and English', async () => {
  for (const file of ['../pwf/src/js/launcher.js', '../pwf/addons/media-player/media-player.js']) {
    const source = await read(file);
    const block = source.match(/const LABELS = Object\.freeze\(\{([\s\S]*?)\n\}\);/)[1];
    const keys = (language) => [...block.match(new RegExp(`\\n  ${language}: \\{(.*)\\}`))[1].matchAll(/(\w+): '/g)].map((match) => match[1]).sort();
    assert.deepEqual(keys('de'), keys('en'), file);
    // No other German wording may hide outside the table.
    assert.doesNotMatch(source.replace(block, ''), /'[^'\n]*[äöüÄÖÜß][^'\n]*'/, file);
  }
});

test('both example sites carry the same keys in both languages', async () => {
  for (const [file, name] of [['../examples/pangom-site/strings.js', 'STRINGS'], ['../examples/pangom-site/error-strings.js', 'ERROR_STRINGS']]) {
    const strings = (await import(file))[name];
    assert.deepEqual(Object.keys(strings.en).sort(), Object.keys(strings.de).sort(), file);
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
const skip = php ? false : 'PHP is not available (set PWF_PHP)';
const cwd = fileURLToPath(new URL('..', import.meta.url));
const run = (args) => execFileSync(php, args, { encoding: 'utf8', cwd });

test('the PHP side negotiates like the browser side', { skip }, () => {
  const code = "require 'pwf-w/php/language.php'; use Pangom\\Pwf\\Language; $a = ['de', 'en']; echo json_encode(["
    + "Language::negotiate($a, 'en', null, null, 'de-AT,de;q=0.9'),"
    + "Language::negotiate($a, 'en', null, null, 'de;q=0.3, en;q=0.8'),"
    + "Language::negotiate($a, 'en', 'en', 'de', 'de'),"
    + "Language::negotiate($a, 'en', ['x'], 'de', 'en'),"
    + "Language::negotiate($a, 'en', '../../etc', null, 'fr, *;q=0.5'),"
    + "Language::negotiate($a, 'en', null, null, 'de;q=0, fr')]);";
  assert.deepEqual(JSON.parse(run(['-r', code])), ['de', 'en', 'en', 'de', 'en', 'en']);
});

test('the PHP demo leaves no German behind in English', { skip }, () => {
  for (const page of ['start', 'product', 'guide']) {
    const html = run(['examples/php/demo.php', page, 'en']).replace(/<svg\b[\s\S]*?<\/svg>/g, '').replace(/<script\b[\s\S]*?<\/script>/g, '');
    assert.match(html, /<html lang="en"/);
    const texts = demoStrings(html).filter((text) => text !== 'Deutsch');
    assert.deepEqual(texts.filter((text) => /[äöüß]|\b(und|oder|Abbrechen|Bearbeiten|Inhalt|Beispiel|Produkte|Speichern|Anleitung)\b/i.test(text)), [], page);
  }
});
