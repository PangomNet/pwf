/**
 * The functions of the scientific mode. They work on fixed-point BigInt numbers
 * with 70 places and hand back values that are good for at least 45 digits; the
 * display shows 32. Values that come out even stay exact fractions.
 */
import { CalcError, MAX_EXPONENT, ONE, ZERO, add, approximate, divide, fraction, multiply, negate, squareRoot, subtract, toDigits } from './rational.js';

const PLACES = 70;
const UNIT = 10n ** BigInt(PLACES);
/** Like the original, trigonometry gives up on very large angles. */
const TRIG_LIMIT = 10n ** 15n;
/** The largest number whose factorial stays below the overflow limit. */
const FACTORIAL_LIMIT = 3248n;

const abs = (value) => (value < 0n ? -value : value);
const times = (a, b) => (a * b) / UNIT;
const over = (a, b) => (a * UNIT) / b;
const whole = (n) => BigInt(n) * UNIT;
const fixed = (value) => (value.n * UNIT) / value.d;
const result = (number, exponent = 0) => approximate(number, PLACES - exponent);

export const isInteger = (value) => value.d === 1n;
export const absolute = (value) => (value.n < 0n ? negate(value) : value);
/** Toward zero, as the original's Integer(). */
export const truncate = (value) => fraction(value.n / value.d, 1n);
export const floor = (value) => (value.n < 0n && !isInteger(value) ? subtract(truncate(value), ONE) : truncate(value));
export const ceiling = (value) => (value.n > 0n && !isInteger(value) ? add(truncate(value), ONE) : truncate(value));

function rootOf(number) {
  if (number === 0n) return 0n;
  const square = number * UNIT;
  let low = 1n << BigInt(Math.ceil(square.toString(2).length / 2));
  let next = (low + square / low) >> 1n;
  while (next < low) {
    low = next;
    next = (low + square / low) >> 1n;
  }
  return low;
}

/** atanh(t) = t + t³/3 + t⁵/5 + …, for small |t|. */
function inverseHyperbolicTangent(t) {
  const square = times(t, t);
  let term = t;
  let sum = 0n;
  for (let k = 1n; term !== 0n; k += 2n) {
    sum += term / k;
    term = times(term, square);
  }
  return sum;
}

/** ln of a fixed-point number between 0.1 and 100, by taking roots first. */
function smallLogarithm(number) {
  let reduced = number;
  for (let i = 0; i < 6; i += 1) reduced = rootOf(reduced);
  return 128n * inverseHyperbolicTangent(over(reduced - UNIT, reduced + UNIT));
}

let cachedLn10;
const ln10 = () => (cachedLn10 ??= smallLogarithm(whole(10)));

/** atan(1/x) for Machin's formula for π. */
function inverseTangentOfReciprocal(x) {
  let term = UNIT / x;
  let sum = 0n;
  for (let k = 1n, sign = 1n; term !== 0n; k += 2n, sign = -sign) {
    sum += sign * (term / k);
    term /= x * x;
  }
  return sum;
}

let cachedPi;
const piFixed = () => (cachedPi ??= 16n * inverseTangentOfReciprocal(5n) - 4n * inverseTangentOfReciprocal(239n));

/** @returns {{ mantissa: bigint, exponent: number }} e^x = mantissa × 10^exponent */
function exponentialParts(x) {
  const exponent = x / ln10();
  if (abs(exponent) > BigInt(MAX_EXPONENT) + 1n) throw new CalcError('overflow');
  // What is left is below ln 10; halving it makes the series short.
  const rest = (x - exponent * ln10()) / 256n;
  let term = UNIT;
  let sum = UNIT;
  for (let k = 1n; term !== 0n; k += 1n) {
    term = times(term, rest) / k;
    sum += term;
  }
  for (let i = 0; i < 8; i += 1) sum = times(sum, sum);
  return { mantissa: sum, exponent: Number(exponent) };
}

export function exponential(value) {
  // Anything this large overflows; this also keeps the fixed-point numbers small.
  if (absolute(value).n / value.d > 100000n) throw new CalcError('overflow');
  const { mantissa, exponent } = exponentialParts(fixed(value));
  return result(mantissa, exponent);
}

/** ln of a positive fraction of any size, as a fixed-point number. */
function logarithmFixed(value) {
  if (value.n <= 0n) throw new CalcError('invalidInput');
  const { exponent } = toDigits(value, 1);
  const shift = BigInt(Math.abs(exponent));
  const mantissa = exponent >= 0 ? (value.n * UNIT) / (value.d * 10n ** shift) : (value.n * 10n ** shift * UNIT) / value.d;
  return smallLogarithm(mantissa) + BigInt(exponent) * ln10();
}

export const naturalLogarithm = (value) => result(logarithmFixed(value));
export const logarithm10 = (value) => {
  const found = result(over(logarithmFixed(value), ln10()));
  // Powers of ten have an exact logarithm.
  const rounded = fraction((found.n * 2n + found.d) / (found.d * 2n), 1n);
  return rounded.n >= 0n && rounded.n < 10001n && value.d === 1n && value.n === 10n ** rounded.n ? rounded : found;
};
export const logarithmBase = (value, base) => divide(naturalLogarithm(value), naturalLogarithm(base));

function integerPower(base, exponent) {
  const count = abs(exponent);
  // Refuse before computing something that could only overflow.
  if (base.n !== 0n) {
    const digits = Math.abs(toDigits(base, 1).exponent);
    if (BigInt(digits) * count > BigInt(MAX_EXPONENT) + 1n) throw new CalcError('overflow');
  }
  let answer = ONE;
  let factor = base;
  for (let rest = count; rest > 0n; rest >>= 1n) {
    if (rest & 1n) answer = multiply(answer, factor);
    if (rest > 1n) factor = multiply(factor, factor);
  }
  return exponent < 0n ? divide(ONE, answer) : answer;
}

export function power(base, exponent) {
  if (isInteger(exponent) && abs(exponent.n) <= 1000000n) return integerPower(base, exponent.n);
  if (base.n === 0n) {
    if (exponent.n < 0n) throw new CalcError('divideByZero');
    return ZERO;
  }
  if (base.n < 0n) {
    // A negative base only has a real power for fractions with an odd denominator.
    if (exponent.d % 2n === 0n) throw new CalcError('invalidInput');
    const positive = power(negate(base), exponent);
    return exponent.n % 2n === 0n ? positive : negate(positive);
  }
  if (exponent.n === 1n && exponent.d === 2n) return squareRoot(base);
  const { mantissa, exponent: shift } = exponentialParts(times(logarithmFixed(base), fixed(exponent)));
  return result(mantissa, shift);
}

export function root(value, degree) {
  if (degree.n === 0n) throw new CalcError('invalidInput');
  if (degree.n === 2n && degree.d === 1n) return squareRoot(value);
  const found = power(value, divide(ONE, degree));
  if (found.exact || !isInteger(degree) || abs(degree.n) > 64n) return found;
  // Whole answers, such as the cube root of 27, stay exact.
  const rounded = fraction((found.n * 2n + found.d) / (found.d * 2n), 1n);
  const near = value.n < 0n ? negate(absolute(rounded)) : rounded;
  const check = integerPower(near, degree.n);
  return check.n * value.d === value.n * check.d ? near : found;
}

export const pi = () => result(piFixed());
export const euler = () => exponential(ONE);

const HALF_TURNS = { deg: 180n, grad: 200n };

/** Sine and cosine of a fixed-point angle in radians between -π and π. */
function waves(angle) {
  const square = times(angle, angle);
  let sine = 0n;
  let cosine = 0n;
  let term = UNIT;
  for (let k = 0n; term !== 0n; k += 1n) {
    if (k % 2n === 0n) cosine += k % 4n === 0n ? term : -term;
    else sine += k % 4n === 1n ? term : -term;
    term = times(term, angle) / (k + 1n);
    if (k > 400n) break;
  }
  return { sine, cosine, square };
}

/** @returns {{ sine: object, cosine: object }} with exact values at quarter turns */
function circle(value, unit) {
  if (abs(value.n) / value.d >= TRIG_LIMIT) throw new CalcError('invalidInput');
  let angle;
  if (unit === 'rad') {
    const turn = 2n * piFixed();
    angle = fixed(value) % turn;
  } else {
    const half = HALF_TURNS[unit];
    // Whole turns come off exactly, so sin(180°) is 0 and not almost 0.
    const turn = 2n * half * value.d;
    const rest = fraction(((value.n % turn) + turn) % turn, value.d);
    const quarters = divide(rest, fraction(half / 2n, 1n));
    if (isInteger(quarters)) {
      const q = Number(quarters.n);
      const exact = (n) => fraction(BigInt(n), 1n);
      return { sine: exact([0, 1, 0, -1][q]), cosine: exact([1, 0, -1, 0][q]) };
    }
    angle = (fixed(rest) * piFixed()) / (half * UNIT);
  }
  if (angle > piFixed()) angle -= 2n * piFixed();
  if (angle < -piFixed()) angle += 2n * piFixed();
  const { sine, cosine } = waves(angle);
  return { sine: result(sine), cosine: result(cosine) };
}

const isNoise = (value) => value.n === 0n || toDigits(value, 1).exponent < -48;
const quotient = (a, b) => {
  if (isNoise(b)) throw new CalcError('invalidInput');
  return divide(a, b);
};

export const sine = (value, unit) => circle(value, unit).sine;
export const cosine = (value, unit) => circle(value, unit).cosine;
export const tangent = (value, unit) => {
  const { sine: s, cosine: c } = circle(value, unit);
  return quotient(s, c);
};
export const secant = (value, unit) => quotient(ONE, circle(value, unit).cosine);
export const cosecant = (value, unit) => quotient(ONE, circle(value, unit).sine);
export const cotangent = (value, unit) => {
  const { sine: s, cosine: c } = circle(value, unit);
  return quotient(c, s);
};

function arcTangentFixed(x) {
  if (x < 0n) return -arcTangentFixed(-x);
  if (x > UNIT) return piFixed() / 2n - arcTangentFixed(over(UNIT, x));
  // atan(x) = 2 atan(x / (1 + √(1 + x²))), applied a few times.
  let reduced = x;
  for (let i = 0; i < 4; i += 1) reduced = over(reduced, UNIT + rootOf(UNIT + times(reduced, reduced)));
  const square = times(reduced, reduced);
  let term = reduced;
  let sum = 0n;
  for (let k = 1n, sign = 1n; term !== 0n; k += 2n, sign = -sign) {
    sum += sign * (term / k);
    term = times(term, square);
  }
  return 16n * sum;
}

function fromRadians(angle, unit) {
  if (unit === 'rad') return result(angle);
  const found = result((angle * HALF_TURNS[unit] * UNIT) / piFixed());
  // asin(0.5) is 30°: snap what is within the computing noise of a whole number.
  const rounded = fraction((found.n * 2n + (found.n < 0n ? -found.d : found.d)) / (found.d * 2n), 1n);
  const gap = subtract(found, rounded);
  return gap.n === 0n || toDigits(gap, 1).exponent < -48 ? rounded : found;
}

export const arcTangent = (value, unit) => fromRadians(arcTangentFixed(fixed(value)), unit);

export function arcSine(value, unit) {
  const x = fixed(value);
  const rest = UNIT - times(x, x);
  if (absolute(value).n > value.d) throw new CalcError('invalidInput');
  if (rest === 0n) return fromRadians(x > 0n ? piFixed() / 2n : -piFixed() / 2n, unit);
  return fromRadians(arcTangentFixed(over(x, rootOf(rest))), unit);
}

export function arcCosine(value, unit) {
  if (absolute(value).n > value.d) throw new CalcError('invalidInput');
  const x = fixed(value);
  const rest = UNIT - times(x, x);
  if (x === 0n) return fromRadians(piFixed() / 2n, unit);
  const angle = arcTangentFixed(over(rootOf(rest), x));
  return fromRadians(x > 0n ? angle : angle + piFixed(), unit);
}

const half = fraction(1n, 2n);
function exponentialPair(value) {
  const up = exponential(value);
  return [up, divide(ONE, up)];
}
export const hyperbolicSine = (value) => {
  if (value.n === 0n) return ZERO;
  const [up, down] = exponentialPair(value);
  return multiply(subtract(up, down), half);
};
export const hyperbolicCosine = (value) => {
  if (value.n === 0n) return ONE;
  const [up, down] = exponentialPair(value);
  return multiply(add(up, down), half);
};
export const hyperbolicTangent = (value) => divide(hyperbolicSine(value), hyperbolicCosine(value));
export const hyperbolicSecant = (value) => divide(ONE, hyperbolicCosine(value));
export const hyperbolicCosecant = (value) => {
  if (value.n === 0n) throw new CalcError('invalidInput');
  return divide(ONE, hyperbolicSine(value));
};
export const hyperbolicCotangent = (value) => {
  if (value.n === 0n) throw new CalcError('invalidInput');
  return divide(hyperbolicCosine(value), hyperbolicSine(value));
};

const rootPlusSquare = (value, shift) => squareRoot(add(multiply(value, value), shift));
export const arcHyperbolicSine = (value) => {
  if (value.n === 0n) return ZERO;
  const positive = naturalLogarithm(add(absolute(value), rootPlusSquare(value, ONE)));
  return value.n < 0n ? negate(positive) : positive;
};
export const arcHyperbolicCosine = (value) => {
  if (value.n < value.d) throw new CalcError('invalidInput');
  if (value.n === value.d) return ZERO;
  return naturalLogarithm(add(value, rootPlusSquare(value, negate(ONE))));
};
export const arcHyperbolicTangent = (value) => {
  if (absolute(value).n >= value.d) throw new CalcError('invalidInput');
  return multiply(naturalLogarithm(divide(add(ONE, value), subtract(ONE, value))), half);
};

/** Arithmetic on fixed-point numbers with the given number of places. */
function wide(places) {
  const unit = 10n ** BigInt(places);
  const mul = (x, y) => (x * y) / unit;
  return {
    unit,
    mul,
    root(x) {
      const square = x * unit;
      let low = 1n << BigInt(Math.ceil(square.toString(2).length / 2));
      let next = (low + square / low) >> 1n;
      while (next < low) {
        low = next;
        next = (low + square / low) >> 1n;
      }
      return low;
    },
    e() {
      let term = unit;
      let sum = unit;
      for (let k = 1n; term !== 0n; k += 1n) {
        term /= k;
        sum += term;
      }
      return sum;
    }
  };
}

/** The number of terms; it gives about 48 correct digits. */
const SPOUGE = 62;
let cachedCoefficients;

/** The constant part of Spouge's sum, computed once. */
function spougeCoefficients() {
  if (cachedCoefficients) return cachedCoefficients;
  // The terms of the sum cancel almost completely, so they need more places.
  const { unit, mul, root: wideRoot, e } = wide(150);
  const powers = [unit];
  for (let k = 1; k < SPOUGE; k += 1) powers.push(mul(powers[k - 1], e()));
  const terms = [];
  let factorialBefore = 1n;
  for (let k = 1; k < SPOUGE; k += 1) {
    if (k > 1) factorialBefore *= BigInt(k - 1);
    const base = BigInt(SPOUGE - k);
    // (a − k)^(k − ½) = (a − k)^k / √(a − k)
    const powered = (base ** BigInt(k) * unit * unit) / wideRoot(base * unit);
    terms.push((mul(powered, powers[SPOUGE - k]) / factorialBefore) * (k % 2 === 1 ? 1n : -1n));
  }
  const first = wideRoot(2n * piFixed() * (unit / UNIT));
  cachedCoefficients = { unit, first, terms };
  return cachedCoefficients;
}

/** Γ(x + 1) for 0 < x ≤ 1, with Spouge's approximation. */
function gammaNext(value) {
  const { unit, first, terms } = spougeCoefficients();
  const z = (value.n * unit) / value.d;
  // √(2π) is only good to 70 places; that is far beyond what is shown.
  const sum = terms.reduce((total, term, index) => total + (term * unit) / (z + BigInt(index + 1) * unit), first);
  // (z + a)^(z + ½) e^−(z + a) = e^((z + ½) ln(z + a) − (z + a))
  const shifted = add(value, fraction(BigInt(SPOUGE), 1n));
  const halfMore = add(value, fraction(1n, 2n));
  const exponent = subtract(multiply(halfMore, naturalLogarithm(shifted)), shifted);
  return multiply(exponential(exponent), approximate(sum, 150));
}

export function factorial(value) {
  if (isInteger(value)) {
    if (value.n < 0n) throw new CalcError('invalidInput');
    if (value.n > FACTORIAL_LIMIT) throw new CalcError('overflow');
    let product = 1n;
    for (let k = 2n; k <= value.n; k += 1n) product *= k;
    return fraction(product, 1n);
  }
  if (absolute(value).n / value.d > 3248n) throw new CalcError(value.n < 0n ? 'invalidInput' : 'overflow');
  // Γ is moved into the range where the approximation is good: x! = x·(x−1)!
  let x = value;
  let outside = ONE;
  while (x.n < 0n) {
    x = add(x, ONE);
    outside = divide(outside, x);
  }
  while (x.n > x.d) {
    outside = multiply(outside, x);
    x = subtract(x, ONE);
  }
  return multiply(outside, gammaNext(x));
}

/** Degrees as a decimal number to degrees.minutesseconds, and back. */
export function sexagesimal(value, back = false) {
  const [from, to] = back ? [100n, 60n] : [60n, 100n];
  const degrees = truncate(value);
  const minutesAll = multiply(subtract(value, degrees), fraction(from, 1n));
  const minutes = truncate(minutesAll);
  const seconds = multiply(subtract(minutesAll, minutes), fraction(from, 1n));
  const scaled = divide(seconds, fraction(to, 1n));
  return add(degrees, divide(add(minutes, scaled), fraction(to, 1n)));
}

/** The remainder with the sign of the divisor, as in the scientific mode. */
export function modulo(a, b) {
  if (b.n === 0n) throw new CalcError('undefined');
  return subtract(a, multiply(floor(divide(a, b)), b));
}
