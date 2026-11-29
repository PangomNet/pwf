/**
 * Exact fractions on BigInt, so that 0.1 + 0.2 is 0.3 and 1 / 3 * 3 is 1.
 * Only square roots, and numbers that grow past a size limit, are approximated.
 * Such values carry exact: false.
 */

/** Significant digits kept when a value has to be approximated. */
const PRECISION = 50;
/** Fractions with longer parts are approximated, so calculating stays fast. */
const MAX_DIGITS = 1000;
/** Results of this size or beyond (or this close to zero) are an overflow. */
export const MAX_EXPONENT = 10000;
/** A difference this much smaller than its inexact operands is rounding noise. */
const NOISE = 10n ** 40n;

export class CalcError extends Error {
  /** @param {'divideByZero'|'undefined'|'invalidInput'|'overflow'} code */
  constructor(code) {
    super(code);
    this.name = 'CalcError';
    this.code = code;
  }
}

const abs = (value) => (value < 0n ? -value : value);
const pow10 = (exponent) => 10n ** BigInt(exponent);
const lengthOf = (value) => abs(value).toString().length;

function gcd(a, b) {
  let x = abs(a);
  let y = abs(b);
  while (y) [x, y] = [y, x % y];
  return x;
}

/** The decimal exponent of |n / d|: 0 for 1 to 9, -1 for 0.1 to 0.9. n is not 0. */
function exponentOf(n, d) {
  const guess = lengthOf(n) - lengthOf(d);
  const reaches = guess >= 0 ? abs(n) >= d * pow10(guess) : abs(n) * pow10(-guess) >= d;
  return reaches ? guess : guess - 1;
}

/**
 * Round to significant digits, halves away from zero.
 * @returns {{ negative: boolean, digits: string, exponent: number }} digits
 *   without trailing zeros; the value is d[0].d[1…] × 10^exponent.
 */
export function toDigits(value, precision = 16) {
  if (value.n === 0n) return { negative: false, digits: '0', exponent: 0 };
  let exponent = exponentOf(value.n, value.d);
  const shift = precision - 1 - exponent;
  const numerator = shift >= 0 ? abs(value.n) * pow10(shift) : abs(value.n);
  const denominator = shift >= 0 ? value.d : value.d * pow10(-shift);
  let scaled = (2n * numerator + denominator) / (2n * denominator);
  if (scaled >= pow10(precision)) {
    scaled /= 10n;
    exponent += 1;
  }
  return { negative: value.n < 0n, digits: scaled.toString().replace(/0+$/, ''), exponent };
}

function build(n, d, exact) {
  return Object.freeze({ n, d, exact });
}

function make(n, d = 1n, exact = true) {
  if (d === 0n) throw new CalcError(n === 0n ? 'undefined' : 'divideByZero');
  if (n === 0n) return build(0n, 1n, exact);
  const divisor = gcd(n, d) * (d < 0n ? -1n : 1n);
  const top = n / divisor;
  const bottom = d / divisor;
  const exponent = exponentOf(top, bottom);
  if (exponent >= MAX_EXPONENT || exponent < -MAX_EXPONENT) throw new CalcError('overflow');
  if (lengthOf(top) <= MAX_DIGITS && lengthOf(bottom) <= MAX_DIGITS) return build(top, bottom, exact);
  const rounded = toDigits({ n: top, d: bottom }, PRECISION);
  const mantissa = BigInt(rounded.digits) * (rounded.negative ? -1n : 1n);
  const scale = rounded.exponent - (rounded.digits.length - 1);
  // Large integers keep their size, so the limit is only about their parts.
  return scale >= 0 ? build(mantissa * pow10(scale), 1n, false) : build(mantissa, pow10(-scale), false);
}

export const ZERO = build(0n, 1n, true);
export const ONE = build(1n, 1n, true);
export const HUNDRED = build(100n, 1n, true);

/** Read a number written with "." as decimal separator, such as "-12.5e+3". */
export function parse(text) {
  const match = /^([+-])?(\d+)(?:\.(\d*))?(?:e([+-]?\d{1,6}))?$/i.exec(String(text).trim());
  if (!match) throw new CalcError('invalidInput');
  const [, sign, whole, fraction = '', power = '0'] = match;
  const scale = Number(power) - fraction.length;
  if (Math.abs(scale) > 2 * MAX_EXPONENT) throw new CalcError('overflow');
  const mantissa = BigInt(whole + fraction) * (sign === '-' ? -1n : 1n);
  return scale >= 0 ? make(mantissa * pow10(scale)) : make(mantissa, pow10(-scale));
}

function sum(a, b) {
  const exact = a.exact && b.exact;
  const result = make(a.n * b.d + b.n * a.d, a.d * b.d, exact);
  if (!exact && result.n !== 0n) {
    const larger = abs(a.n * b.d) > abs(b.n * a.d) ? abs(a.n * b.d) : abs(b.n * a.d);
    // |result| < larger operand × 1e-40: what is left is only the approximation.
    if (abs(result.n) * a.d * b.d * NOISE < larger * result.d) return build(0n, 1n, false);
  }
  return result;
}

export const negate = (a) => build(-a.n, a.d, a.exact);
export const add = (a, b) => sum(a, b);
export const subtract = (a, b) => sum(a, negate(b));
export const multiply = (a, b) => make(a.n * b.n, a.d * b.d, a.exact && b.exact);
export function divide(a, b) {
  if (b.n === 0n) throw new CalcError(a.n === 0n ? 'undefined' : 'divideByZero');
  return make(a.n * b.d, a.d * b.n, a.exact && b.exact);
}

/** The integer square root, rounded down. */
function integerRoot(value) {
  if (value < 2n) return value;
  let low = 1n << BigInt(Math.ceil(value.toString(2).length / 2));
  let next = (low + value / low) >> 1n;
  while (next < low) {
    low = next;
    next = (low + value / low) >> 1n;
  }
  return low;
}

export function squareRoot(a) {
  if (a.n < 0n) throw new CalcError('invalidInput');
  const top = integerRoot(a.n);
  const bottom = integerRoot(a.d);
  if (top * top === a.n && bottom * bottom === a.d) return make(top, bottom, a.exact);
  // sqrt(n / d) = sqrt(n × d) / d, scaled to keep PRECISION digits.
  const product = a.n * a.d;
  const shift = Math.max(0, PRECISION - Math.floor(lengthOf(product) / 2));
  return make(integerRoot(product * pow10(2 * shift)), a.d * pow10(shift), false);
}

/** A reduced fraction from two integers. */
export const fraction = (n, d = 1n) => make(n, d);
/** A computed value, given as a fixed-point integer with so many places. */
export const approximate = (number, places) => (places >= 0
  ? make(number, pow10(places), false)
  : make(number * pow10(-places), 1n, false));
