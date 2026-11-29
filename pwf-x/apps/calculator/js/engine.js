/**
 * The standard calculator as a state machine without DOM, language, or storage.
 * Operations run in the order they are typed: 2 + 3 × 4 is 20.
 *
 * Expressions are lists of tokens, so the interface can write them in any
 * language: { num }, { op }, { fn, arg }, and { equals: true }.
 */
import {
  CalcError, HUNDRED, ONE, ZERO,
  add, divide, multiply, negate, parse, squareRoot, subtract
} from './rational.js';

/** Digits that can be typed, and that a result is shown with. */
export const MAX_DIGITS = 16;
const HISTORY_LIMIT = 100;
const MEMORY_LIMIT = 100;

const OPERATIONS = { '+': add, '-': subtract, '*': multiply, '/': divide };
const FUNCTIONS = {
  reciprocal: (value) => divide(ONE, value),
  square: (value) => multiply(value, value),
  sqrt: squareRoot,
  negate
};

const initial = () => ({
  // 'typing': entry holds typed text. 'result': value holds a computed or
  // recalled number. 'pending': an operator waits for its second number.
  phase: 'result',
  entry: '0',
  value: ZERO,
  // How the current number came to be, such as sqr(5).
  term: null,
  chain: [],
  accumulator: null,
  operator: null,
  done: false,
  repeat: null,
  error: null
});

const countDigits = (entry) => entry.replace(/^-?(0\.0*|0$)?/, '').replace('.', '').length;
const fromEntry = (entry) => parse(entry.endsWith('.') ? entry.slice(0, -1) : entry);

export function createCalculator() {
  let state = initial();
  let memory = [];
  let history = [];

  const current = () => {
    if (state.phase === 'typing') return fromEntry(state.entry);
    return state.phase === 'pending' ? state.accumulator : state.value;
  };
  const term = () => state.term || { num: current() };

  const clear = () => { state = initial(); };

  /** Leave a finished calculation behind; its result stays the current number. */
  function reopen() {
    if (!state.done) return;
    Object.assign(state, { done: false, chain: [], accumulator: null, operator: null });
  }

  function show(value, source = null) {
    Object.assign(state, { phase: 'result', value, term: source });
  }

  /** Run a calculation; a failure becomes the error state of the display. */
  function attempt(expression, work) {
    try {
      work();
    } catch (error) {
      if (!(error instanceof CalcError)) throw error;
      state = { ...initial(), error: error.code, chain: expression };
    }
  }

  function startEntry() {
    if (state.error) clear();
    if (state.done) {
      // The finished expression goes; = may still repeat the last operation.
      const { repeat } = state;
      reopen();
      state.repeat = repeat;
    }
    if (state.phase !== 'typing') Object.assign(state, { phase: 'typing', entry: '0', term: null });
  }

  function digit(figure) {
    if (!/^\d$/.test(figure)) return;
    startEntry();
    if (state.entry === '0') state.entry = figure;
    else if (state.entry === '-0') state.entry = `-${figure}`;
    else if (countDigits(state.entry) < MAX_DIGITS) state.entry += figure;
  }

  function decimal() {
    startEntry();
    if (!state.entry.includes('.')) state.entry += '.';
  }

  function operator(symbol) {
    if (state.error || !Object.hasOwn(OPERATIONS, symbol)) return;
    reopen();
    state.repeat = null;
    if (state.phase === 'pending') {
      state.chain = [...state.chain.slice(0, -1), { op: symbol }];
      state.operator = symbol;
      return;
    }
    const operand = current();
    const written = [...state.chain, term()];
    attempt([...written, { op: symbol }], () => {
      const total = state.operator ? OPERATIONS[state.operator](state.accumulator, operand) : operand;
      let chain = [...written, { op: symbol }];
      if (state.operator) {
        // Without precedence, as in the Windows calculator, the operator
        // completes the calculation before it, and a new one starts with the result.
        record([...written, { equals: true }], total);
        chain = [{ num: total }, { op: symbol }];
      }
      Object.assign(state, { accumulator: total, operator: symbol, chain, value: total, term: null, phase: 'pending' });
    });
  }

  function record(expression, result) {
    history = [{ expression, result }, ...history].slice(0, HISTORY_LIMIT);
  }

  function finish(expression, work) {
    attempt(expression, () => {
      const result = work();
      record(expression, result);
      Object.assign(state, { chain: expression, done: true, accumulator: null, operator: null });
      show(result);
    });
  }

  function equals() {
    if (state.error) { clear(); return; }
    const end = { equals: true };
    if (state.operator && !state.done) {
      const { operator: symbol, accumulator } = state;
      // "5 + =" uses the number on the display for both sides.
      const operand = current();
      state.repeat = { operator: symbol, operand };
      finish([...state.chain, term(), end], () => OPERATIONS[symbol](accumulator, operand));
      return;
    }
    const left = current();
    const { repeat } = state;
    if (repeat) {
      const start = state.done ? { num: left } : term();
      finish([start, { op: repeat.operator }, { num: repeat.operand }, end], () => OPERATIONS[repeat.operator](left, repeat.operand));
    } else {
      finish([state.done ? { num: left } : term(), end], () => left);
    }
  }

  /** a + b % adds b percent of a; for × and ÷ it stands for b / 100. */
  function percent() {
    if (state.error) return;
    reopen();
    if (!state.operator) {
      show(ZERO, { num: ZERO });
      return;
    }
    const operand = current();
    attempt([...state.chain, term()], () => {
      const base = state.operator === '+' || state.operator === '-' ? multiply(state.accumulator, operand) : operand;
      const result = divide(base, HUNDRED);
      show(result, { num: result });
    });
  }

  function unary(name) {
    if (state.error || !Object.hasOwn(FUNCTIONS, name)) return;
    const operand = current();
    const source = { fn: name, arg: state.done ? { num: operand } : term() };
    reopen();
    attempt([...state.chain, source], () => show(FUNCTIONS[name](operand), source));
  }

  function toggleSign() {
    if (state.error) return;
    if (state.phase === 'typing') {
      if (state.entry === '0') return;
      state.entry = state.entry.startsWith('-') ? state.entry.slice(1) : `-${state.entry}`;
      return;
    }
    if (current().n !== 0n) unary('negate');
  }

  function backspace() {
    if (state.error) { clear(); return; }
    if (state.done) { reopen(); state.repeat = null; return; }
    if (state.phase !== 'typing') return;
    const rest = state.entry.slice(0, -1);
    state.entry = rest === '' || rest === '-' || rest === '-0' ? '0' : rest;
  }

  function clearEntry() {
    if (state.error || state.done) { clear(); return; }
    Object.assign(state, { phase: 'typing', entry: '0', term: null });
  }

  /** Take over a number from the memory, the history, or the clipboard. */
  function use(value) {
    if (state.error) clear();
    reopen();
    show(value);
  }

  /** Paste a number written with "." as decimal separator. */
  function paste(text) {
    let value;
    try {
      value = parse(text);
    } catch (error) {
      if (error instanceof CalcError) return false;
      throw error;
    }
    const plain = /^-?(0|[1-9]\d*)(\.\d+)?$/.test(text) && countDigits(text) <= MAX_DIGITS;
    if (!plain) {
      use(value);
      return true;
    }
    startEntry();
    state.entry = text;
    return true;
  }

  /** After a memory key the next digit starts a new number. */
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
    attempt([], () => {
      const next = work(memory[index], operand);
      memory = memory.map((item, position) => (position === index ? next : item));
    });
  }

  const press = {
    digit,
    decimal,
    operator,
    equals,
    percent,
    unary,
    negate: toggleSign,
    backspace,
    clearEntry,
    clear,
    paste,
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
      state = { ...initial(), value: item.result, chain: item.expression, done: true };
    },
    historyClear() { history = []; }
  };

  return Object.freeze({
    ...press,
    /** What the display shows now. */
    view() {
      const pendingTerm = !state.done && !state.error && state.phase === 'result' && state.term ? [state.term] : [];
      return {
        error: state.error,
        // Typed text while typing, otherwise the number itself.
        entry: !state.error && state.phase === 'typing' ? state.entry : null,
        value: state.error ? null : current(),
        expression: [...state.chain, ...pendingTerm],
        memory: [...memory],
        history: [...history]
      };
    }
  });
}
