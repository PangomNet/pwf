/** What each key does, and how the keys with a second function look. */

const call = (name, ...values) => (calculator) => calculator[name](...values);
const unary = (name) => call('unary', name);

const TRIGONOMETRY = ['sin', 'cos', 'tan', 'sec', 'csc', 'cot'];
/** sin, asin, sinh, asinh, and the same for the other five. */
export const trigonometryKey = (name, { second = false, hyperbolic = false } = {}) => `${second ? 'a' : ''}${name}${hyperbolic ? 'h' : ''}`;
export const trigonometryFace = (name, { second = false, hyperbolic = false } = {}) => `${name}${hyperbolic ? 'h' : ''}${second ? '⁻¹' : ''}`;

export const ACTIONS = Object.freeze({
  percent: call('percent'),
  clearEntry: call('clearEntry'),
  clear: call('clear'),
  backspace: call('backspace'),
  divide: call('operator', '/'),
  multiply: call('operator', '*'),
  minus: call('operator', '-'),
  plus: call('operator', '+'),
  power: call('operator', 'pow'),
  yroot: call('operator', 'root'),
  logbase: call('operator', 'logbase'),
  mod: call('operator', 'mod'),
  negate: call('negate'),
  decimal: call('decimal'),
  equals: call('equals'),
  openParenthesis: call('openParenthesis'),
  closeParenthesis: call('closeParenthesis'),
  exponentEntry: call('exponentEntry'),
  pi: call('constant', 'pi'),
  euler: call('constant', 'e'),
  rand: call('constant', 'rand'),
  reciprocal: unary('reciprocal'),
  square: unary('square'),
  cube: unary('cube'),
  sqrt: unary('sqrt'),
  cuberoot: unary('cuberoot'),
  abs: unary('abs'),
  factorial: unary('factorial'),
  pow10: unary('pow10'),
  pow2: unary('pow2'),
  powe: unary('powe'),
  log: unary('log'),
  ln: unary('ln'),
  floor: unary('floor'),
  ceil: unary('ceil'),
  dms: unary('dms'),
  degrees: unary('degrees'),
  ...Object.fromEntries(TRIGONOMETRY.flatMap((name) => [false, true].flatMap((second) => [false, true].map((hyperbolic) => {
    const key = trigonometryKey(name, { second, hyperbolic });
    return [key, unary(key)];
  })))),
  fe: call('toggleExponentNotation'),
  and: call('operator', 'and'),
  or: call('operator', 'or'),
  xor: call('operator', 'xor'),
  nand: call('operator', 'nand'),
  nor: call('operator', 'nor'),
  not: call('not'),
  shiftLeft: call('shift', 'left'),
  shiftRight: call('shift', 'right'),
  nextWord: call('nextWord'),
  baseHex: call('setBase', 'hex'),
  baseDec: call('setBase', 'dec'),
  baseOct: call('setBase', 'oct'),
  baseBin: call('setBase', 'bin'),
  wordQword: call('setWord', 'qword'),
  wordDword: call('setWord', 'dword'),
  wordWord: call('setWord', 'word'),
  wordByte: call('setWord', 'byte'),
  shiftArithmetic: call('setShiftMode', 'arithmetic'),
  shiftLogical: call('setShiftMode', 'logical'),
  shiftRotate: call('setShiftMode', 'rotate'),
  shiftCarry: call('setShiftMode', 'carry'),
  memoryClear: call('memoryClear'),
  memoryRecall: call('memoryRecall'),
  memoryAdd: call('memoryAdd'),
  memorySubtract: call('memorySubtract'),
  memoryStore: call('memoryStore'),
  historyClear: call('historyClear')
});

/** Keys that only change what the window shows. */
export const WINDOW_KEYS = Object.freeze(['history', 'memoryShow', 'second', 'hyperbolic', 'trigSecond', 'bitKeypad', 'angle', 'angleDeg', 'angleRad', 'angleGrad']);

/** Keys that still work while the display shows an error. */
export const KEYS_ON_ERROR = Object.freeze(['clear', 'clearEntry', 'backspace', 'equals', 'history', 'second', 'hyperbolic', 'trigSecond']);

/** The first column of the scientific keypad: [first function, second function]. */
export const SECOND_KEYS = Object.freeze([
  [{ key: 'square', face: 'x²', label: 'square' }, { key: 'cube', face: 'x³', label: 'cube' }],
  [{ key: 'sqrt', face: '²√x', label: 'sqrt' }, { key: 'cuberoot', face: '³√x', label: 'cuberoot' }],
  [{ key: 'power', face: 'xʸ', label: 'power' }, { key: 'yroot', face: 'ʸ√x', label: 'yroot' }],
  [{ key: 'pow10', face: '10ˣ', label: 'pow10' }, { key: 'pow2', face: '2ˣ', label: 'pow2' }],
  [{ key: 'log', face: 'log', label: 'log' }, { key: 'logbase', face: 'logᵧx', label: 'logbase' }],
  [{ key: 'ln', face: 'ln', label: 'ln' }, { key: 'powe', face: 'eˣ', label: 'powe' }]
]);
