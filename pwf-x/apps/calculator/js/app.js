/** The calculator window: keys, display, history and memory, and settings. */
import { createPreferenceController, createThemeManager, createThemePicker, initPreferenceControls, initPwf, openDialog, selectTab } from '../../../../dist/pwf.js';
import { themeCatalog } from '../../../../dist/theme-catalog.js';
import { createTranslator, detectLanguage, initLanguageControls } from '../../../../dist/language.js';
import { ACTIONS, KEYS_ON_ERROR, SECOND_KEYS, trigonometryFace, trigonometryKey } from './actions.js';
import { initConverterView } from './converter-view.js';
import { initDateView } from './date-view.js';
import { createCalculator } from './engine.js';
import { initGraphView } from './graph-view.js';
import { BASES, createProgrammerCalculator } from './programmer.js';
import { CATEGORIES } from './units-data.js';
import { ANGLE_UNITS, createScientificCalculator } from './scientific.js';
import { SEPARATORS, formatEntry, formatExpression, formatInteger, formatNumber, readExpression, readNumber } from './format.js';
import { keyAction } from './keys.js';
import { STRINGS } from './strings.js';

const storage = (() => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
})();

const { language } = detectLanguage({ available: Object.keys(STRINGS), fallback: 'en', storage });
const t = createTranslator(STRINGS[language]);
const separators = SEPARATORS[language];

const root = document.documentElement;
const $ = (selector) => document.querySelector(selector);

function translate() {
  root.lang = language;
  document.title = t('appName');
  document.querySelectorAll('[data-text]').forEach((node) => { node.textContent = t(node.dataset.text); });
  document.querySelectorAll('[data-label]').forEach((node) => {
    node.setAttribute('aria-label', t(node.dataset.label));
    if (node.matches('button')) node.title = t(node.dataset.label);
  });
  document.querySelectorAll('[data-key="decimal"]').forEach((node) => { node.textContent = separators.decimal; });
}

translate();
initPwf();
initLanguageControls(document, { language, storage });

const preferences = createPreferenceController({ root, storage });
preferences.apply();
initPreferenceControls(document, { controller: preferences });

// Themes and variants come from the core. ?theme= and ?variant= preview one.
const themes = createThemeManager({ root, document });
themeCatalog().forEach((theme) => themes.register(theme));
const address = new URLSearchParams(location.search);
createThemePicker(document, { manager: themes, language, storage, theme: address.get('theme'), variant: address.get('variant') ?? undefined });

// History and memory are kept only while the calculator is open; each mode has
// its own, as on the original.
const MODES = { standard: createCalculator(), scientific: createScientificCalculator(), programmer: createProgrammerCalculator() };
/** Modes with a window of their own, besides the calculators. */
const OTHER_MODES = ['graphing', 'date', ...CATEGORIES.map((category) => `convert-${category.id}`)];
const isMode = (name) => Object.hasOwn(MODES, name) || OTHER_MODES.includes(name);
const MODE_KEY = 'pwf-calculator.mode';
let mode = 'standard';
let calculator = MODES[mode];
const toggles = { second: false, trigSecond: false, hyperbolic: false, bitKeypad: false };
const display = $('[data-display]');
const expression = $('[data-expression]');
const lists = { history: $('[data-list="history"]'), memory: $('[data-list="memory"]') };
const panel = $('#panel');
const announcement = $('[data-announce]');
const errorText = (code) => t(`error${code[0].toUpperCase()}${code.slice(1)}`);

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className, text, label, onClick) {
  const node = element('button', className, text);
  node.type = 'button';
  if (label) node.setAttribute('aria-label', label);
  node.addEventListener('click', onClick);
  return node;
}

/** Shrink long numbers until they fit into one line. */
function fit() {
  display.style.fontSize = '';
  const available = display.clientWidth;
  if (!available || display.scrollWidth <= available) return;
  const size = Number.parseFloat(getComputedStyle(display).fontSize);
  display.style.fontSize = `${Math.floor(size * (available / display.scrollWidth) * 0.98)}px`;
}

/** How the current mode writes numbers. */
const numberStyle = () => {
  const view = calculator.view();
  return { precision: view.digits, exponential: view.exponentNotation, base: view.base, width: view.width };
};

/** A number of the current mode; group false leaves out the separators. */
function write(value, { group = true } = {}) {
  const view = calculator.view();
  const marks = group ? separators : { ...separators, group: '' };
  return typeof value === 'bigint' ? formatInteger(value, view.base, view.width, marks) : formatNumber(value, marks, numberStyle());
}

function renderHistory(items) {
  lists.history.replaceChildren(...items.map((item, index) => {
    const line = formatExpression(item.expression, separators, numberStyle());
    const result = write(item.result);
    const entry = element('li');
    const use = button('pwf-calc__record', undefined, t('useResult', { expression: line, result }), () => {
      calculator.historyRecall(index);
      closeSheet();
      render();
    });
    use.append(element('span', 'pwf-calc__record-line', line), element('span', 'pwf-calc__record-value', result));
    entry.append(use);
    return entry;
  }));
}

/** Focus the same row button again after the list was built anew. */
function keepFocus(index, action) {
  const rows = lists.memory.children;
  const row = rows[Math.min(index, rows.length - 1)];
  (row?.querySelector(`[data-item="${action}"]`) || $('#tab-memory')).focus();
}

function renderMemory(items) {
  lists.memory.replaceChildren(...items.map((value, index) => {
    const text = write(value);
    const entry = element('li', 'pwf-calc__stored');
    const use = button('pwf-calc__record', undefined, t('useMemory', { value: text }), () => {
      calculator.memoryRecall(index);
      closeSheet();
      render();
    });
    use.append(element('span', 'pwf-calc__record-value', text));
    const tools = element('span', 'pwf-calc__tools');
    for (const [action, sign, label, run] of [
      ['clear', 'MC', 'itemClear', () => calculator.memoryRemove(index)],
      ['add', 'M+', 'itemAdd', () => calculator.memoryAdd(index)],
      ['subtract', 'M−', 'itemSubtract', () => calculator.memorySubtract(index)]
    ]) {
      const tool = button('pwf-button pwf-button--quiet pwf-calc__tool', sign, t(label), () => {
        run();
        render();
        keepFocus(index, action);
      });
      tool.dataset.item = action;
      tools.append(tool);
    }
    entry.append(use, tools);
    return entry;
  }));
}

let shownLists = { history: '', memory: '' };

function render() {
  const view = calculator.view();
  const text = view.error ? errorText(view.error)
    : view.entry === null ? write(view.value) : formatEntry(view.entry, separators);
  display.textContent = text;
  display.classList.toggle('pwf-calc__result--error', Boolean(view.error));
  expression.textContent = formatExpression(view.expression, separators, numberStyle());
  // The newest part of a long calculation stays visible.
  expression.scrollLeft = expression.scrollWidth;

  const empty = { memoryClear: !view.memory.length, memoryRecall: !view.memory.length, memoryShow: !view.memory.length };
  document.querySelectorAll('[data-key]').forEach((key) => {
    const name = key.dataset.key;
    const disabled = Boolean(empty[name]) || (Boolean(view.error) && !name.startsWith('digit:') && !KEYS_ON_ERROR.includes(name));
    // A focused key must not lose the focus, so it is only marked as disabled.
    key.setAttribute('aria-disabled', String(disabled));
  });

  // Lists are rebuilt only when they changed, so focus and scrolling stay.
  const signature = {
    history: `${mode}:${view.history.length}:${view.history.map((item) => formatExpression(item.expression, separators, numberStyle())).join('|')}`,
    memory: `${mode}:${view.memory.map((value) => write(value)).join('|')}`
  };
  if (signature.history !== shownLists.history) renderHistory(view.history);
  if (signature.memory !== shownLists.memory) renderMemory(view.memory);
  shownLists = signature;
  for (const kind of ['history', 'memory']) {
    $(`[data-empty="${kind}"]`).hidden = view[kind].length > 0;
    $(`[data-clear="${kind}"]`).hidden = view[kind].length === 0;
  }
  if (mode === 'scientific') renderScientific(view);
  if (mode === 'programmer') renderProgrammer(view);
  fit();
}

const bitPanel = $('[data-bits]');
function buildBits() {
  // Sixteen groups of four bits, the highest first.
  for (let group = 15; group >= 0; group -= 1) {
    const nibble = element('div', 'pwf-calc__nibble');
    for (let bit = group * 4 + 3; bit >= group * 4; bit -= 1) {
      const toggle = button('pwf-calc__bit', '0', undefined, () => {
        calculator.toggleBit(bit);
        render();
      });
      toggle.dataset.bit = bit;
      nibble.append(toggle);
    }
    nibble.append(element('small', undefined, String(group * 4)));
    bitPanel.append(nibble);
  }
}

function renderProgrammer(view) {
  for (const base of Object.keys(BASES)) {
    $(`[data-radix="${base}"]`).textContent = view.error ? '' : formatInteger(view.value, base, view.width, separators);
    $(`[data-key="base${base[0].toUpperCase()}${base.slice(1)}"]`).setAttribute('aria-pressed', String(view.base === base));
  }
  $('[data-key="nextWord"]').textContent = view.word.toUpperCase();
  for (const name of ['arithmetic', 'logical', 'rotate', 'carry']) {
    $(`[data-key="shift${name[0].toUpperCase()}${name.slice(1)}"]`).setAttribute('aria-pressed', String(view.shiftMode === name));
  }
  // Digits that do not belong to the base stay visible but off.
  document.querySelectorAll('.pwf-calc__keys--programmer [data-key^="digit:"]').forEach((key) => {
    const off = Number.parseInt(key.dataset.key.slice(6), 16) >= BASES[view.base];
    key.setAttribute('aria-disabled', String(off));
  });
  bitPanel.querySelectorAll('[data-bit]').forEach((toggle) => {
    const bit = Number(toggle.dataset.bit);
    const set = !view.error && bit < view.width && Boolean((view.value >> BigInt(bit)) & 1n);
    toggle.textContent = set ? '1' : '0';
    toggle.disabled = bit >= view.width;
    toggle.setAttribute('aria-pressed', String(set));
    toggle.setAttribute('aria-label', t('bitLabel', { bit, value: set ? 1 : 0 }));
  });
  $('.pwf-calc__keys--programmer').hidden = toggles.bitKeypad;
  bitPanel.hidden = !toggles.bitKeypad;
  $('.pwf-calc__keys--programmer [data-parentheses]').textContent = view.parentheses || '';
  swapClear('.pwf-calc__keys--programmer', view);
}

/** One place for CE and C: CE while a number is typed. */
function swapClear(keypad, view) {
  const typing = !view.error && (view.entry !== null && view.entry !== undefined);
  const pad = $(keypad);
  pad.querySelector('[data-key="clearEntry"]').hidden = !typing;
  pad.querySelector('[data-key="clear"]').hidden = typing;
}

function renderScientific(view) {
  const angle = $('[data-key="angle"]');
  angle.textContent = view.angle.toUpperCase();
  angle.setAttribute('aria-label', t(`angle${view.angle[0].toUpperCase()}${view.angle.slice(1)}`));
  $('[data-key="fe"]').setAttribute('aria-pressed', String(view.exponentNotation));
  $('.pwf-calc__keys--scientific [data-parentheses]').textContent = view.parentheses || '';
  swapClear('.pwf-calc__keys--scientific', view);
}

/** Keys with a second function show the one that is active. */
function showFaces() {
  document.querySelectorAll('[data-second-row]').forEach((node) => {
    const { key, face, label } = SECOND_KEYS[Number(node.dataset.secondRow)][toggles.second ? 1 : 0];
    node.dataset.key = key;
    node.textContent = face;
    node.setAttribute('aria-label', t(label));
    node.title = t(label);
  });
  const state = { second: toggles.trigSecond, hyperbolic: toggles.hyperbolic };
  document.querySelectorAll('[data-trig]').forEach((node) => {
    node.dataset.key = trigonometryKey(node.dataset.trig, state);
    node.textContent = trigonometryFace(node.dataset.trig, state);
  });
  for (const name of Object.keys(toggles)) $(`[data-key="${name}"]`).setAttribute('aria-pressed', String(toggles[name]));
}

const region = /-(US|LR|FM|MH|PW)\b/.test((navigator.languages || [navigator.language]).join(' ').split(' ')[0] || '') ? 'us' : 'metric';
const viewRoot = (name) => $(`[data-view="${name}"]`);
// The other windows are built when they are first opened.
const built = {};
const otherView = (kind) => (built[kind] ??= {
  converter: () => initConverterView(viewRoot('converter'), { t, language, separators, region }),
  date: () => initDateView(viewRoot('date'), { t, language }),
  graph: () => initGraphView(viewRoot('graph'), { t, language })
}[kind]());
let shownView = 'calculator';

const categoryOf = (name) => CATEGORIES.find((category) => `convert-${category.id}` === name);
const modeName = (name) => categoryOf(name)?.names[language] ?? t(name);

function chooseMode(name, { store = true } = {}) {
  if (!isMode(name)) return;
  mode = name;
  shownView = Object.hasOwn(MODES, name) ? 'calculator' : categoryOf(name) ? 'converter' : name === 'graphing' ? 'graph' : 'date';
  document.querySelectorAll('[data-view]').forEach((node) => { node.hidden = node.dataset.view !== shownView; });
  document.querySelectorAll('[data-choose-mode]').forEach((node) => node.setAttribute('aria-current', String(node.dataset.chooseMode === name)));
  $('[data-mode-title]').textContent = modeName(name);
  const shell = $('.pwf-calc');
  shell.dataset.panel = shownView === 'calculator' ? 'on' : 'off';
  shell.dataset.history = name === 'programmer' ? 'off' : 'on';
  if (shownView !== 'calculator') closeSheet();
  if (store) {
    try {
      storage?.setItem(MODE_KEY, name);
    } catch { /* The choice then lasts for this visit. */ }
  }
  if (shownView === 'calculator') {
    calculator = MODES[name];
    document.querySelectorAll('[data-mode]').forEach((node) => { node.hidden = node.dataset.mode !== name; });
    if (name === 'programmer') selectTab($('#tab-memory'));
    render();
  } else if (shownView === 'converter') {
    otherView('converter').show(categoryOf(name).id);
  } else {
    otherView(shownView).show();
  }
}

// History and memory stand beside the keys in a wide window, and come up as a
// sheet over them in a narrow one.
const wide = window.matchMedia('(min-width: 42rem)');
function arrangePanel() {
  if (panel.open) panel.close();
  // Setting the attribute opens it in place without taking the focus.
  if (wide.matches) panel.setAttribute('open', '');
}
function closeSheet() {
  if (!wide.matches && panel.open) panel.close();
}
function showPanel(tab) {
  selectTab($(`#tab-${tab}`));
  if (!wide.matches && !panel.open) openDialog(panel);
  $(`#tab-${tab}`).focus();
}
wide.addEventListener('change', arrangePanel);
arrangePanel();

const menus = () => [...document.querySelectorAll('.pwf-calc__menu[open]')];

function perform(name) {
  if (shownView === 'converter') {
    otherView('converter').perform(name);
    return;
  }
  if (shownView !== 'calculator') return;
  if (name === 'history' && mode === 'programmer') return;
  if (name === 'history') { showPanel('history'); return; }
  if (name === 'memoryShow') { showPanel('memory'); return; }
  if (Object.hasOwn(toggles, name)) {
    toggles[name] = !toggles[name];
    showFaces();
    if (name !== 'bitKeypad') return;
  } else {
    if (name.startsWith('digit:')) calculator.digit(name.slice(6));
    else if (name === 'angle') calculator.setAngle(ANGLE_UNITS[(ANGLE_UNITS.indexOf(calculator.view().angle) + 1) % ANGLE_UNITS.length]);
    else if (name.startsWith('angle')) calculator.setAngle(name.slice(5).toLowerCase());
    else ACTIONS[name]?.(calculator);
    // A function chosen from a menu closes it.
    menus().forEach((menu) => menu.removeAttribute('open'));
  }
  render();
}

document.querySelectorAll('[data-choose-mode]').forEach((node) => { node.textContent = modeName(node.dataset.chooseMode); });
document.querySelectorAll('[data-choose-mode]').forEach((node) => node.addEventListener('click', () => {
  chooseMode(node.dataset.chooseMode);
  $('#modes').close();
}));
// Only one menu is open, and a click elsewhere closes it.
document.addEventListener('click', (event) => {
  menus().filter((menu) => !menu.contains(event.target)).forEach((menu) => menu.removeAttribute('open'));
});

document.addEventListener('click', (event) => {
  const key = event.target.closest('[data-key]');
  if (key && key.getAttribute('aria-disabled') !== 'true') perform(key.dataset.key);
});
$('[data-clear="history"]').addEventListener('click', () => {
  calculator.historyClear();
  render();
  $('#tab-history').focus();
});
$('[data-clear="memory"]').addEventListener('click', () => {
  calculator.memoryClear();
  render();
  $('#tab-memory').focus();
});

function flash(name) {
  const key = $(`[data-key="${name.startsWith('digit:') ? name.slice(6) : name}"]`) || $(`[data-key="${name}"]`);
  if (!key) return;
  key.setAttribute('data-pressed', '');
  window.setTimeout(() => key.removeAttribute('data-pressed'), 120);
}

const ownWindow = () => window.matchMedia('(display-mode: standalone)').matches;

// Enter presses a calculator key only right after the focus was moved to it with
// Tab. Otherwise, as after a click or while typing, it means "equals".
// (:focus-visible cannot tell: it starts to match as soon as any key is pressed.)
let tabbing = false;
let chosenKey = null;
document.addEventListener('keydown', (event) => { tabbing = event.key === 'Tab'; }, true);
document.addEventListener('pointerdown', () => { tabbing = false; chosenKey = null; }, true);
document.addEventListener('focusin', (event) => { chosenKey = tabbing ? event.target : null; });

document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.isComposing) return;
  // Dialogs keep their own keys.
  if (document.querySelector('dialog:modal')) return;
  const open = menus();
  if (event.key === 'Escape' && open.length) {
    // Escape closes the menu first; it does not clear the calculation.
    open[0].querySelector('summary').focus();
    open.forEach((menu) => menu.removeAttribute('open'));
    return;
  }
  const name = keyAction(event, { ownWindow: ownWindow(), mode: shownView === 'converter' ? 'converter' : mode });
  if (!name) return;
  // Switching the mode works from everywhere.
  if (name.startsWith('mode:')) {
    event.preventDefault();
    chooseMode(name.slice(5));
    return;
  }
  // Date and graph are made of ordinary fields, which keep their keys.
  if (shownView === 'date' || shownView === 'graph') return;
  const focused = event.target;
  if (focused.closest?.('select, input, textarea')) return;
  if (event.key === 'Enter') {
    // Other buttons and links always keep Enter.
    const control = focused.closest?.('button, a[href], summary');
    if (control && (!control.matches('[data-key]') || control === chosenKey)) return;
  }
  event.preventDefault();
  if (event.key !== 'Enter') chosenKey = null;
  flash(name);
  perform(name);
});

function announce(message) {
  announcement.textContent = '';
  window.setTimeout(() => { announcement.textContent = message; }, 50);
}

// Copy and paste through the browser's own events need no permission.
document.addEventListener('copy', (event) => {
  if (String(window.getSelection()) || event.target.closest?.('input, textarea')) return;
  if (shownView === 'graph') return;
  let text;
  if (shownView === 'calculator') {
    const view = calculator.view();
    if (view.error) return;
    text = view.entry === null ? write(view.value, { group: false }) : formatEntry(view.entry, { ...separators, group: '' });
  } else {
    text = otherView(shownView).copy();
  }
  event.clipboardData.setData('text/plain', text);
  event.preventDefault();
  announce(t('copied'));
});
document.addEventListener('paste', (event) => {
  if (event.target.closest?.('input, textarea') || document.querySelector('dialog:modal')) return;
  if (shownView === 'date' || shownView === 'graph') return;
  event.preventDefault();
  const clipboard = event.clipboardData.getData('text/plain');
  // The programmer mode reads whole numbers in its current base.
  const number = mode === 'programmer' && shownView === 'calculator' ? clipboard : readNumber(clipboard, separators);
  const target = shownView === 'converter' ? otherView('converter') : calculator;
  if (number === null && shownView === 'calculator' && mode !== 'programmer') {
    const steps = readExpression(clipboard, separators, { parentheses: mode === 'scientific' });
    if (steps) {
      for (const step of steps) {
        if ('number' in step) calculator.paste(step.number);
        else if (!calculator.view().error || step.key === 'equals') ACTIONS[step.key](calculator);
      }
      render();
      return;
    }
  }
  if (number === null || !target.paste(number)) {
    announce(t('pasteFailed'));
    return;
  }
  if (shownView === 'calculator') render();
});

new ResizeObserver(fit).observe($('.pwf-calc__screen'));
const remembered = (() => {
  try {
    return storage?.getItem(MODE_KEY);
  } catch {
    return null;
  }
})();
const wantedMode = address.get('mode') || remembered;
buildBits();
showFaces();
chooseMode(isMode(wantedMode) ? wantedMode : 'standard', { store: false });
root.setAttribute('data-ready', '');

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => { /* The calculator then needs a connection to start. */ });
}
