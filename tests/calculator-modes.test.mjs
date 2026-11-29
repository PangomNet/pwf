import test from 'node:test';
import assert from 'node:assert/strict';
import { createProgrammerCalculator, digitsOf } from '../pwf-x/apps/calculator/js/programmer.js';
import { difference, parseDay, shift } from '../pwf-x/apps/calculator/js/dates.js';
import { createConverter, formatResult } from '../pwf-x/apps/calculator/js/converter.js';
import { CATEGORIES } from '../pwf-x/apps/calculator/js/units-data.js';
import { EquationError, analyze, compileEquation, gridStep, sample } from '../pwf-x/apps/calculator/js/graph-math.js';

const OPERATORS = { '+': '+', '-': '-', '*': '*', '/': '/', mod: 'mod', and: 'and', or: 'or', xor: 'xor', nand: 'nand', nor: 'nor' };

/** Press programmer keys written as "12 and 10 =". Hex digits are written as #1F. */
function press(keys, calculator = createProgrammerCalculator()) {
  for (const key of keys.split(' ').filter(Boolean)) {
    if (/^\d+$/.test(key) || key.startsWith('#')) [...key.replace('#', '')].forEach((figure) => calculator.digit(figure));
    else if (OPERATORS[key]) calculator.operator(OPERATORS[key]);
    else if (key === '=') calculator.equals();
    else if (key === '(') calculator.openParenthesis();
    else if (key === ')') calculator.closeParenthesis();
    else if (key === '<<') calculator.shift('left');
    else if (key === '>>') calculator.shift('right');
    else if (key === 'not') calculator.not();
    else if (key === 'neg') calculator.negate();
    else if (key === 'back') calculator.backspace();
    else if (key.startsWith('base:')) calculator.setBase(key.slice(5));
    else if (key.startsWith('word:')) calculator.setWord(key.slice(5));
    else if (key.startsWith('shift:')) calculator.setShiftMode(key.slice(6));
    else calculator[key]();
  }
  return calculator;
}
const shown = (calculator, base) => {
  const view = calculator.view();
  return view.error || digitsOf(view.value, base || view.base, view.width);
};
const answer = (keys, base) => shown(press(keys), base);

test('programmer: whole numbers, bases, and rank of operators', () => {
  assert.equal(answer('2 + 3 * 4 ='), '14');
  assert.equal(answer('7 / 2 ='), '3');
  assert.equal(answer('7 neg / 2 ='), '-3', 'division goes toward zero');
  assert.equal(answer('7 neg mod 3 ='), '-1', 'the remainder has the sign of the left number');
  assert.equal(answer('7 mod 3 neg ='), '1');
  assert.equal(answer('( 2 + 3 ) * 4 ='), '20');
  assert.equal(answer('1 or 2 and 3 ='), '3', 'and binds tighter than or');
  assert.equal(answer('base:hex #FF = ', 'dec'), '255');
  assert.equal(answer('255 base:hex'), 'FF');
  assert.equal(answer('255 base:oct'), '377');
  assert.equal(answer('5 base:bin'), '101');
  assert.equal(answer('base:bin 2 1 0 1 9'), '101', 'digits outside the base do nothing');
  assert.equal(answer('2 + 3 = ='), '8');
});

test('programmer: two\'s complement and word sizes', () => {
  assert.equal(answer('1 neg base:hex'), 'FFFFFFFFFFFFFFFF');
  assert.equal(answer('word:byte 1 neg base:bin'), '11111111');
  assert.equal(answer('word:byte 127 + 1 ='), '-128', 'results wrap around');
  assert.equal(answer('word:byte 128'), '12', 'DEC stops at 127');
  assert.equal(answer('word:byte 127 neg back back back 1 2 8'), '12');
  assert.equal(answer('word:byte base:hex #FFF', 'hex'), 'FF');
  assert.equal(answer('word:byte base:oct 400'), '40');
  assert.equal(answer('word:byte base:oct 377'), '377');
  assert.equal(answer('1 neg word:byte word:qword'), '-1', 'the sign survives a size change');
  assert.equal(answer('255 word:byte'), '-1');
  assert.equal(answer('300 word:byte'), '44');
  assert.equal(answer('base:hex #FFFFFFFFFFFFFFFF', 'dec'), '-1');
  const cycling = press('nextWord');
  assert.equal(cycling.view().word, 'dword');
  assert.equal(press('nextWord nextWord nextWord', cycling).view().word, 'qword');
});

test('programmer: the operator can change after the word size did', () => {
  assert.equal(answer('300 + word:byte * 2 ='), '88', '44 × 2');
  assert.equal(answer('( 5 or word:dword and 3 ) ='), '1');
});

test('programmer: logic, shifts, rotation, and bits', () => {
  assert.equal(answer('12 and 10 ='), '8');
  assert.equal(answer('12 or 10 ='), '14');
  assert.equal(answer('12 xor 10 ='), '6');
  assert.equal(answer('word:byte 12 nand 10 =', 'hex'), 'F7');
  assert.equal(answer('word:byte 12 nor 10 =', 'hex'), 'F1');
  assert.equal(answer('0 not'), '-1');
  assert.equal(answer('1 << 4 ='), '16');
  assert.equal(answer('word:byte 128 neg'), '-12', 'the third digit does not fit');
  assert.equal(answer('word:byte 100 neg >> 2 ='), '-25', 'arithmetic shift keeps the sign');
  assert.equal(answer('word:byte shift:logical 1 neg >> 4 ='), '15');
  assert.equal(answer('1 << 64 ='), 'undefined');
  assert.equal(answer('word:byte base:bin shift:rotate 10000001 <<'), '11');
  assert.equal(answer('word:byte base:bin shift:rotate 11 >>'), '10000001');
  const carried = press('word:byte base:bin shift:carry 10000000 <<');
  assert.equal(shown(carried), '0', 'the top bit moves into the carry');
  assert.equal(shown(press('<<', carried)), '1', 'and comes back at the bottom');
  const bits = createProgrammerCalculator();
  bits.toggleBit(0);
  bits.toggleBit(5);
  assert.equal(shown(bits), '33');
  bits.toggleBit(99);
  assert.equal(shown(bits), '33');
});

test('programmer: errors, memory, and pasting', () => {
  assert.equal(answer('5 / 0 ='), 'divideByZero');
  assert.equal(answer('0 mod 0 ='), 'undefined');
  assert.equal(shown(press('7', press('5 / 0 ='))), '7');
  const memory = press('200 memoryStore clear 100 memoryAdd word:byte memoryRecall');
  assert.equal(shown(memory), '44', 'memory follows the word size');
  const pasting = press('base:hex');
  assert.equal(pasting.paste('0x1F'), true);
  assert.equal(shown(pasting, 'dec'), '31');
  assert.equal(pasting.paste('xyz'), false);
  const small = press('word:byte');
  assert.equal(small.paste('-128'), true);
  assert.equal(small.paste('128'), false);
});

test('dates: differences count years, months, weeks, then days', () => {
  assert.deepEqual(difference('2026-01-01', '2026-01-01'), { years: 0, months: 0, weeks: 0, days: 0, total: 0 });
  assert.deepEqual(difference('2026-01-01', '2027-03-18'), { years: 1, months: 2, weeks: 2, days: 3, total: 441 });
  assert.deepEqual(difference('2027-03-18', '2026-01-01'), difference('2026-01-01', '2027-03-18'), 'the order does not matter');
  assert.deepEqual(difference('2026-01-31', '2026-02-28'), { years: 0, months: 1, weeks: 0, days: 0, total: 28 });
  assert.deepEqual(difference('2024-02-29', '2025-02-28'), { years: 1, months: 0, weeks: 0, days: 0, total: 365 });
  assert.equal(difference('1601-01-01', '9999-12-31').years, 8398);
  assert.equal(difference('2026-02-30', '2026-03-01'), null);
});

test('dates: adding and subtracting', () => {
  assert.equal(shift('2026-01-31', { months: 1 }), '2026-02-28');
  assert.equal(shift('2024-02-29', { years: 1 }), '2025-02-28');
  assert.equal(shift('2026-01-30', { months: 1, days: 1 }), '2026-03-01', 'months first when adding');
  assert.equal(shift('2026-03-01', { months: 1, days: 1 }, { subtract: true }), '2026-01-28', 'days first when subtracting');
  assert.equal(shift('2026-01-01', { years: 999, months: 999, days: 999 }), '3110-12-26');
  assert.equal(shift('1601-01-01', { days: 1 }, { subtract: true }), null);
  assert.equal(shift('9999-12-31', { days: 1 }), null);
  assert.equal(parseDay('1600-12-31'), null);
});

const unitView = (converter) => {
  const view = converter.view();
  return [view.from.unit.id, view.from.text, view.to.unit.id, view.to.text];
};

test('converter: every unit has both names and converts to every other', () => {
  assert.deepEqual(CATEGORIES.map((category) => category.id), ['volume', 'length', 'weight', 'temperature', 'energy', 'area', 'speed', 'time', 'power', 'data', 'pressure', 'angle']);
  for (const category of CATEGORIES) {
    assert.ok(category.names.de && category.names.en, category.id);
    assert.equal(new Set(category.units.map((unit) => unit.id)).size, category.units.length, `${category.id} ids`);
    const converter = createConverter({ category: category.id });
    converter.digit('7');
    for (const from of category.units) {
      assert.ok(from.names.de && from.names.en && from.short.de && from.short.en, from.id);
      if (category.id !== 'temperature') assert.ok(from.factor > 0, from.id);
      for (const to of category.units) {
        converter.setUnit('from', from.id);
        converter.setUnit('to', to.id);
        assert.match(converter.view().to.text, /^-?\d+(\.\d+)?(e[+-]\d+)?$/, `${from.id} to ${to.id}`);
      }
    }
  }
});

test('converter: known values and the rounding of the original', () => {
  const length = createConverter({ category: 'length' });
  length.setUnit('from', 'mile');
  length.setUnit('to', 'kilometer');
  length.digit('1');
  assert.deepEqual(unitView(length), ['mile', '1', 'kilometer', '1.609344']);
  length.digit('0');
  length.digit('0');
  assert.equal(length.view().to.text, '160.9344');
  const heat = createConverter({ category: 'temperature' });
  heat.setUnit('from', 'degrees-celsius');
  heat.setUnit('to', 'degrees-fahrenheit');
  assert.equal(heat.view().to.text, '32');
  for (const figure of '100') heat.digit(figure);
  assert.equal(heat.view().to.text, '212');
  heat.negate();
  assert.equal(heat.view().to.text, '-148');
  heat.setUnit('to', 'kelvin');
  assert.equal(heat.view().to.text, '173.15');
  assert.equal(formatResult(1 / 3, '1'), '0.333333');
  assert.equal(formatResult(123456789.123, '1'), '123456789');
  assert.equal(formatResult(1e20, '1'), '1e+20');
  assert.equal(formatResult(0.0000001234, '1'), '0.0000001234');
});

test('converter: typing into either side, extra results, and regions', () => {
  const time = createConverter({ category: 'time' });
  time.setUnit('from', 'hour');
  time.setUnit('to', 'minute');
  time.digit('2');
  assert.equal(time.view().to.text, '120');
  time.activate('to');
  assert.equal(time.view().to.text, '120');
  time.digit('9');
  time.digit('0');
  assert.deepEqual(unitView(time), ['hour', '1.5', 'minute', '90']);
  assert.ok(time.view().extras.length > 0 && time.view().extras.length <= 3);
  time.clearEntry();
  assert.deepEqual(unitView(time), ['hour', '0', 'minute', '0']);
  const length = createConverter({ category: 'length' });
  length.digit('5');
  assert.ok(length.view().extras.some((item) => item.unit.whimsical), 'one comparison for fun');
  length.negate();
  assert.equal(length.view().from.text, '5', 'lengths are never negative');
  assert.equal(length.paste('-2'), false);
  const metric = createConverter({ category: 'weight' }).view();
  const american = createConverter({ category: 'weight', region: 'us' }).view();
  assert.equal(metric.to.unit.id, 'kilogram', 'as in the original: pounds into kilograms');
  assert.equal(american.to.unit.id, 'pound');
});

const f = (source, x, values) => compileEquation(source).evaluate(x, values);
const close = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, `${message ?? ''} ${actual} is not ${expected}`);

test('graphing: equations are read like on paper', () => {
  close(f('y = 2x + 1', 3), 7);
  close(f('2x^2 - 3(x + 1)', 2), -1);
  close(f('-x^2', 3), -9);
  close(f('2^3^2', 0), 512);
  close(f('sin(pi/2) + cos 0', 0), 2);
  close(f('sin^2(x) + cos^2(x)', 1.234), 1);
  close(f('|x - 5| + √9', 2), 6);
  close(f('||x| - 5|', -2), 3);
  close(f('x^(1/3)', -8), -2);
  close(f('f(x) = 3,5x', 2), 7);
  close(f('x² + 4!', 3), 33);
  close(f('ax + b', 2, { a: 3, b: 1 }), 7);
  assert.deepEqual(compileEquation('y = m x + t').parameters, ['m', 't']);
  assert.equal(compileEquation('x = y^2').axis, 'x');
  close(f('x = y^2', 3), 9);
  assert.ok(Number.isNaN(f('sqrt(x)', -1)));
});

test('graphing: wrong input is refused, never run', () => {
  const code = (source) => {
    try {
      compileEquation(source);
    } catch (error) {
      assert.ok(error instanceof EquationError, String(error));
      return error.code;
    }
    return 'accepted';
  };
  assert.equal(code(''), 'empty');
  assert.equal(code('2 +'), 'syntax');
  assert.equal(code(')'), 'syntax');
  assert.equal(code('x; alert(1)'), 'name');
  assert.equal(code('x; 1'), 'syntax');
  assert.equal(code('alert(1)'), 'name');
  assert.equal(code('sen x'), 'name', 'a typing mistake is not a product');
  for (const fine of ['2pix', 'ax + b', 'a*b*x', 'asinx', 'xsin x', 'mx', 'e^x', '2ex']) assert.equal(code(fine), 'accepted', fine);
  assert.equal(code('y = x = 2'), 'form');
  assert.equal(code('z = x'), 'form');
  assert.equal(code('y = y + 1'), 'form');
  assert.equal(code('('.repeat(100) + 'x'), 'long');
  assert.equal(code('x+'.repeat(300) + 'x'), 'long');
  assert.equal(code('constructor'), 'name', 'words of the language mean nothing here');
  assert.equal(code('__proto__'), 'name');
});

test('graphing: curves break at poles but not at steep parts', () => {
  assert.equal(sample(compileEquation('1/x').evaluate, -10, 10, 400, [-10, 10]).length, 2);
  assert.equal(sample(compileEquation('tan x').evaluate, -4.7, 4.7, 800, [-10, 10]).length, 3);
  assert.equal(sample(compileEquation('x^3 * 100').evaluate, -5, 5, 100, [-10, 10]).length, 1);
  assert.equal(sample(compileEquation('sqrt x').evaluate, -5, 5, 100, [-10, 10]).length, 1);
});

test('graphing: zeros, lows, highs, and the value at zero', () => {
  const parabola = analyze(compileEquation('x^2 - 4').evaluate, -10, 10);
  assert.deepEqual(parabola.zeros.map((point) => point.x), [-2, 2]);
  assert.deepEqual(parabola.minima, [{ x: 0, y: -4 }]);
  assert.equal(parabola.yIntercept, -4);
  assert.deepEqual(analyze(compileEquation('(x-1)^2').evaluate, -10, 10).zeros.map((point) => point.x), [1], 'touching counts');
  const wave = analyze(compileEquation('sin x').evaluate, -4, 4);
  assert.equal(wave.zeros.length, 3);
  assert.equal(wave.maxima.length, 1);
  close(Number(wave.maxima[0].y.toFixed(9)), 1);
  assert.equal(analyze(compileEquation('1/x').evaluate, -10, 10).zeros.length, 0, 'a pole is no zero');
  assert.deepEqual([gridStep(20), gridStep(7), gridStep(0.03)], [2, 1, 0.005]);
});
