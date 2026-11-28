import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { filterItems, nextEnabled, normalizeText } from '../pwf/src/js/combobox.js';
import { addDays, addMonths, firstDayOfWeek, formatDate, isoDate, monthGrid, parseDate } from '../pwf/src/js/date-field.js';
import { stepValue } from '../pwf/src/js/number-field.js';
import { formatSize, matchesAccept, parseSize } from '../pwf/src/js/file-drop.js';
import { describeValidity } from '../pwf/src/js/form-validation.js';
import { placePopup } from '../pwf/src/js/form-widget.js';
import english from '../examples/i18n/en.js';
import same from '../examples/i18n/same.js';
import { demoStrings } from './demo-strings.mjs';

const read = async (path) => (await readFile(new URL(path, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');

test('search ignores case and accents and keeps groups together', () => {
  assert.equal(normalizeText('  Über Straße É '), 'uber strasse e');
  const items = [
    { label: 'North harbor', group: 'Coast' }, { label: 'Harbor town', group: 'Coast' },
    { label: 'Mill valley', group: 'Inland', keywords: 'harbor view' }, { label: 'Castle', group: 'Inland', description: 'old walls' }
  ];
  assert.deepEqual(filterItems(items, 'harbor').map((item) => item.label), ['Harbor town', 'North harbor', 'Mill valley']);
  assert.deepEqual(filterItems(items, 'OLD cas').map((item) => item.label), ['Castle']);
  assert.equal(filterItems(items, '').length, 4);
  const list = [{}, { disabled: true }, {}, { disabled: true }];
  assert.equal(nextEnabled(list, 0, 1), 2);
  assert.equal(nextEnabled(list, 2, 1), 2, 'stays on the last enabled entry');
  assert.equal(nextEnabled(list, -1, 1), 0);
  assert.equal(nextEnabled(list, list.length, -1), 2);
  assert.equal(nextEnabled([{ disabled: true }], -1, 1), -1);
});

test('dates are calendar days without time zone surprises', () => {
  assert.equal(isoDate(2026, 2, 29), '');
  assert.equal(isoDate(2028, 2, 29), '2028-02-29');
  assert.equal(addDays('2026-03-28', 1), '2026-03-29');
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2026-01-15', -2), '2025-11-15');
  assert.equal(parseDate('3.4.2026', 'de'), '2026-04-03');
  assert.equal(parseDate('3/4/2026', 'en-US'), '2026-03-04');
  assert.equal(parseDate('3/4/26', 'en-GB'), '2026-04-03');
  assert.equal(parseDate('2026-4-3', 'de'), '2026-04-03');
  assert.equal(parseDate('31.2.2026', 'de'), '');
  assert.equal(parseDate('morgen', 'de'), '');
  assert.equal(formatDate('2026-04-03', 'de'), '03.04.2026');
  assert.equal(firstDayOfWeek('de'), 1);
  assert.equal(firstDayOfWeek('en-US'), 0);
  assert.equal(firstDayOfWeek('en-GB'), 1);
  const grid = monthGrid(2026, 11, 1);
  assert.equal(grid.length, 6);
  assert.equal(grid[0][0], '2026-10-26');
  assert.equal(grid[0][6], '2026-11-01');
});

test('number steps respect limits without rounding noise', () => {
  assert.equal(stepValue('0.2', 1, { step: '0.1' }), '0.3');
  assert.equal(stepValue('8', 1, { max: '8' }), '8');
  assert.equal(stepValue('', 1, { min: '1' }), '1');
  assert.equal(stepValue('', -1, {}), '-1');
});

test('upload checks follow accept and size', () => {
  const photo = { name: 'A.JPG', type: 'image/jpeg' };
  assert.equal(matchesAccept(photo, 'image/*,.pdf'), true);
  assert.equal(matchesAccept({ name: 'x.pdf', type: '' }, '.pdf'), true);
  assert.equal(matchesAccept({ name: 'x.exe', type: 'application/x-msdownload' }, 'image/*,.pdf'), false);
  assert.equal(matchesAccept(photo, ''), true);
  assert.equal(parseSize('2MB'), 2 * 1024 * 1024);
  assert.equal(parseSize('1.5 kb'), 1536);
  assert.equal(parseSize('lots'), 0);
  assert.equal(formatSize(1536, 'en'), '1.5 KB');
  assert.equal(formatSize(0, 'en'), '0 B');
});

test('validation messages name the broken rule', () => {
  const control = (validity, extra = {}) => ({ validity: { valid: false, ...validity }, dataset: {}, validationMessage: 'native', ...extra });
  assert.match(describeValidity(control({ valueMissing: true })), /fill in/);
  assert.match(describeValidity(control({ rangeOverflow: true }, { max: '8' })), /at most 8/);
  assert.match(describeValidity(control({ typeMismatch: true }, { type: 'email' })), /email/);
  assert.equal(describeValidity(control({ customError: true })), 'native');
  assert.equal(describeValidity(control({ valueMissing: true }, { dataset: { pwfError: 'own' } })), 'own');
  assert.equal(describeValidity({ validity: { valid: true } }), '');
});

test('popups stay inside the viewport', () => {
  const viewport = { width: 400, height: 600 };
  const below = placePopup({ top: 100, bottom: 140, left: 20, width: 200 }, { width: 200, height: 300 }, viewport);
  assert.equal(below.placement, 'below');
  assert.equal(below.top, 144);
  const above = placePopup({ top: 520, bottom: 560, left: 300, width: 200 }, { width: 200, height: 300 }, viewport);
  assert.equal(above.placement, 'above');
  assert.ok(above.top >= 8 && above.top + 300 <= 520);
  assert.ok(above.left + above.width <= 392);
});

test('form fields speak German and English and leave the native control in charge', async () => {
  for (const file of ['combobox', 'date-field', 'number-field', 'file-drop', 'form-validation']) {
    const source = await read(`../pwf/src/js/${file}.js`);
    const block = source.match(/const LABELS = Object\.freeze\(\{([\s\S]*?)\n\}\);/)[1];
    const keys = (language) => [...block.match(new RegExp(`\\n  ${language}: \\{(.*)\\}`))[1].matchAll(/(\w+): '/g)].map((match) => match[1]).sort();
    assert.deepEqual(keys('de'), keys('en'), file);
    assert.doesNotMatch(source, /innerHTML|insertAdjacentHTML|outerHTML|localStorage/, file);
    assert.doesNotMatch(source.replace(block, ''), /'[^'\n]*[äöüÄÖÜß][^'\n]*'/, file);
  }
});

test('the forms example works without scripts and exists in both languages', async () => {
  const page = await read('../examples/forms/index.html');
  assert.equal((page.match(/data-pwf-combobox/g) || []).length, (page.match(/<select [^>]*data-pwf-combobox/g) || []).length);
  assert.doesNotMatch(page, /<(select|input)[^>]+pwf-native-hidden/);
  const missing = demoStrings(page).filter((text) => !Object.hasOwn(english, text) && !same.includes(text));
  assert.deepEqual(missing, [], 'add these to examples/i18n/');
  const script = await read('../examples/forms/page.js');
  const stops = [...script.match(/const STOPS = \[(.*)\];/)[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
  assert.deepEqual(stops.filter((name) => !Object.hasOwn(english, name) && !same.includes(name)), []);
});
