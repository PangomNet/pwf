import test from 'node:test';
import assert from 'node:assert/strict';
import { hasUnsavedChanges, initDialogs, openDialog } from '../pwf/src/js/dialog.js';

function fakeDialog({ controls = [], attributes = {} } = {}) {
  return {
    open: true,
    closed: 0,
    hasAttribute: (name) => name in attributes,
    getAttribute: (name) => attributes[name] ?? null,
    getBoundingClientRect: () => ({ left: 100, right: 300, top: 100, bottom: 300 }),
    querySelectorAll: () => controls,
    close() { this.closed += 1; this.open = false; },
    matches: (selector) => selector.startsWith('dialog'),
    closest(selector) {
      if (/^\[data-pwf-dialog-(open|close|maximize)\]$/.test(selector)) return null;
      if (selector.includes('data-pwf-confirm-dirty') && !('data-pwf-confirm-dirty' in attributes)) return null;
      if (selector.includes('data-pwf-dialog-backdrop-close') && !('data-pwf-dialog-backdrop-close' in attributes)) return null;
      return this;
    }
  };
}

function fakeRoot() {
  const listeners = new Map();
  return {
    listeners,
    addEventListener: (type, listener) => listeners.set(type, listener),
    removeEventListener: (type) => listeners.delete(type),
    emit(type, event) {
      let prevented = false;
      listeners.get(type)({ ...event, preventDefault: () => { prevented = true; } });
      return prevented;
    }
  };
}

const typed = { type: 'text', value: 'new', defaultValue: '' };
const outside = { clientX: 10, clientY: 10 };
const inside = { clientX: 200, clientY: 200 };

test('detects changed controls, including selects without a selected attribute', () => {
  const options = [{ selected: true, defaultSelected: false }, { selected: false, defaultSelected: false }];
  const select = { type: 'select-one', options, selectedIndex: 0 };
  assert.equal(hasUnsavedChanges(fakeDialog({ controls: [select] })), false);
  assert.equal(hasUnsavedChanges(fakeDialog({ controls: [{ ...select, selectedIndex: 1 }] })), true);
  assert.equal(hasUnsavedChanges(fakeDialog({ controls: [{ type: 'checkbox', checked: true, defaultChecked: false }] })), true);
  assert.equal(hasUnsavedChanges(fakeDialog({ controls: [typed] })), true);
});

test('a drag that starts inside and ends on the backdrop keeps the dialog open', () => {
  const root = fakeRoot();
  initDialogs(root);
  const dialog = fakeDialog({ attributes: { 'data-pwf-dialog-backdrop-close': '' } });
  root.emit('pointerdown', { target: dialog, ...inside });
  root.emit('click', { target: dialog, ...outside });
  assert.equal(dialog.closed, 0);
  root.emit('pointerdown', { target: dialog, ...outside });
  root.emit('click', { target: dialog, ...outside });
  assert.equal(dialog.closed, 1);
});

test('dirty dialogs ask before the backdrop, Escape, or a close request discards input', () => {
  const root = fakeRoot();
  const questions = [];
  let answer = false;
  const cleanup = initDialogs(root, { confirmDiscard: (message) => { questions.push(message); return answer; } });
  const dialog = fakeDialog({
    controls: [typed],
    attributes: { 'data-pwf-dialog-backdrop-close': '', 'data-pwf-confirm-dirty': 'Verwerfen?' }
  });

  root.emit('pointerdown', { target: dialog, ...outside });
  root.emit('click', { target: dialog, ...outside });
  assert.equal(root.emit('keydown', { key: 'Escape', target: dialog }), true);
  assert.equal(root.emit('cancel', { target: dialog }), true);
  assert.equal(dialog.closed, 0);
  assert.deepEqual(questions, ['Verwerfen?', 'Verwerfen?', 'Verwerfen?']);

  answer = true;
  root.emit('keydown', { key: 'Escape', target: dialog });
  assert.equal(dialog.closed, 1);

  cleanup();
  assert.equal(root.listeners.size, 0);
});

test('close controls honor the dirty guard', () => {
  const root = fakeRoot();
  let answer = false;
  initDialogs(root, { confirmDiscard: () => answer });
  const dialog = fakeDialog({ controls: [typed], attributes: { 'data-pwf-confirm-dirty': '' } });
  const button = { dataset: {}, closest: () => dialog };
  const target = { closest: (selector) => (selector === '[data-pwf-dialog-close]' ? button : null) };
  root.emit('click', { target });
  assert.equal(dialog.closed, 0);
  answer = true;
  root.emit('click', { target });
  assert.equal(dialog.closed, 1);
});

test('the maximize control toggles the dialog and reports its state', () => {
  const root = fakeRoot();
  initDialogs(root);
  const attributes = new Set();
  const pressed = [];
  const dialog = {
    toggleAttribute(name) {
      if (attributes.delete(name)) return false;
      attributes.add(name);
      return true;
    }
  };
  const button = { closest: () => dialog, setAttribute: (name, value) => pressed.push(`${name}=${value}`) };
  const target = { closest: (selector) => (selector === '[data-pwf-dialog-maximize]' ? button : null) };
  assert.equal(root.emit('click', { target }), true);
  assert.ok(attributes.has('data-pwf-maximized'));
  root.emit('click', { target });
  assert.equal(attributes.size, 0);
  assert.deepEqual(pressed, ['aria-pressed=true', 'aria-pressed=false']);
});

test('initial focus prefers content, then the dismissing action', () => {
  const focused = [];
  const element = (name) => ({ focus: () => focused.push(name), matches: () => false });
  const open = (found) => openDialog({
    showModal() {},
    querySelector(selector) {
      const key = selector.startsWith('[autofocus]') ? 'auto'
        : selector.startsWith('.pwf-dialog__body') ? 'body'
          : selector.startsWith('.pwf-dialog__footer') ? 'dismiss' : 'any';
      return found.includes(key) ? element(key) : null;
    }
  }, element('trigger'));
  open(['auto', 'body', 'dismiss', 'any']);
  open(['body', 'dismiss', 'any']);
  open(['dismiss', 'any']);
  open(['any']);
  assert.deepEqual(focused, ['auto', 'body', 'dismiss', 'any']);
});
