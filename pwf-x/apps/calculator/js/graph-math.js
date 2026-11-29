/**
 * The graphing engine of the PWF Calculator, written for PWF: it reads an
 * equation with its own parser (typed text never runs as code), evaluates it
 * with floating-point numbers, samples curves, and finds their special points.
 */

export class EquationError extends Error {
  /** @param {'empty'|'syntax'|'name'|'form'|'long'} code */
  constructor(code, at = '') {
    super(`${code} ${at}`.trim());
    this.code = code;
    this.at = at;
  }
}

const FUNCTIONS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  sec: (x) => 1 / Math.cos(x), csc: (x) => 1 / Math.sin(x), cot: (x) => Math.cos(x) / Math.sin(x),
  asin: Math.asin, acos: Math.acos, atan: Math.atan, arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh,
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, exp: Math.exp, ln: Math.log, log: Math.log10,
  floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign
};
const CONSTANTS = { pi: Math.PI, 'π': Math.PI, e: Math.E, tau: 2 * Math.PI };
const NAMES = [...Object.keys(FUNCTIONS), ...Object.keys(CONSTANTS)].sort((a, b) => b.length - a.length);
const SYMBOLS = { '−': '-', '×': '*', '·': '*', '÷': '/', '²': '^2', '³': '^3', '√': 'sqrt' };
const MAX_LENGTH = 300;
const MAX_DEPTH = 60;

/**
 * A word such as "sen" is a typing mistake, not s × e × n. Short products such
 * as "ax" or "2pix" stay allowed.
 */
function checkWords(text) {
  for (const [word] of text.toLowerCase().matchAll(/[a-z]{3,}/g)) {
    let rest = word;
    let loose = 0;
    let unknown = 0;
    while (rest) {
      const name = NAMES.find((candidate) => rest.startsWith(candidate));
      if (name && name !== 'e') {
        rest = rest.slice(name.length);
        continue;
      }
      if (!'xy'.includes(rest[0])) loose += 1;
      if (!'xye'.includes(rest[0])) unknown += 1;
      rest = rest.slice(1);
    }
    if (unknown && loose > 1) throw new EquationError('name', word);
  }
}

function tokenize(source) {
  const text = [...source].map((character) => SYMBOLS[character] ?? character).join('');
  checkWords(text);
  const tokens = [];
  let index = 0;
  while (index < text.length) {
    const rest = text.slice(index);
    const space = /^\s+/.exec(rest);
    if (space) { index += space[0].length; continue; }
    // "." or "," as decimal separator; arguments are never lists here.
    const number = /^(\d+([.,]\d*)?|[.,]\d+)/.exec(rest);
    if (number) {
      tokens.push({ type: 'number', value: Number(number[0].replace(',', '.')) });
      index += number[0].length;
      continue;
    }
    const name = NAMES.find((candidate) => rest.toLowerCase().startsWith(candidate));
    if (name) {
      tokens.push({ type: Object.hasOwn(FUNCTIONS, name) ? 'function' : 'constant', value: name });
      index += name.length;
      continue;
    }
    if (/^[a-z]/i.test(rest)) {
      // Each other letter is a variable of its own, so "ax" is a times x.
      tokens.push({ type: 'variable', value: rest[0].toLowerCase() });
      index += 1;
      continue;
    }
    if ('+-*/^()|!='.includes(rest[0])) {
      tokens.push({ type: rest[0] });
      index += 1;
      continue;
    }
    throw new EquationError('syntax', rest[0]);
  }
  return tokens;
}

function factorial(value) {
  if (value < 0 || !Number.isInteger(value) || value > 170) return Number.NaN;
  let product = 1;
  for (let k = 2; k <= value; k += 1) product *= k;
  return product;
}

/** A real power; negative numbers have odd roots, such as x^(1/3). */
function raise(base, exponent) {
  if (base >= 0 || Number.isInteger(exponent)) return base ** exponent;
  for (let denominator = 3; denominator <= 15; denominator += 2) {
    const numerator = exponent * denominator;
    if (Math.abs(numerator - Math.round(numerator)) < 1e-9) {
      return (Math.round(numerator) % 2 ? -1 : 1) * (-base) ** exponent;
    }
  }
  return Number.NaN;
}

/** @returns {(scope: Record<string, number>) => number} */
function parse(tokens, variables) {
  let position = 0;
  let depth = 0;
  let bars = 0;
  const peek = () => tokens[position];
  const take = (type) => (peek()?.type === type ? tokens[position++] : null);
  const expect = (type) => {
    if (!take(type)) throw new EquationError('syntax', type);
  };
  const startsOperand = (token) => token && (['number', 'constant', 'variable', 'function', '('].includes(token.type) || (token.type === '|' && bars === 0));

  function sum() {
    depth += 1;
    if (depth > MAX_DEPTH) throw new EquationError('long');
    let left = product();
    for (let token = take('+') || take('-'); token; token = take('+') || take('-')) {
      const a = left;
      const b = product();
      left = token.type === '+' ? (s) => a(s) + b(s) : (s) => a(s) - b(s);
    }
    depth -= 1;
    return left;
  }

  function product() {
    let left = signed();
    for (;;) {
      const token = take('*') || take('/');
      // "2x" and "3(x+1)" multiply without a sign.
      if (!token && !startsOperand(peek())) return left;
      const a = left;
      const b = signed();
      left = token?.type === '/' ? (s) => a(s) / b(s) : (s) => a(s) * b(s);
    }
  }

  function signed() {
    if (take('-')) {
      const value = signed();
      return (s) => -value(s);
    }
    if (take('+')) return signed();
    return powered();
  }

  function powered() {
    let base = operand();
    while (take('!')) {
      const value = base;
      base = (s) => factorial(value(s));
    }
    // Powers bind to the right: 2^3^2 is 2^9, as written on paper.
    if (!take('^')) return base;
    const exponent = signed();
    const value = base;
    return (s) => raise(value(s), exponent(s));
  }

  function operand() {
    const token = peek();
    if (!token) throw new EquationError('syntax', 'end');
    position += 1;
    if (token.type === 'number') return () => token.value;
    if (token.type === 'constant') return () => CONSTANTS[token.value];
    if (token.type === 'variable') {
      variables.add(token.value);
      return (s) => s[token.value] ?? Number.NaN;
    }
    if (token.type === 'function') {
      const work = FUNCTIONS[token.value];
      // sin^2(x) is the square of the sine.
      let exponent = null;
      if (take('^')) exponent = operand();
      const inner = peek()?.type === '(' ? operand() : signed();
      return exponent ? (s) => raise(work(inner(s)), exponent(s)) : (s) => work(inner(s));
    }
    if (token.type === '(') {
      const inner = sum();
      // A missing ")" at the very end is forgiven.
      if (peek()) expect(')');
      return inner;
    }
    if (token.type === '|') {
      bars += 1;
      const inner = sum();
      bars -= 1;
      expect('|');
      return (s) => Math.abs(inner(s));
    }
    throw new EquationError('syntax', token.type);
  }

  const result = sum();
  if (position < tokens.length) throw new EquationError('syntax', tokens[position].type);
  return result;
}

/**
 * Read "y = …", "x = …", or an expression in x.
 * @returns {{ axis: 'x'|'y', parameters: string[], evaluate: (input: number, values?: Record<string, number>) => number }}
 *   axis is what the equation is solved for: "y" for y = f(x).
 */
export function compileEquation(source) {
  const text = String(source ?? '').trim();
  if (!text) throw new EquationError('empty');
  if (text.length > MAX_LENGTH) throw new EquationError('long');
  const tokens = tokenize(text);
  let axis = 'y';
  let body = tokens;
  const equals = tokens.findIndex((token) => token.type === '=');
  if (equals >= 0) {
    const left = tokens.slice(0, equals);
    body = tokens.slice(equals + 1);
    if (body.some((token) => token.type === '=')) throw new EquationError('form');
    const isName = (list, name) => list.length === 1 && list[0].type === 'variable' && list[0].value === name;
    // f(x) = … is written like y = …
    const isFunctionOfX = left.map((token) => token.value ?? token.type).join('') === 'f(x)';
    if (isName(left, 'x')) axis = 'x';
    else if (!isName(left, 'y') && !isFunctionOfX) throw new EquationError('form');
  }
  const variables = new Set();
  const run = parse(body, variables);
  const input = axis === 'y' ? 'x' : 'y';
  if (variables.has(axis)) throw new EquationError('form');
  const parameters = [...variables].filter((name) => name !== input).sort();
  return {
    axis,
    parameters,
    evaluate: (value, values = {}) => run({ ...values, [input]: value })
  };
}

/**
 * Points of a curve for drawing, split where it jumps, such as at the poles of
 * the tangent. range is the visible span of the result axis.
 * @returns {Array<Array<[number, number]>>}
 */
export function sample(f, from, to, count, range) {
  const segments = [];
  let segment = [];
  const end = () => {
    if (segment.length > 1) segments.push(segment);
    segment = [];
  };
  const step = (to - from) / count;
  const height = Math.abs(range[1] - range[0]);
  let previous = null;
  for (let i = 0; i <= count; i += 1) {
    const x = from + i * step;
    const y = f(x);
    if (!Number.isFinite(y)) {
      end();
      previous = null;
      continue;
    }
    if (previous && Math.abs(y - previous[1]) > height) {
      // A real steep part has its middle value between its ends; a pole does not.
      const middle = f((x + previous[0]) / 2);
      const [low, high] = y < previous[1] ? [y, previous[1]] : [previous[1], y];
      const quarter = (high - low) / 4;
      if (!(middle > low + quarter && middle < high - quarter)) end();
    }
    segment.push([x, y]);
    previous = [x, y];
  }
  end();
  return segments;
}

function bisect(f, a, b) {
  let low = a;
  let high = b;
  let valueLow = f(low);
  for (let i = 0; i < 80; i += 1) {
    const middle = (low + high) / 2;
    const value = f(middle);
    if (value === 0) return middle;
    if ((value < 0) === (valueLow < 0)) {
      low = middle;
      valueLow = value;
    } else high = middle;
  }
  return (low + high) / 2;
}

function minimize(f, a, b) {
  const ratio = (Math.sqrt(5) - 1) / 2;
  let low = a;
  let high = b;
  for (let i = 0; i < 100; i += 1) {
    const first = high - ratio * (high - low);
    const second = low + ratio * (high - low);
    if (f(first) < f(second)) high = second;
    else low = first;
  }
  return (low + high) / 2;
}

const tidy = (value) => {
  const rounded = Number(value.toPrecision(10));
  return Math.abs(rounded) < 1e-9 ? 0 : rounded;
};

/**
 * Zeros, the value at 0, and local lows and highs between from and to. They are
 * found numerically, so very close pairs may be missed.
 */
export function analyze(f, from, to, { steps = 800, limit = 12 } = {}) {
  const width = (to - from) / steps;
  const zeros = [];
  const minima = [];
  const maxima = [];
  const add = (list, x, y) => {
    if (list.length < limit && !list.some((item) => Math.abs(item.x - tidy(x)) < width / 2)) list.push({ x: tidy(x), y: tidy(y) });
  };
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    // Land exactly on whole fractions such as 0, so zeros there are exact.
    const x = tidy(from + i * width);
    return [x, f(x)];
  });
  for (let i = 0; i < steps; i += 1) {
    const [x, y] = points[i];
    const [next, value] = points[i + 1];
    if (y === 0) add(zeros, x, 0);
    else if (Number.isFinite(y) && Number.isFinite(value) && y * value < 0) {
      const at = bisect(f, x, next);
      // A pole also changes the sign, but the value there is not near zero.
      if (Math.abs(f(at)) <= Math.min(Math.abs(y), Math.abs(value))) add(zeros, at, 0);
    }
  }
  if (points[steps][1] === 0) add(zeros, points[steps][0], 0);
  for (let i = 1; i < steps; i += 1) {
    const [before, here, after] = [points[i - 1][1], points[i][1], points[i + 1][1]];
    if (![before, here, after].every(Number.isFinite)) continue;
    const low = here < before && here < after;
    const high = here > before && here > after;
    if (!low && !high) continue;
    const at = minimize(low ? f : (x) => -f(x), points[i - 1][0], points[i + 1][0]);
    const found = f(at);
    add(low ? minima : maxima, Math.abs(at) < 1e-6 ? 0 : at, found);
    // A curve that only touches the axis has a zero without a sign change.
    if (Math.abs(found) < 1e-10) add(zeros, Math.abs(at) < 1e-6 ? 0 : at, 0);
  }
  const start = f(0);
  zeros.sort((a, b) => a.x - b.x);
  return { zeros, minima, maxima, yIntercept: Number.isFinite(start) ? tidy(start) : null };
}

/** A spacing of 1, 2, or 5 times a power of ten for about that many grid lines. */
export function gridStep(span, lines = 10) {
  const raw = span / lines;
  const power = 10 ** Math.floor(Math.log10(raw));
  const factor = [1, 2, 5, 10].find((candidate) => candidate * power >= raw);
  return factor * power;
}
