/*
 * The programmer mode: whole numbers in two's complement with a word size.
 * Precedence, word sizes, entry limits, shifts, and division follow the engine
 * of microsoft/calculator (src/CalcManager/CEngine, MIT License, Copyright (c)
 * Microsoft Corporation); the code is written for PWF.
 *
 * Numbers are kept as unsigned bit patterns of the current word size.
 */

export const BASES = Object.freeze({ hex: 16, dec: 10, oct: 8, bin: 2 });
export const WORDS = Object.freeze({ qword: 64, dword: 32, word: 16, byte: 8 });
export const SHIFT_MODES = Object.freeze(['arithmetic', 'logical', 'rotate', 'carry']);
const MEMORY_LIMIT = 100;
const DEPTH_LIMIT = 100;

class IntegerError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

const maskOf = (width) => (1n << BigInt(width)) - 1n;
export const toSigned = (bits, width) => (bits >> BigInt(width - 1) ? bits - (1n << BigInt(width)) : bits);
const wrap = (value, width) => BigInt.asUintN(width, value);

/** A bit pattern as text: DEC shows the signed number, the others the bits. */
export function digitsOf(bits, base, width) {
  if (base === 'dec') return toSigned(bits, width).toString();
  return bits.toString(BASES[base]).toUpperCase();
}

function divide(a, b, width, remainder) {
  if (b === 0n) throw new IntegerError(a === 0n ? 'undefined' : 'divideByZero');
  const x = toSigned(a, width);
  const y = toSigned(b, width);
  // BigInt divides toward zero, and the remainder has the sign of x.
  return wrap(remainder ? x % y : x / y, width);
}

function distance(count, width) {
  if (count >= BigInt(width)) throw new IntegerError('undefined');
  return count;
}

/** Operations between two bit patterns, with their rank: higher binds tighter. */
const BINARY = {
  or: [0, (a, b) => a | b],
  xor: [0, (a, b) => a ^ b],
  and: [1, (a, b) => a & b],
  nand: [1, (a, b, w) => (a & b) ^ maskOf(w)],
  nor: [1, (a, b, w) => (a | b) ^ maskOf(w)],
  '+': [2, (a, b, w) => wrap(a + b, w)],
  '-': [2, (a, b, w) => wrap(a - b, w)],
  '*': [3, (a, b, w) => wrap(a * b, w)],
  '/': [3, (a, b, w) => divide(a, b, w, false)],
  mod: [3, (a, b, w) => divide(a, b, w, true)],
  lsh: [3, (a, b, w) => wrap(a << distance(b, w), w)],
  // Arithmetic: the sign bit fills from the left.
  rsh: [3, (a, b, w) => wrap(toSigned(a, w) >> distance(b, w), w)],
  rshl: [3, (a, b, w) => a >> distance(b, w)]
};

const level = () => ({ operands: [], operators: [], tokens: [] });
const copy = (levels) => levels.map((item) => ({ operands: [...item.operands], operators: [...item.operators], tokens: [...item.tokens] }));

const initial = () => ({
  levels: [level()],
  phase: 'result',
  value: 0n,
  term: null,
  ready: false,
  closed: false,
  before: null,
  done: false,
  finished: [],
  repeat: null,
  error: null
});

export function createProgrammerCalculator() {
  let state = initial();
  let base = 'dec';
  let word = 'qword';
  let shiftMode = 'arithmetic';
  let carry = 0n;
  let memory = [];

  const width = () => WORDS[word];
  const top = () => state.levels.at(-1);
  const current = () => (state.phase === 'pending' ? top().operands.at(-1) : state.value);
  const term = () => state.term || { int: current() };
  const clear = () => {
    state = initial();
    carry = 0n;
  };

  function attempt(work) {
    const tokens = expressionTokens();
    try {
      work();
    } catch (error) {
      if (!(error instanceof IntegerError)) throw error;
      state = { ...initial(), error: error.code, done: true, finished: tokens };
    }
  }

  function reopen() {
    if (!state.done) return;
    const { value, repeat } = state;
    state = { ...initial(), value, repeat, ready: true };
  }

  function show(value, source = null) {
    Object.assign(state, { phase: 'result', value, term: source, ready: true, closed: false });
  }

  function reduce(item) {
    const symbol = item.operators.pop();
    const b = item.operands.pop();
    const a = item.operands.pop();
    item.operands.push(BINARY[symbol][1](a, b, width()));
    return { operator: symbol, operand: b };
  }

  function operator(symbol) {
    if (state.error || !Object.hasOwn(BINARY, symbol)) return;
    reopen();
    state.repeat = null;
    if (state.phase === 'pending') {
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
      Object.assign(state, { phase: 'pending', term: null, ready: false, closed: false, before });
    });
  }

  function beginNumber() {
    if (state.error) clear();
    reopen();
    if (state.closed) operator('*');
  }

  /** The largest magnitude that may be typed. */
  function limit(negative) {
    if (base !== 'dec') return maskOf(width());
    return (1n << BigInt(width() - 1)) - (negative ? 0n : 1n);
  }

  function digit(figure) {
    const value = Number.parseInt(figure, 16);
    if (!/^[0-9A-F]$/i.test(figure) || value >= BASES[base]) return;
    if (state.phase !== 'typing' || state.done) {
      beginNumber();
      Object.assign(state, { phase: 'typing', value: 0n, term: null, negative: false, ready: true });
    }
    const negative = base === 'dec' && toSigned(state.value, width()) < 0n;
    const signed = toSigned(state.value, width());
    const magnitude = base === 'dec' ? (signed < 0n ? -signed : signed) : state.value;
    const next = magnitude * BigInt(BASES[base]) + BigInt(value);
    if (next > limit(negative || state.negative)) return;
    state.value = wrap(negative || state.negative ? -next : next, width());
  }

  function openParenthesis() {
    if (state.error) return;
    if (state.done) clear();
    if (state.ready && state.phase !== 'pending') operator('*');
    if (state.error || state.levels.length > DEPTH_LIMIT) return;
    state.levels.push(level());
    Object.assign(state, { phase: 'result', value: 0n, term: null, ready: false, closed: false });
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
    show(value);
    Object.assign(state, { levels: [level()], done: true, finished: tokens });
  }

  function equals() {
    if (state.error) { clear(); return; }
    const end = { equals: true };
    if (state.done) {
      const left = current();
      const { repeat } = state;
      if (repeat) attempt(() => finish([{ int: left }, { op: repeat.operator }, { int: repeat.operand }, end], BINARY[repeat.operator][1](left, repeat.operand, width())));
      return;
    }
    while (state.levels.length > 1 && !state.error) closeParenthesis();
    if (state.error) return;
    const operand = current();
    const source = term();
    const item = top();
    if (!item.operators.length && state.repeat) {
      const { repeat } = state;
      attempt(() => finish([source, { op: repeat.operator }, { int: repeat.operand }, end], BINARY[repeat.operator][1](operand, repeat.operand, width())));
      return;
    }
    attempt(() => {
      item.tokens.push(source);
      item.operands.push(operand);
      let last = null;
      while (item.operators.length) last = reduce(item);
      state.repeat = last;
      finish([...item.tokens, end], item.operands[0]);
    });
  }

  function apply(name, work) {
    if (state.error) return;
    const operand = current();
    const source = { fn: name, arg: state.done ? { int: operand } : term() };
    reopen();
    attempt(() => show(work(operand), source));
  }

  /** Rotate by one bit, optionally through the carry bit. */
  function rotate(left) {
    const w = BigInt(width());
    const through = shiftMode === 'carry';
    apply(`${left ? 'rol' : 'ror'}${through ? 'c' : ''}`, (bits) => {
      const out = left ? bits >> (w - 1n) : bits & 1n;
      const into = through ? carry : out;
      if (through) carry = out;
      return left ? wrap((bits << 1n) | into, width()) : (bits >> 1n) | (into << (w - 1n));
    });
  }

  /** The two shift keys, whose meaning the shift mode decides. */
  function shift(direction) {
    if (shiftMode === 'rotate' || shiftMode === 'carry') rotate(direction === 'left');
    else operator(direction === 'left' ? 'lsh' : shiftMode === 'logical' ? 'rshl' : 'rsh');
  }

  function toggleSign() {
    if (state.error || current() === 0n) {
      if (!state.error && state.phase === 'typing') state.negative = !state.negative;
      return;
    }
    if (state.phase === 'typing' && !state.done && base === 'dec') {
      state.value = wrap(-state.value, width());
      return;
    }
    apply('negate', (bits) => wrap(-bits, width()));
  }

  function backspace() {
    if (state.error) { clear(); return; }
    if (state.done) { reopen(); state.repeat = null; return; }
    if (state.phase !== 'typing') return;
    if (base === 'dec') state.value = wrap(toSigned(state.value, width()) / 10n, width());
    else state.value /= BigInt(BASES[base]);
  }

  function clearEntry() {
    if (state.error || state.done) { clear(); return; }
    Object.assign(state, { phase: 'typing', value: 0n, negative: false, term: null, ready: true, closed: false });
  }

  function use(value) {
    beginNumber();
    show(wrap(value, width()));
  }

  /** Change the word size; numbers keep their sign. */
  function setWord(name) {
    if (!Object.hasOwn(WORDS, name) || name === word) return;
    if (state.error) clear();
    const old = width();
    const next = WORDS[name];
    const resize = (bits) => wrap(toSigned(bits, old), next);
    const resizeTokens = (tokens) => tokens.map((token) => {
      if ('int' in token) return { int: resize(token.int) };
      if (token.group) return { group: resizeTokens(token.group) };
      return token.fn ? { ...token, arg: resizeTokens([token.arg])[0] } : token;
    });
    word = name;
    state.value = resize(state.value);
    if (state.phase === 'typing') state.phase = 'result';
    const resizeLevels = (levels) => levels.map((item) => ({ operands: item.operands.map(resize), operators: [...item.operators], tokens: resizeTokens(item.tokens) }));
    state.levels = resizeLevels(state.levels);
    if (state.term) [state.term] = resizeTokens([state.term]);
    state.finished = resizeTokens(state.finished);
    if (state.repeat) state.repeat = { ...state.repeat, operand: resize(state.repeat.operand) };
    // A waiting operator can still be replaced after the change.
    if (state.before) {
      state.before = { levels: resizeLevels(state.before.levels), value: resize(state.before.value), term: resizeTokens([state.before.term])[0] };
    }
    memory = memory.map(resize);
  }

  function commit() {
    if (state.phase === 'typing') show(current());
  }

  function changeMemory(index, sign) {
    if (state.error) return;
    const operand = current();
    commit();
    if (!memory.length) {
      memory = [wrap(sign * operand, width())];
      return;
    }
    memory = memory.map((item, position) => (position === index ? wrap(item + sign * operand, width()) : item));
  }

  return Object.freeze({
    digit,
    operator,
    openParenthesis,
    closeParenthesis,
    equals,
    shift,
    not: () => apply('NOT', (bits) => bits ^ maskOf(width())),
    negate: toggleSign,
    backspace,
    clearEntry,
    clear,
    /** The programmer mode has whole numbers only. */
    decimal() {},
    setBase(name) {
      if (!Object.hasOwn(BASES, name)) return;
      if (state.phase === 'typing') show(state.value);
      base = name;
    },
    setWord,
    nextWord() {
      const names = Object.keys(WORDS);
      setWord(names[(names.indexOf(word) + 1) % names.length]);
    },
    setShiftMode(name) {
      if (SHIFT_MODES.includes(name)) shiftMode = name;
    },
    toggleBit(index) {
      if (state.error || !Number.isInteger(index) || index < 0 || index >= width()) return;
      const operand = current();
      reopen();
      show(operand ^ (1n << BigInt(index)));
    },
    /** Paste a whole number in the current base; DEC may be negative. */
    paste(text) {
      const patterns = { hex: /^(0x)?[0-9a-f]+$/i, dec: /^-?\d+$/, oct: /^[0-7]+$/, bin: /^[01]+$/ };
      const cleaned = String(text).replace(/[\s_']/g, '');
      if (cleaned.length > 80 || !patterns[base].test(cleaned)) return false;
      const prefix = { hex: '0x', dec: '', oct: '0o', bin: '0b' }[base];
      const value = base === 'dec' ? BigInt(cleaned) : BigInt(`${prefix}${cleaned.replace(/^0x/i, '')}`);
      const smallest = -(1n << BigInt(width() - 1));
      if (base === 'dec' ? value < smallest || value > limit(false) : value > maskOf(width())) return false;
      use(value);
      return true;
    },
    memoryStore() {
      if (state.error) return;
      memory = [current(), ...memory].slice(0, MEMORY_LIMIT);
      commit();
    },
    memoryAdd: (index = 0) => changeMemory(index, 1n),
    memorySubtract: (index = 0) => changeMemory(index, -1n),
    memoryRecall(index = 0) {
      if (index >= 0 && index < memory.length) use(memory[index]);
    },
    memoryRemove(index) {
      memory = memory.filter((item, position) => position !== index);
    },
    memoryClear() { memory = []; },
    historyRecall() {},
    historyClear() {},
    view() {
      const value = state.error ? null : current();
      return {
        error: state.error,
        entry: null,
        value,
        expression: expressionTokens(),
        parentheses: state.levels.length - 1,
        base,
        word,
        width: width(),
        shiftMode,
        memory: [...memory],
        // The original offers no history in this mode.
        history: []
      };
    }
  });
}
