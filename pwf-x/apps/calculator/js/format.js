/** Write numbers and expressions the way a language writes them. */
import { toDigits } from './rational.js';
import { MAX_DIGITS } from './engine.js';
import { digitsOf } from './programmer.js';

export const SEPARATORS = Object.freeze({
  de: Object.freeze({ decimal: ',', group: '.' }),
  en: Object.freeze({ decimal: '.', group: ',' })
});

const OPERATOR_SIGNS = { '+': '+', '-': '−', '*': '×', '/': '÷', mod: 'Mod', pow: '^', root: 'yroot', logbase: 'log base', and: 'AND', or: 'OR', xor: 'XOR', nand: 'NAND', nor: 'NOR', lsh: 'Lsh', rsh: 'Rsh', rshl: 'Rsh' };

const grouped = (digits, group) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, group);

/** Typed text keeps its trailing separator and zeros: "1200.50" → "1.200,50". */
export function formatEntry(entry, { decimal, group }) {
  const negative = entry.startsWith('-');
  const [number, power] = (negative ? entry.slice(1) : entry).split('e');
  if (power !== undefined) return `${formatEntry(`${negative ? '-' : ''}${number}`, { decimal, group })}e${power}`;
  const [whole, fraction] = number.split('.');
  return `${negative ? '-' : ''}${grouped(whole, group)}${fraction === undefined ? '' : decimal + fraction}`;
}

/**
 * A whole number of the programmer mode: DEC in groups of three with the
 * language's separator, HEX and BIN in fours, OCT in threes.
 */
export function formatInteger(bits, base, width, { group }) {
  const text = digitsOf(bits, base, width);
  if (base === 'dec') return text.startsWith('-') ? `-${grouped(text.slice(1), group)}` : grouped(text, group);
  if (!group) return text;
  return text.replace(new RegExp(`\\B(?=([0-9A-F]{${base === 'oct' ? 3 : 4}})+(?![0-9A-F]))`, 'g'), ' ');
}

/**
 * Up to 16 significant digits; very large and very small numbers use the
 * exponent notation, such as 1,5e+16.
 * The scientific mode shows more digits and can force the exponent notation.
 * @param {{ decimal: string, group: string }} separators group '' for none
 * @param {{ precision?: number, exponential?: boolean }} [options]
 */
export function formatNumber(value, { decimal, group }, { precision = MAX_DIGITS, exponential = false } = {}) {
  const { negative, digits, exponent } = toDigits(value, precision);
  const sign = negative ? '-' : '';
  const leadingZeros = exponent < 0 ? -exponent - 1 : 0;
  if (exponential || exponent >= precision || leadingZeros + digits.length > precision + 1) {
    const rest = digits.slice(1);
    // As on the original, forced exponent notation keeps the separator: 5.e+3
    return `${sign}${digits[0]}${rest || exponential ? decimal + rest : ''}e${exponent < 0 ? '-' : '+'}${Math.abs(exponent)}`;
  }
  if (exponent < 0) return `${sign}0${decimal}${'0'.repeat(leadingZeros)}${digits}`;
  const whole = digits.slice(0, exponent + 1).padEnd(exponent + 1, '0');
  const fraction = digits.slice(exponent + 1);
  return `${sign}${grouped(whole, group)}${fraction ? decimal + fraction : ''}`;
}

/** How the original writes a function in the line above the result. */
const FUNCTION_NAMES = {
  reciprocal: '1/', square: 'sqr', sqrt: '√', negate: 'negate', cube: 'cube', cuberoot: 'cuberoot', abs: 'abs',
  factorial: 'fact', pow10: '10^', pow2: '2^', powe: 'e^', log: 'log', ln: 'ln', floor: 'floor', ceil: 'ceil',
  dms: 'dms', degrees: 'degrees', NOT: 'NOT', rol: 'RoL', ror: 'RoR', rolc: 'RoLC', rorc: 'RoRC',
  asin: 'sin⁻¹', acos: 'cos⁻¹', atan: 'tan⁻¹', asec: 'sec⁻¹', acsc: 'csc⁻¹', acot: 'cot⁻¹',
  asinh: 'sinh⁻¹', acosh: 'cosh⁻¹', atanh: 'tanh⁻¹', asech: 'sech⁻¹', acsch: 'csch⁻¹', acoth: 'coth⁻¹'
};
const ANGLE_MARKS = { deg: '₀', rad: 'ᵣ', grad: '₉' };

function formatToken(token, separators, options) {
  if (token.equals) return '=';
  if (token.paren) return token.paren;
  if (token.op) return OPERATOR_SIGNS[token.op];
  if (token.group) return `(${formatExpression(token.group, separators, options)})`;
  if (token.fn) {
    const argument = token.arg.group ? formatExpression(token.arg.group, separators, options) : formatToken(token.arg, separators, options);
    return `${FUNCTION_NAMES[token.fn] || token.fn}${ANGLE_MARKS[token.unit] || ''}(${argument})`;
  }
  if ('int' in token) return formatInteger(token.int, options.base, options.width, separators);
  return formatNumber(token.num, separators, options);
}

export function formatExpression(tokens, separators, options) {
  return tokens.map((token) => formatToken(token, separators, options)).join(' ');
}

/**
 * Read a number from the clipboard. The language of the page is tried first,
 * then the other one; group separators only count in groups of three.
 * @returns {string|null} the number with "." as decimal separator
 */
export function readNumber(text, separators) {
  const cleaned = String(text).trim().replace(/[\s  ']/g, '').replace(/^−/, '-');
  if (cleaned.length > 200) return null;
  const conventions = [separators, separators.decimal === ',' ? SEPARATORS.en : SEPARATORS.de];
  for (const { decimal, group } of conventions) {
    const mark = (character) => `\\${character}`;
    const pattern = new RegExp(`^[+-]?(?:\\d{1,3}(?:${mark(group)}\\d{3})+|\\d+)(?:${mark(decimal)}\\d+)?(?:e[+-]?\\d{1,5})?$`, 'i');
    if (pattern.test(cleaned)) return cleaned.replaceAll(group, '').replace(decimal, '.').replace(/^\+/, '');
  }
  return null;
}
