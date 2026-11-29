/**
 * The keyboard, mapped to the keys of the calculator. The layout follows the
 * Windows calculator, so habits carry over.
 */
const PLAIN = {
  Enter: 'equals', '=': 'equals', Backspace: 'backspace', Delete: 'clearEntry', Escape: 'clear', F9: 'negate',
  '+': 'plus', '-': 'minus', '*': 'multiply', '/': 'divide', '%': 'percent',
  r: 'reciprocal', R: 'reciprocal', q: 'square', Q: 'square', '@': 'sqrt',
  ',': 'decimal', '.': 'decimal'
};
/** Keys of the scientific mode, as in the Windows calculator. */
const SCIENTIFIC = {
  s: 'sin', o: 'cos', t: 'tan', S: 'asin', O: 'acos', T: 'atan', '!': 'factorial', '^': 'power', y: 'power', Y: 'yroot',
  '(': 'openParenthesis', ')': 'closeParenthesis', p: 'pi', l: 'log', n: 'ln', N: 'powe', x: 'exponentEntry',
  d: 'mod', '%': 'mod', v: 'fe', '|': 'abs', '#': 'cube', '[': 'floor', ']': 'ceil', F3: 'angleDeg', F4: 'angleRad', F5: 'angleGrad'
};
/** Keys of the programmer mode; A to F are digits there. */
const PROGRAMMER = {
  '&': 'and', '|': 'or', '^': 'xor', '~': 'not', '<': 'shiftLeft', '>': 'shiftRight', '%': 'mod',
  '(': 'openParenthesis', ')': 'closeParenthesis',
  F2: 'wordDword', F3: 'wordWord', F4: 'wordByte', F12: 'wordQword', F5: 'baseHex', F6: 'baseDec', F7: 'baseOct', F8: 'baseBin'
};
/** Alt and a digit switch the mode, as in the Windows calculator. */
const WITH_ALT = { 1: 'mode:standard', 2: 'mode:scientific', 3: 'mode:graphing', 4: 'mode:programmer', 5: 'mode:date' };
const WITH_CONTROL = { m: 'memoryStore', p: 'memoryAdd', q: 'memorySubtract', h: 'history' };
/** These would take over reload and the address bar, so only a window of its own uses them. */
const WINDOW_ONLY = { r: 'memoryRecall', l: 'memoryClear' };

/**
 * @param {{ key: string, ctrlKey?: boolean, metaKey?: boolean, altKey?: boolean,
 *   shiftKey?: boolean, getModifierState?: (name: string) => boolean }} event
 * @param {{ ownWindow?: boolean, mode?: 'standard'|'scientific'|'programmer'|'converter' }} [options]
 * @returns {string|null} a key name, a digit as "digit:5", or null
 */
export function keyAction(event, { ownWindow = false, mode = 'standard' } = {}) {
  // AltGr, used for @ on German keyboards, reports Control and Alt.
  const altGraph = Boolean(event.getModifierState?.('AltGraph')) || Boolean(event.ctrlKey && event.altKey);
  if (!altGraph) {
    if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && Object.hasOwn(WITH_ALT, event.key)) return WITH_ALT[event.key];
    if (event.altKey || event.metaKey) return null;
    if (event.ctrlKey) {
      const letter = event.key.toLowerCase();
      if (event.shiftKey) return letter === 'd' ? 'historyClear' : null;
      return WITH_CONTROL[letter] || (ownWindow && WINDOW_ONLY[letter]) || null;
    }
  }
  if (/^\d$/.test(event.key)) return `digit:${event.key}`;
  if (mode === 'scientific' && Object.hasOwn(SCIENTIFIC, event.key)) return SCIENTIFIC[event.key];
  if (mode === 'programmer') {
    if (/^[a-f]$/i.test(event.key)) return `digit:${event.key.toUpperCase()}`;
    if (Object.hasOwn(PROGRAMMER, event.key)) return PROGRAMMER[event.key];
    // F5 to F8 choose the base here; the other letters of the standard mode do nothing.
    if (/^[rq@]$/i.test(event.key) || event.key === ',' || event.key === '.') return null;
  }
  return Object.hasOwn(PLAIN, event.key) ? PLAIN[event.key] : null;
}
