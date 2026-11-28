import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPreferences, createPreferenceController, normalizePreferences } from '../pwf/src/js/preferences.js';

function fakeRoot() {
  const properties = new Map();
  return {
    dataset: {},
    style: {
      setProperty(name, value) { properties.set(name, value); },
      getPropertyValue(name) { return properties.get(name); }
    }
  };
}

test('normalizes untrusted preferences and clamps scale', () => {
  assert.deepEqual(normalizePreferences({
    colorScheme: 'neon', contrast: 'more', motion: 'reduce', scale: 9
  }), {
    colorScheme: 'auto', contrast: 'more', motion: 'reduce', scale: 1.5
  });
});

test('applies preferences without persistence', () => {
  const root = fakeRoot();
  const applied = applyPreferences({ colorScheme: 'dark', scale: 1.2 }, root);
  assert.equal(root.dataset.pwfColorScheme, 'dark');
  assert.equal(root.dataset.pwfContrast, 'auto');
  assert.equal(root.style.getPropertyValue('--pwf-ui-scale'), '1.2');
  assert.equal(applied.motion, 'auto');
});

test('persistence is opt-in through an injected adapter', () => {
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key)
  };
  const controller = createPreferenceController({ root: fakeRoot(), storage });
  controller.set({ contrast: 'more' });
  assert.equal(controller.read().contrast, 'more');
  controller.clear();
  assert.equal(data.size, 0);
});

test('keeps earlier values when there is no storage', () => {
  const controller = createPreferenceController({ root: fakeRoot() });
  controller.set({ colorScheme: 'dark' });
  const next = controller.set({ scale: 1.2 });
  assert.equal(next.colorScheme, 'dark');
  assert.equal(next.scale, 1.2);
  assert.equal(controller.apply().colorScheme, 'dark');
  assert.equal(controller.clear().colorScheme, 'auto');
  assert.equal(controller.read().colorScheme, 'auto');
});

test('survives storage that throws and keeps values in memory', () => {
  const fail = () => { throw new Error('blocked'); };
  const controller = createPreferenceController({
    root: fakeRoot(),
    storage: { getItem: fail, setItem: fail, removeItem: fail }
  });
  controller.set({ colorScheme: 'dark' });
  assert.equal(controller.set({ contrast: 'more' }).colorScheme, 'dark');
  assert.doesNotThrow(() => controller.clear());
  assert.equal(controller.read().contrast, 'auto');
});
