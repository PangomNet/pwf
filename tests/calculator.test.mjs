import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile, readdir } from 'node:fs/promises';
import { sep } from 'node:path';
import { keyAction } from '../pwf-x/apps/calculator/js/keys.js';
import { createScientificCalculator } from '../pwf-x/apps/calculator/js/scientific.js';
import { ACTIONS, SECOND_KEYS, WINDOW_KEYS, trigonometryKey } from '../pwf-x/apps/calculator/js/actions.js';
import { STRINGS } from '../pwf-x/apps/calculator/js/strings.js';
import { themeCatalog } from '../dist/theme-catalog.js';
import { createCalculator } from '../pwf-x/apps/calculator/js/engine.js';
import { SEPARATORS, formatEntry, formatExpression, formatNumber, readExpression, readNumber } from '../pwf-x/apps/calculator/js/format.js';
import { parse, squareRoot, multiply, subtract } from '../pwf-x/apps/calculator/js/rational.js';

const KEYS = {
  '+': ['operator', '+'], '-': ['operator', '-'], '*': ['operator', '*'], '/': ['operator', '/'],
  '=': ['equals'], '.': ['decimal'], '%': ['percent'], C: ['clear'], CE: ['clearEntry'], back: ['backspace'],
  neg: ['negate'], inv: ['unary', 'reciprocal'], sqr: ['unary', 'square'], sqrt: ['unary', 'sqrt'],
  MS: ['memoryStore'], MR: ['memoryRecall'], 'M+': ['memoryAdd'], 'M-': ['memorySubtract'], MC: ['memoryClear']
};

/** Press keys written as "12 + 3 =" and return the calculator. */
function press(keys, calculator = createCalculator()) {
  for (const key of keys.split(' ').filter(Boolean)) {
    if (/^\d+$/.test(key)) [...key].forEach((figure) => calculator.digit(figure));
    else calculator[KEYS[key][0]](...KEYS[key].slice(1));
  }
  return calculator;
}

const display = (calculator, separators = SEPARATORS.en) => {
  const view = calculator.view();
  if (view.error) return view.error;
  return view.entry === null ? formatNumber(view.value, separators) : formatEntry(view.entry, separators);
};
const line = (calculator) => formatExpression(calculator.view().expression, SEPARATORS.en);
const result = (keys) => display(press(keys));

test('calculations are exact decimal arithmetic', () => {
  assert.equal(result('0 . 1 + 0 . 2 ='), '0.3');
  assert.equal(result('0 . 3 - 0 . 1 - 0 . 2 ='), '0');
  assert.equal(result('1 / 3 * 3 ='), '1');
  assert.equal(result('2 sqrt sqr - 2 ='), '0', 'no rounding noise after a square root');
  assert.equal(result('4 sqrt - 2 ='), '0');
  assert.equal(result('2 sqrt'), '1.414213562373095');
  assert.equal(result('1 / 3 ='), '0.3333333333333333');
  assert.equal(result('2 / 3 ='), '0.6666666666666667');
  assert.equal(result('999999999 * 999999999 ='), '9.99999998e+17');
});

test('tiny real differences survive the noise filter', () => {
  const two = parse('2');
  const root = squareRoot(two);
  assert.equal(subtract(multiply(root, root), two).n, 0n);
  assert.notEqual(subtract(parse('1'), parse('0.999999999999999999999999999999999999999999999')).n, 0n);
});

test('the standard mode runs operations in the order they are typed', () => {
  assert.equal(result('2 + 3 * 4 ='), '20');
  const calculator = press('2 + 3 *');
  assert.equal(display(calculator), '5');
  assert.equal(line(calculator), '5 ×', 'the completed part makes way for its result');
  assert.equal(result('8 + - 3 ='), '5', 'a second operator replaces the first');
  assert.equal(result('5 + ='), '10');
});

test('without precedence, each further operator completes a history entry', () => {
  const entries = (calculator) => calculator.view().history.map((item) => `${formatExpression(item.expression, SEPARATORS.en)} ${formatNumber(item.result, SEPARATORS.en)}`);
  const chain = press('2 + 3 * 4 =');
  assert.equal(line(chain), '5 × 4 =');
  assert.deepEqual(entries(chain), ['5 × 4 = 20', '2 + 3 = 5']);
  assert.deepEqual(entries(press('1 / 3 * 3 =')), ['0.3333333333333333 × 3 = 1', '1 ÷ 3 = 0.3333333333333333']);
  assert.deepEqual(entries(press('8 + - * 2')), [], 'changing the operator completes nothing');
  assert.deepEqual(entries(press('9 + 7 sqr -')), ['9 + sqr(7) = 58']);
  assert.deepEqual(entries(press('5 / 0 +')), [], 'a failed step leaves no entry');
});

test('equals repeats the last operation', () => {
  const calculator = press('2 + 3 =');
  assert.equal(line(calculator), '2 + 3 =');
  assert.equal(display(press('=', calculator)), '8');
  assert.equal(line(calculator), '5 + 3 =');
  assert.equal(display(press('10 =', calculator)), '13');
  assert.equal(display(press('+ 1 =', calculator)), '14', 'an operator continues from the result');
  assert.equal(display(press('7', calculator)), '7');
  assert.equal(line(calculator), '', 'typing starts over');
});

test('percent depends on the waiting operation', () => {
  assert.equal(result('200 + 10 % ='), '220');
  assert.equal(result('200 - 10 % ='), '180');
  assert.equal(result('200 * 10 % ='), '20');
  assert.equal(result('200 / 50 % ='), '400');
  assert.equal(result('50 %'), '0');
});

test('single-number keys wrap the current number', () => {
  const calculator = press('9 + 5 sqr sqr');
  assert.equal(display(calculator), '625');
  assert.equal(line(calculator), '9 + sqr(sqr(5))');
  assert.equal(display(press('=', calculator)), '634');
  assert.equal(result('4 inv'), '0.25');
  assert.equal(line(press('2 + 3 = sqrt')), '√(5)');
});

test('typing, sign, backspace, and clearing', () => {
  assert.equal(result('12 . 50'), '12.50');
  assert.equal(result('0 0 7'), '7');
  assert.equal(result('. . 5'), '0.5');
  assert.equal(result('15 neg'), '-15');
  assert.equal(result('15 neg back back'), '0');
  assert.equal(result('123 back'), '12');
  assert.equal(result('12345678901234567890'), '1,234,567,890,123,456');
  assert.equal(result('0 . 12345678901234567890'), '0.1234567890123456');
  assert.equal(result('9 + 5 CE 2 ='), '11');
  assert.equal(result('9 + 5 C 2 ='), '2');
  const calculator = press('2 + 3 = back');
  assert.equal(display(calculator), '5', 'backspace never edits a result');
  assert.equal(line(calculator), '');
});

test('errors are named and left with any entry key', () => {
  assert.equal(result('5 / 0 ='), 'divideByZero');
  assert.equal(result('0 / 0 ='), 'undefined');
  assert.equal(result('0 inv'), 'divideByZero');
  assert.equal(result('9 neg sqrt'), 'invalidInput');
  assert.equal(result('9999999999999999 sqr sqr sqr sqr sqr sqr sqr sqr sqr sqr'), 'overflow');
  const calculator = press('5 / 0 =');
  assert.equal(display(press('+ sqr % neg MS', calculator)), 'divideByZero', 'other keys do nothing');
  assert.equal(calculator.view().memory.length, 0);
  assert.equal(display(press('7', calculator)), '7');
  assert.equal(result('5 / 0 = back'), '0');
});

test('memory keys store, add, subtract, recall, and clear', () => {
  const calculator = press('10 MS 5 M+ 3 M- C MR');
  assert.equal(display(calculator), '12');
  press('7 MS', calculator);
  assert.deepEqual(calculator.view().memory.map((value) => formatNumber(value, SEPARATORS.en)), ['7', '12']);
  assert.equal(display(press('1', calculator)), '1', 'a digit after a memory key starts a new number');
  calculator.memoryAdd(1);
  calculator.memoryRemove(0);
  calculator.memoryRecall(0);
  assert.equal(display(calculator), '13');
  assert.equal(press('MC', calculator).view().memory.length, 0);
  assert.equal(result('4 M- MR'), '-4', 'M− on an empty memory stores the negative number');
  assert.equal(result('2 + 10 MS 99 CE MR ='), '12');
});

test('history keeps finished calculations and brings them back', () => {
  const calculator = press('2 + 3 = 4 * 5 =');
  const history = () => calculator.view().history.map((item) => `${formatExpression(item.expression, SEPARATORS.en)} ${formatNumber(item.result, SEPARATORS.en)}`);
  assert.deepEqual(history(), ['4 × 5 = 20', '2 + 3 = 5']);
  press('C', calculator);
  calculator.historyRecall(1);
  assert.equal(display(calculator), '5');
  assert.equal(line(calculator), '2 + 3 =');
  assert.equal(display(press('+ 1 =', calculator)), '6');
  calculator.historyClear();
  assert.deepEqual(history(), []);
});

test('numbers are written the way each language writes them', () => {
  const calculator = press('1234567 . 5');
  assert.equal(display(calculator, SEPARATORS.de), '1.234.567,5');
  assert.equal(display(calculator, SEPARATORS.en), '1,234,567.5');
  assert.equal(formatNumber(parse('-0.000001'), SEPARATORS.de), '-0,000001');
  assert.equal(formatNumber(parse('1e16'), SEPARATORS.de), '1e+16');
  assert.equal(formatNumber(parse('9999999999999999.6'), SEPARATORS.en), '1e+16');
  assert.equal(formatNumber(parse('1.5e-30'), SEPARATORS.de), '1,5e-30');
});

test('pasted numbers are read in either convention, nothing else', () => {
  assert.equal(readNumber('1.234,5', SEPARATORS.de), '1234.5');
  assert.equal(readNumber('1,234.5', SEPARATORS.en), '1234.5');
  assert.equal(readNumber('3.14', SEPARATORS.de), '3.14');
  assert.equal(readNumber('1.234', SEPARATORS.de), '1234');
  assert.equal(readNumber('1.234', SEPARATORS.en), '1.234');
  assert.equal(readNumber(' −12 000 ', SEPARATORS.de), '-12000');
  for (const text of ['', 'abc', '1,2,3', '2+2', '0x10', '<b>1</b>', '1e999999999', '9'.repeat(500)]) assert.equal(readNumber(text, SEPARATORS.de), null, text);
  const calculator = createCalculator();
  assert.equal(calculator.paste('1e20000'), false);
  assert.equal(calculator.paste('12.5'), true);
  assert.equal(display(press('0', calculator)), '12.50', 'a pasted short number can be typed on');
});

const app = new URL('../pwf-x/apps/calculator/', import.meta.url);
const read = (path) => readFile(new URL(path, app), 'utf8');

test('every text exists in German and English', async () => {
  const keys = Object.keys(STRINGS.en);
  assert.deepEqual(Object.keys(STRINGS.de), keys);
  for (const [language, texts] of Object.entries(STRINGS)) {
    for (const [key, text] of Object.entries(texts)) assert.ok(text.trim(), `${language}.${key}`);
  }
  const html = await read('index.html');
  const used = [...html.matchAll(/data-(?:text|label)="([^"]+)"/g)].map((match) => match[1]);
  const script = await read('js/app.js');
  used.push(...[...script.matchAll(/\bt\('([A-Za-z]+)'/g)].map((match) => match[1]));
  used.push('standard', 'scientific', 'programmer', 'graphing', 'date', 'convertActive', 'convertSelect', 'sameDates', 'dateOutOfRange', 'bitLabel', 'graphPoint',
    'graphError_syntax', 'graphError_form', 'graphError_long', 'graphError_name', 'one_years', 'many_years', 'one_months', 'many_months', 'one_weeks', 'many_weeks', 'one_days', 'many_days', 'angleDeg', 'angleRad', 'angleGrad', 'errorDivideByZero', 'errorUndefined', 'errorInvalidInput', 'errorOverflow', 'itemClear', 'itemAdd', 'itemSubtract');
  for (const key of used) assert.ok(keys.includes(key), key);
  for (const name of ['strings.js', 'app.js', 'engine.js']) {
    if (name !== 'strings.js') assert.doesNotMatch(await read(`js/${name}`), /[äöüÄÖÜß]/, `${name} holds no German text`);
  }
});

test('the keyboard follows the calculator and leaves browser keys alone', () => {
  const key = (value, extra = {}) => keyAction({ key: value, ...extra });
  assert.equal(key('7'), 'digit:7');
  assert.equal(key(','), 'decimal');
  assert.equal(key('Enter'), 'equals');
  assert.equal(key('Escape'), 'clear');
  assert.equal(key('Delete'), 'clearEntry');
  assert.equal(key('F9'), 'negate');
  assert.equal(key('@', { ctrlKey: true, altKey: true }), 'sqrt', 'AltGr on a German keyboard');
  assert.equal(key('m', { ctrlKey: true }), 'memoryStore');
  assert.equal(key('D', { ctrlKey: true, shiftKey: true }), 'historyClear');
  for (const letter of ['c', 'v', 'f', 't', 'w', '+', '-', '0']) assert.equal(key(letter, { ctrlKey: true }), null, `Ctrl+${letter}`);
  assert.equal(key('r', { ctrlKey: true }), null, 'reload stays reload in a tab');
  assert.equal(keyAction({ key: 'r', ctrlKey: true }, { ownWindow: true }), 'memoryRecall');
  for (const other of ['Tab', ' ', 'F5', 'a', 'ArrowLeft', 'constructor']) assert.equal(key(other), null, other);
  assert.equal(key('3', { altKey: true }), 'mode:graphing', 'as on Windows');
  assert.equal(key('2', { altKey: true }), 'mode:scientific');
  assert.equal(key('9', { altKey: true }), null);
  assert.equal(key('f', { altKey: true }), null, 'browser menus keep their keys');
});

test('every key has an action that its mode understands', async () => {
  const html = await read('index.html');
  const known = (name) => name.startsWith('digit:') || WINDOW_KEYS.includes(name) || Object.hasOwn(ACTIONS, name);
  for (const [, name] of html.matchAll(/data-key="([^"]+)"/g)) assert.ok(known(name), name);
  const hidden = SECOND_KEYS.flat().map((item) => item.key);
  for (const name of ['sin', 'cos', 'tan', 'sec', 'csc', 'cot']) {
    for (const second of [false, true]) for (const hyperbolic of [false, true]) hidden.push(trigonometryKey(name, { second, hyperbolic }));
  }
  // Each function key does something on the scientific calculator.
  for (const key of hidden) {
    const calculator = science('0 . 5');
    if (['acosh', 'asech', 'acoth', 'acsc', 'asec'].includes(key)) { calculator.clear(); calculator.digit(key === 'asech' ? '1' : '2'); }
    ACTIONS[key](calculator);
    const view = calculator.view();
    assert.ok(view.expression.length > 0 && !view.error, `${key}: ${view.error}`);
  }
  for (const [language, texts] of Object.entries(STRINGS)) {
    for (const item of SECOND_KEYS.flat()) assert.ok(texts[item.label], `${language}.${item.label}`);
  }
});

test('the scientific keyboard keys only apply in the scientific mode', () => {
  const key = (value) => keyAction({ key: value }, { mode: 'scientific' });
  assert.equal(key('s'), 'sin');
  assert.equal(key('S'), 'asin');
  assert.equal(key('('), 'openParenthesis');
  assert.equal(key('!'), 'factorial');
  assert.equal(key('%'), 'mod');
  assert.equal(key('7'), 'digit:7');
  assert.equal(key('Enter'), 'equals');
  for (const value of ['s', '(', '!', 'F3']) assert.equal(keyAction({ key: value }), null, value);
  assert.equal(keyAction({ key: '%' }), 'percent');
});

test('the offline list covers the app, the core modules, and every theme', async () => {
  const worker = await read('sw.js');
  const list = (name) => [...worker.match(new RegExp(String.raw`const ${name} = \[([\s\S]*?)\];`))[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
  const manifests = (await readdir(new URL('../pwf/src/themes/', import.meta.url))).filter((file) => file.endsWith('.theme.json')).map((file) => file.replace('.theme.json', ''));
  assert.deepEqual(list('THEMES').sort(), manifests.sort());
  assert.deepEqual(themeCatalog().map((theme) => theme.id).sort(), manifests.sort());

  // Follow the imports from the app's entry module.
  const seen = new Set();
  async function follow(url) {
    if (seen.has(url.href)) return;
    seen.add(url.href);
    const source = await readFile(url, 'utf8');
    for (const [, path] of source.matchAll(/(?:^|\n)\s*(?:import|export)\s[^;]*?from\s+'(\.[^']+)'|(?:^|\n)import\s+'\./g)) {
      if (path) await follow(new URL(path, url));
    }
  }
  await follow(new URL('js/app.js', app));
  const listed = new Set([
    ...list('MODULES').map((name) => new URL(`../../../dist/${name}.js`, app).href),
    ...[...list('FILES').filter((file) => !file.includes('..'))].map((file) => new URL(file, app).href)
  ]);
  for (const href of seen) assert.ok(listed.has(href), `${href} is not saved for offline use`);
  for (const href of listed) await access(new URL(href));

  const manifest = JSON.parse(await read('manifest.webmanifest'));
  assert.equal(manifest.display, 'standalone');
  for (const icon of manifest.icons) await access(new URL(icon.src, app));
});

test('pwf-x uses only the core', async () => {
  const files = await readdir(new URL('../pwf-x/', import.meta.url), { recursive: true });
  for (const file of files.filter((name) => /\.(js|html|css)$/.test(name))) {
    const source = await readFile(new URL(`../pwf-x/${file.split(sep).join('/')}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /pwf-w\/|\/examples\//, file);
    assert.doesNotMatch(source, /\b(?:src|href)=["']https?:|from\s+["']https?:|@import\s+(?:url\()?["']?https?:/, `${file} loads nothing from elsewhere`);
    assert.doesNotMatch(source, /innerHTML|insertAdjacentHTML|outerHTML|\beval\(|document\.cookie/, file);
  }
});

const SCIENCE_KEYS = {
  ...KEYS, '(': ['openParenthesis'], ')': ['closeParenthesis'], exp: ['exponentEntry'],
  '^': ['operator', 'pow'], root: ['operator', 'root'], mod: ['operator', 'mod'], logbase: ['operator', 'logbase'],
  pi: ['constant', 'pi'], e: ['constant', 'e']
};

/** Press scientific keys; a name that is not a key is a function. */
function science(keys, calculator = createScientificCalculator()) {
  for (const key of keys.split(' ').filter(Boolean)) {
    if (/^\d+$/.test(key)) [...key].forEach((figure) => calculator.digit(figure));
    else if (SCIENCE_KEYS[key]) calculator[SCIENCE_KEYS[key][0]](...SCIENCE_KEYS[key].slice(1));
    else calculator.unary(key);
  }
  return calculator;
}
const shown = (calculator) => {
  const view = calculator.view();
  if (view.error) return view.error;
  return view.entry === null ? formatNumber(view.value, SEPARATORS.en, { precision: view.digits, exponential: view.exponentNotation }) : formatEntry(view.entry, SEPARATORS.en);
};
const answer = (keys) => shown(science(keys));
const written = (calculator) => formatExpression(calculator.view().expression, SEPARATORS.en, { precision: 32 });

test('the scientific mode binds operators by rank', () => {
  assert.equal(answer('2 + 3 * 4 ='), '14');
  assert.equal(answer('2 * 3 ^ 2 ='), '18');
  assert.equal(answer('2 ^ 3 ^ 2 ='), '64', 'equal ranks run left to right');
  assert.equal(answer('10 - 4 - 3 ='), '3');
  assert.equal(shown(science('1 + 2 * 3 +')), '7', 'what is settled shows at once');
  assert.equal(answer('1 + 2 * + ='), '6', 'then + repeats the last number, as in 3 + =');
  const changed = science('1 + 2 * + 4 =');
  assert.equal(shown(changed), '7', 'changing the operator re-reads the line');
  assert.equal(written(changed), '1 + 2 + 4 =');
  assert.equal(answer('1 + 2 + * 4 ='), '9');
});

test('parentheses group, multiply by themselves, and close at equals', () => {
  assert.equal(answer('( 2 + 3 ) * 4 ='), '20');
  assert.equal(answer('2 * ( 3 + 4 ='), '14');
  assert.equal(answer('2 ( 3 ) ='), '6');
  assert.equal(answer('( 8 ) 2 ='), '16');
  assert.equal(answer('( ( 1 + 2 ) * ( 3 + 4 ) ) ='), '21');
  assert.equal(answer('5 ) + 1 ='), '6', 'an unmatched ")" is ignored');
  const open = science('1 + ( 2 * (');
  assert.equal(open.view().parentheses, 2);
  assert.equal(written(open), '1 + ( 2 × (');
  assert.equal(written(science('( 2 + 3 ) square')), 'sqr(2 + 3)');
});

test('equals repeats the last step in the scientific mode too', () => {
  const calculator = science('2 + 3 * 4 =');
  assert.equal(shown(calculator), '14');
  assert.equal(shown(science('=', calculator)), '26');
  assert.equal(shown(science('1 =', calculator)), '13');
});

test('scientific functions show 32 digits and keep even results exact', () => {
  const cases = [
    ['pi', '3.1415926535897932384626433832795'], ['e', '2.7182818284590452353602874713527'],
    ['2 sqrt', '1.4142135623730950488016887242097'], ['2 sqrt square - 2 =', '0'],
    ['1 sin', '0.017452406437283512819418978516316'], ['180 sin', '0'], ['30 sin', '0.5'], ['90 tan', 'invalidInput'],
    ['0 . 5 asin', '30'], ['1000 log', '3'], ['2 ln', '0.69314718055994530941723212145818'],
    ['8 logbase 2 =', '3'], ['27 root 3 =', '3'], ['8 negate cuberoot', '-2'], ['2 ^ 10 =', '1,024'],
    ['100 factorial', '9.3326215443944152681699238856267e+157'], ['0 . 5 factorial', '0.88622692545275801364908374167057'],
    ['3 negate factorial', 'invalidInput'], ['10000 factorial', 'overflow'], ['100000 powe', 'overflow'], ['0 ln', 'invalidInput'],
    ['5 negate mod 3 =', '1'], ['2 . 5 negate floor', '-3'], ['2 . 5 negate ceil', '-2'], ['1 . 5 dms', '1.3'], ['1 . 30 degrees', '1.5']
  ];
  for (const [keys, expected] of cases) assert.equal(answer(keys), expected, keys);
});

test('angle units, the exponent key, and exponent notation', () => {
  const calculator = createScientificCalculator();
  calculator.setAngle('rad');
  assert.equal(shown(science('pi cos', calculator)), '-1');
  assert.equal(written(calculator), 'cosᵣ(3.1415926535897932384626433832795)');
  calculator.setAngle('grad');
  assert.equal(shown(science('C 100 sin', calculator)), '1');
  assert.equal(shown(science('15 exp 3')), '15.e+3');
  assert.equal(answer('15 exp 3 ='), '15,000');
  assert.equal(answer('1 exp 3 neg ='), '0.001');
  assert.equal(answer('2 exp 12 back back back'), '2', 'backspace leaves the exponent');
  const forced = science('5000');
  forced.toggleExponentNotation();
  assert.equal(shown(forced), '5.e+3');
});

test('scientific memory, history, errors, and random numbers', () => {
  const calculator = createScientificCalculator({ random: () => '25' });
  calculator.constant('rand');
  assert.equal(shown(calculator), '0.25');
  science('* 4 = MS C 2 + MR =', calculator);
  assert.equal(shown(calculator), '3');
  assert.equal(calculator.view().history.length, 2);
  const failed = science('1 / 0 =');
  assert.equal(shown(failed), 'divideByZero');
  assert.equal(shown(science('+ sin ( )', failed)), 'divideByZero');
  assert.equal(shown(science('7', failed)), '7');
  assert.equal(shown(science('2 * ( 3 + 4 ) 5 =')), '70', 'a digit after ")" multiplies');
});

test('pasted calculations run like typed ones, other text is refused', () => {
  const run = (text, calculator, parentheses = false) => {
    const steps = readExpression(text, SEPARATORS.en, { parentheses });
    if (!steps) return 'refused';
    for (const step of steps) {
      if ('number' in step) calculator.paste(step.number);
      else ACTIONS[step.key](calculator);
    }
    ACTIONS.equals(calculator);
    return display(calculator);
  };
  for (const [text, expected] of [['80×40', '3,200'], ['80÷40', '2'], ['80x40', '3,200'], ['80•40', '3,200'], ['80:40', '2'], ['80 * 40', '3,200'], ['-5 + 3', '-2'], ['1,000 − 1', '999']]) {
    assert.equal(run(text, createCalculator()), expected, text);
    assert.equal(run(text, createScientificCalculator()), expected, text);
  }
  assert.equal(run('(5+15)-(10*(5-3))', createScientificCalculator(), true), '0');
  assert.equal(run('900+(25)*2', createScientificCalculator(), true), '950');
  for (const text of ['80×', '×40', '2++2', '(1+2', 'abc', '80', 'alert(1)', '1+2; 3', '2 = 3', '1+'.repeat(150) + '1']) {
    const steps = readExpression(text, SEPARATORS.en, { parentheses: true });
    if (text === '(1+2') assert.ok(steps, 'an open parenthesis closes at equals');
    else assert.equal(steps, null, text);
  }
  assert.equal(readExpression('(1+2)*3', SEPARATORS.en), null, 'the standard mode has no parentheses');
});
