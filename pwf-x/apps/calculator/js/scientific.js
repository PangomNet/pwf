/*
 * The scientific mode as a state machine: operator precedence, parentheses,
 * and functions. Its behavior follows the engine of the Windows calculator
 * (microsoft/calculator, src/CalcManager/CEngine, MIT License, Copyright (c)
 * Microsoft Corporation); the code is written for PWF.
 */
import { CalcError, ZERO, add, divide, multiply, negate, parse, squareRoot, subtract } from './rational.js';
import * as f from './functions.js';

/** Digits that can be typed, and that a result is shown with. */
export const SCIENTIFIC_DIGITS = 32;
const HISTORY_LIMIT = 100;
const MEMORY_LIMIT = 100;
const DEPTH_LIMIT = 100;

/** Operations between two numbers, with their rank: higher binds tighter. */
const BINARY = {
  '+': [2, add],
  '-': [2, subtract],
  '*': [3, multiply],
  '/': [3, divide],
  mod: [3, f.modulo],
  pow: [4, f.power],
  root: [4, f.root],
  logbase: [4, f.logarithmBase]
};

const TRIGONOMETRY = {
  sin: f.sine, cos: f.cosine, tan: f.tangent, sec: f.secant, csc: f.cosecant, cot: f.cotangent,
  asin: f.arcSine, acos: f.arcCosine, atan: f.arcTangent,
  asec: (x, unit) => f.arcCosine(divide(parse('1'), x), unit),
  acsc: (x, unit) => f.arcSine(divide(parse('1'), x), unit),
  acot: (x, unit) => f.arcTangent(divide(parse('1'), x), unit)
};

const inverseOf = (work) => (x) => work(divide(parse('1'), x));

const FUNCTIONS = {
  reciprocal: (x) => divide(parse('1'), x),
  square: (x) => multiply(x, x),
  cube: (x) => multiply(multiply(x, x), x),
  sqrt: squareRoot,
  cuberoot: (x) => f.root(x, parse('3')),
  abs: f.absolute,
  factorial: f.factorial,
  pow10: (x) => f.power(parse('10'), x),
  pow2: (x) => f.power(parse('2'), x),
  powe: f.exponential,
  log: f.logarithm10,
  ln: f.naturalLogarithm,
  sinh: f.hyperbolicSine, cosh: f.hyperbolicCosine, tanh: f.hyperbolicTangent,
  sech: f.hyperbolicSecant, csch: f.hyperbolicCosecant, coth: f.hyperbolicCotangent,
  asinh: f.arcHyperbolicSine, acosh: f.arcHyperbolicCosine, atanh: f.arcHyperbolicTangent,
  asech: inverseOf(f.arcHyperbolicCosine),
  acsch: inverseOf(f.arcHyperbolicSine),
  acoth: inverseOf(f.arcHyperbolicTangent),
  floor: f.floor,
  ceil: f.ceiling,
  dms: (x) => f.sexagesimal(x),
  degrees: (x) => f.sexagesimal(x, true),
  negate
};

export const ANGLE_UNITS = Object.freeze(['deg', 'rad', 'grad']);

const level = () => ({ operands: [], operators: [], tokens: [] });
const copy = (levels) => levels.map((item) => ({ operands: [...item.operands], operators: [...item.operators], tokens: [...item.tokens] }));

const initial = () => ({
  levels: [level()],
  // 'typing': entry holds typed text. 'result': value holds a number.
  // 'pending': an operator waits for its second number.
  phase: 'result',
  entry: '0',
  exponent: null,
  value: ZERO,
  term: null,
  // Whether a number stands ready, so that "(" means "times (".
  ready: false,
  closed: false,
  before: null,
  done: false,
  finished: [],
  repeat: null,
  error: null
});

const countDigits = (entry) => entry.replace(/^-?(0\.0*|0$)?/, '').replace('.', '').length;
const entryText = (state) => (state.exponent
  ? `${state.entry}${state.entry.includes('.') ? '' : '.'}e${state.exponent.sign}${state.exponent.digits || '0'}`
  : state.entry);

/**
 * @param {{ random?: () => string }} [options] random returns the decimals of a
 *   number between 0 and 1
 */
export function createScientificCalculator({ random = randomDecimals } = {}) {
  let state = initial();
  let memory = [];
  let history = [];
  let angle = 'deg';
  let exponentNotation = false;

  const top = () => state.levels.at(-1);

  const typed = () => {
    const mantissa = state.entry.endsWith('.') ? state.entry.slice(0, -1) : state.entry;
    return parse(state.exponent ? `${mantissa}e${state.exponent.sign}${state.exponent.digits || '0'}` : mantissa);
  };
  const current = () => {
    if (state.phase === 'typing') return typed();
    return state.phase === 'pending' ? top().operands.at(-1) : state.value;
  };
  const term = () => state.term || { num: current() };

  const clear = () => { state = initial(); };

  function attempt(work) {
    const tokens = expressionTokens();
    try {
      work();
    } catch (error) {
      if (!(error instanceof CalcError)) throw error;
      state = { ...initial(), error: error.code, done: true, finished: tokens };
    }
  }

  /** Start over after "="; its result may stay as the current number. */
  function reopen() {
    if (!state.done) return;
    const { value, repeat } = state;
    state = { ...initial(), value, repeat, ready: true };
  }

  function show(value, source = null) {
    Object.assign(state, { phase: 'result', value, term: source, exponent: null, ready: true, closed: false });
  }

  function reduce(item) {
    const symbol = item.operators.pop();
    const b = item.operands.pop();
    const a = item.operands.pop();
    item.operands.push(BINARY[symbol][1](a, b));
    return { operator: symbol, operand: b };
  }

  function operator(symbol) {
    if (state.error || !Object.hasOwn(BINARY, symbol)) return;
    reopen();
    state.repeat = null;
    if (state.phase === 'pending') {
      // A second operator replaces the first: go back and apply the new one.
      const { before } = state;
      Object.assign(state, { levels: copy(before.levels), phase: 'result', value: before.value, term: before.term });
    }
    const operand = current();
    const source = term();
    const before = { levels: copy(state.levels), value: operand, term: source };
    attempt(() => {
      const item = top();
      item.tokens.push(source);
      item.operands.push(operand);
      while (item.operators.length && BINARY[item.operators.at(-1)][0] >= BINARY[symbol][0]) reduce(item);
      item.operators.push(symbol);
      item.tokens.push({ op: symbol });
      Object.assign(state, { phase: 'pending', term: null, exponent: null, ready: false, closed: false, before });
    });
  }

  /** A number typed or chosen right after ")" is multiplied with it. */
  function beginNumber() {
    if (state.error) clear();
    reopen();
    if (state.closed) operator('*');
  }

  function digit(figure) {
    if (!/^\d$/.test(figure)) return;
    if (state.phase === 'typing' && !state.done) {
      if (state.exponent) {
        const digits = `${state.exponent.digits}${figure}`.replace(/^0+/, '');
        if (digits.length <= 4) state.exponent = { ...state.exponent, digits };
        return;
      }
    } else {
      beginNumber();
      Object.assign(state, { phase: 'typing', entry: '0', exponent: null, term: null, ready: true });
    }
    if (state.entry === '0') state.entry = figure;
    else if (state.entry === '-0') state.entry = `-${figure}`;
    else if (countDigits(state.entry) < SCIENTIFIC_DIGITS) state.entry += figure;
  }

  function decimal() {
    if (state.phase !== 'typing' || state.done) {
      beginNumber();
      Object.assign(state, { phase: 'typing', entry: '0', exponent: null, term: null, ready: true });
    }
    if (!state.exponent && !state.entry.includes('.')) state.entry += '.';
  }

  /** The "exp" key: what follows is the power of ten of the typed number. */
  function exponentEntry() {
    if (state.error || state.phase !== 'typing' || state.exponent || typed().n === 0n) return;
    state.exponent = { sign: '+', digits: '' };
  }

  function openParenthesis() {
    if (state.error) return;
    if (state.done) clear();
    if (state.ready && state.phase !== 'pending') operator('*');
    if (state.error || state.levels.length > DEPTH_LIMIT) return;
    state.levels.push(level());
    Object.assign(state, { phase: 'result', value: ZERO, term: null, exponent: null, ready: false, closed: false });
  }

  function closeParenthesis() {
    if (state.error || state.done || state.levels.length === 1) return;
    const operand = current();
    const source = term();
    attempt(() => {
      const item = top();
      item.tokens.push(source);
      item.operands.push(operand);
      while (item.operators.length) reduce(item);
      state.levels.pop();
      show(item.operands[0], { group: item.tokens });
      state.closed = true;
    });
  }

  function expressionTokens() {
    if (state.done) return state.finished;
    const tokens = [];
    state.levels.forEach((item, index) => {
      if (index) tokens.push({ paren: '(' });
      tokens.push(...item.tokens);
    });
    if (state.phase === 'result' && state.term) tokens.push(state.term);
    return tokens;
  }

  function finish(tokens, value) {
    history = [{ expression: tokens, result: value }, ...history].slice(0, HISTORY_LIMIT);
    show(value);
    Object.assign(state, { levels: [level()], done: true, finished: tokens, ready: true });
  }

  function equals() {
    if (state.error) { clear(); return; }
    if (state.done) {
      const left = current();
      const { repeat } = state;
      if (!repeat) { finish([{ num: left }, { equals: true }], left); return; }
      attempt(() => finish([{ num: left }, { op: repeat.operator }, { num: repeat.operand }, { equals: true }], BINARY[repeat.operator][1](left, repeat.operand)));
      return;
    }
    while (state.levels.length > 1 && !state.error) closeParenthesis();
    if (state.error) return;
    const operand = current();
    const source = term();
    const item = top();
    if (!item.operators.length && state.repeat) {
      const { repeat } = state;
      attempt(() => finish([source, { op: repeat.operator }, { num: repeat.operand }, { equals: true }], BINARY[repeat.operator][1](operand, repeat.operand)));
      return;
    }
    attempt(() => {
      item.tokens.push(source);
      item.operands.push(operand);
      let last = null;
      while (item.operators.length) last = reduce(item);
      state.repeat = last;
      finish([...item.tokens, { equals: true }], item.operands[0]);
    });
  }

  function unary(name) {
    const trigonometric = Object.hasOwn(TRIGONOMETRY, name);
    if (state.error || (!trigonometric && !Object.hasOwn(FUNCTIONS, name))) return;
    const operand = current();
    const source = { fn: name, arg: state.done ? { num: operand } : term(), ...(trigonometric ? { unit: angle } : {}) };
    reopen();
    attempt(() => {
      const value = trigonometric ? TRIGONOMETRY[name](operand, angle) : FUNCTIONS[name](operand);
      show(value, source);
    });
  }

  function toggleSign() {
    if (state.error) return;
    if (state.phase === 'typing' && !state.done) {
      if (state.exponent) state.exponent = { ...state.exponent, sign: state.exponent.sign === '+' ? '-' : '+' };
      else if (state.entry !== '0') state.entry = state.entry.startsWith('-') ? state.entry.slice(1) : `-${state.entry}`;
      return;
    }
    if (current().n !== 0n) unary('negate');
  }

  function backspace() {
    if (state.error) { clear(); return; }
    if (state.done) { reopen(); state.repeat = null; return; }
    if (state.phase !== 'typing') return;
    if (state.exponent) {
      state.exponent = state.exponent.digits ? { ...state.exponent, digits: state.exponent.digits.slice(0, -1) } : null;
      return;
    }
    const rest = state.entry.slice(0, -1);
    state.entry = rest === '' || rest === '-' || rest === '-0' ? '0' : rest;
  }

  function clearEntry() {
    if (state.error || state.done) { clear(); return; }
    Object.assign(state, { phase: 'typing', entry: '0', exponent: null, term: null, ready: true, closed: false });
  }

  /** Take over a number: a constant, the memory, the history, the clipboard. */
  function use(value) {
    beginNumber();
    show(value);
  }

  function paste(text) {
    let value;
    try {
      value = parse(text);
    } catch (error) {
      if (error instanceof CalcError) return false;
      throw error;
    }
    const plain = /^-?(0|[1-9]\d*)(\.\d+)?$/.test(text) && countDigits(text) <= SCIENTIFIC_DIGITS;
    if (!plain) {
      use(value);
      return true;
    }
    beginNumber();
    Object.assign(state, { phase: 'typing', entry: text, exponent: null, term: null, ready: true });
    return true;
  }

  function constant(name) {
    if (name === 'pi') use(f.pi());
    else if (name === 'twopi') use(multiply(f.pi(), parse('2')));
    else if (name === 'e') use(f.euler());
    else if (name === 'rand') use(parse(`0.${random()}`));
  }

  function commit() {
    if (state.phase === 'typing') show(current());
  }

  function changeMemory(index, work) {
    if (state.error) return;
    const operand = current();
    commit();
    if (!memory.length) {
      memory = [work(ZERO, operand)];
      return;
    }
    if (index < 0 || index >= memory.length) return;
    attempt(() => {
      const next = work(memory[index], operand);
      memory = memory.map((item, position) => (position === index ? next : item));
    });
  }

  return Object.freeze({
    digit,
    decimal,
    exponentEntry,
    operator,
    openParenthesis,
    closeParenthesis,
    equals,
    unary,
    constant,
    negate: toggleSign,
    backspace,
    clearEntry,
    clear,
    paste,
    /** Degrees, radians, gradians. */
    setAngle(unit) {
      if (ANGLE_UNITS.includes(unit)) angle = unit;
    },
    toggleExponentNotation() {
      if (!state.error) {
        commit();
        exponentNotation = !exponentNotation;
      }
    },
    memoryStore() {
      if (state.error) return;
      memory = [current(), ...memory].slice(0, MEMORY_LIMIT);
      commit();
    },
    memoryAdd: (index = 0) => changeMemory(index, add),
    memorySubtract: (index = 0) => changeMemory(index, subtract),
    memoryRecall(index = 0) {
      if (index >= 0 && index < memory.length) use(memory[index]);
    },
    memoryRemove(index) {
      memory = memory.filter((item, position) => position !== index);
    },
    memoryClear() { memory = []; },
    historyRecall(index) {
      const item = history[index];
      if (!item) return;
      state = { ...initial(), value: item.result, done: true, finished: item.expression, ready: true };
    },
    historyClear() { history = []; },
    view() {
      return {
        error: state.error,
        entry: !state.error && state.phase === 'typing' ? entryText(state) : null,
        value: state.error ? null : current(),
        expression: expressionTokens(),
        parentheses: state.levels.length - 1,
        angle,
        exponentNotation,
        digits: SCIENTIFIC_DIGITS,
        memory: [...memory],
        history: [...history]
      };
    }
  });
}

function randomDecimals() {
  const numbers = new Uint32Array(4);
  globalThis.crypto.getRandomValues(numbers);
  return [...numbers].map((number) => String(number % 100000000).padStart(8, '0')).join('');
}
