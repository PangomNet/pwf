import test from 'node:test';
import assert from 'node:assert/strict';
import { createPreferenceController } from '../pwf/src/js/preferences.js';
import { initPreferenceControls } from '../pwf/src/js/preference-controls.js';

function fakeControl({ pref, value, off, tagName = 'BUTTON', type = 'button', current = '' }) {
  const attributes = {};
  const control = {
    tagName,
    type,
    value: current,
    checked: false,
    dataset: { pwfPref: pref, ...(value && { pwfPrefValue: value }), ...(off && { pwfPrefOff: off }) },
    events: [],
    setAttribute: (name, next) => { attributes[name] = next; },
    attribute: (name) => attributes[name],
    dispatchEvent(event) { this.events.push(event.detail); }
  };
  control.closest = () => control;
  return control;
}

function setup(controls) {
  const listeners = new Map();
  const container = { hidden: true };
  const output = { textContent: '' };
  const root = {
    querySelectorAll: (selector) => (selector.includes('container') ? [container] : selector.includes('pref-output') ? [output] : controls),
    addEventListener: (type, listener) => listeners.set(type, listener),
    removeEventListener: (type) => listeners.delete(type)
  };
  const applied = { dataset: {}, style: { setProperty() {} } };
  const controller = createPreferenceController({ root: applied });
  const cleanup = initPreferenceControls(root, { controller });
  return { listeners, container, output, controller, applied, cleanup, emit: (type, target) => listeners.get(type)({ target }) };
}

test('footer buttons and dialog controls share one state', () => {
  const dark = fakeControl({ pref: 'colorScheme', value: 'dark' });
  const select = fakeControl({ pref: 'colorScheme', tagName: 'SELECT', type: 'select-one' });
  const contrast = fakeControl({ pref: 'contrast', value: 'more', off: 'standard' });
  const checkbox = fakeControl({ pref: 'contrast', tagName: 'INPUT', type: 'checkbox' });
  const scale = fakeControl({ pref: 'scale', tagName: 'INPUT', type: 'range' });
  const page = setup([dark, select, contrast, checkbox, scale]);

  assert.equal(page.container.hidden, false);
  assert.equal(select.value, 'auto');

  page.emit('click', dark);
  assert.equal(select.value, 'dark');
  assert.equal(dark.attribute('aria-pressed'), 'true');
  assert.equal(page.applied.dataset.pwfColorScheme, 'dark');

  page.emit('click', contrast);
  assert.equal(checkbox.checked, true);
  page.emit('click', contrast);
  assert.equal(checkbox.checked, false);
  assert.equal(page.controller.read().contrast, 'standard');

  checkbox.checked = true;
  page.emit('change', checkbox);
  assert.equal(contrast.attribute('aria-pressed'), 'true');

  // Dragging previews the number without rescaling; releasing applies it.
  scale.value = '1.25';
  page.emit('input', scale);
  assert.equal(page.controller.read().scale, 1);
  assert.equal(page.output.textContent, '125 %');
  assert.equal(scale.value, '1.25');
  page.emit('change', scale);
  assert.equal(page.controller.read().scale, 1.25);
  assert.equal(page.controller.read().colorScheme, 'dark');
  assert.equal(scale.events.at(-1).key, 'scale');
});

test('external changes can be re-rendered and listeners removed', () => {
  const light = fakeControl({ pref: 'colorScheme', value: 'light' });
  const page = setup([light]);
  page.controller.set({ colorScheme: 'light' });
  page.cleanup.sync();
  assert.equal(light.attribute('aria-pressed'), 'true');
  page.cleanup();
  assert.equal(page.listeners.size, 0);
});

test('requires a controller', () => {
  assert.throws(() => initPreferenceControls({}), TypeError);
});

test('theme variants resolve to a listed value', async () => {
  const { getThemeVariant } = await import('../pwf/src/js/theme-manager.js');
  const manifest = { variants: [{ id: 'a' }, { id: 'b' }] };
  assert.equal(getThemeVariant(manifest, 'b'), 'b');
  assert.equal(getThemeVariant(manifest, 'unknown'), 'a');
  assert.equal(getThemeVariant(manifest), 'a');
  assert.equal(getThemeVariant({}, 'a'), null);
});
