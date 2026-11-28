const KEYS = new Set(['colorScheme', 'contrast', 'motion', 'scale']);
const CHECKED_VALUES = { contrast: 'more', motion: 'reduce' };
const UNCHECKED_VALUES = { contrast: 'standard', motion: 'auto' };

const onValue = (control) => control.dataset.pwfPrefValue || CHECKED_VALUES[control.dataset.pwfPref];
const offValue = (control) => control.dataset.pwfPrefOff || UNCHECKED_VALUES[control.dataset.pwfPref];

function render(control, preferences) {
  const key = control.dataset.pwfPref;
  if (!KEYS.has(key)) return;
  const current = preferences[key];
  if (control.type === 'checkbox') control.checked = current === onValue(control);
  else if (control.type === 'radio') control.checked = String(current) === control.value;
  else if (control.tagName === 'BUTTON') control.setAttribute('aria-pressed', String(String(current) === onValue(control)));
  else control.value = String(current);
}

/** The value a control asks for, or undefined when it cannot express one. */
function requestedValue(control, preferences) {
  const key = control.dataset.pwfPref;
  if (control.type === 'checkbox') return control.checked ? onValue(control) : offValue(control);
  if (control.tagName === 'BUTTON') {
    const on = onValue(control);
    const off = control.dataset.pwfPrefOff;
    return off && String(preferences[key]) === on ? off : on;
  }
  return key === 'scale' ? Number.parseFloat(control.value) : control.value;
}

/**
 * Bind display controls marked with data-pwf-pref to a preference controller.
 * Every control for the same preference stays in step, so a footer toolbar and
 * a settings dialog can share one controller.
 *
 * Containers marked data-pwf-pref-container may start with the hidden attribute
 * so that inert controls are not shown without JavaScript; this reveals them.
 * Call controller.apply() first. This function never changes preferences until
 * a control is used.
 *
 * @param {Document|Element} root
 * @param {{ controller: { read: Function, set: Function } }} options
 * @returns {(() => void) & { sync: () => void }} cleanup; call cleanup.sync()
 *   after changing preferences through the controller directly.
 */
export function initPreferenceControls(root = document, { controller } = {}) {
  if (!controller) throw new TypeError('initPreferenceControls requires a preference controller.');
  const controls = () => root.querySelectorAll('[data-pwf-pref]');
  const preview = (key, value) => {
    root.querySelectorAll(`[data-pwf-pref-output="${key}"]`).forEach((output) => {
      output.textContent = key === 'scale' ? `${Math.round(Number(value) * 100)} %` : String(value);
    });
  };
  const sync = (preferences = controller.read()) => {
    controls().forEach((control) => render(control, preferences));
    preview('scale', preferences.scale);
  };

  const commit = (control) => {
    const key = control.dataset.pwfPref;
    if (!KEYS.has(key)) return;
    const value = requestedValue(control, controller.read());
    if (value === undefined) return;
    const preferences = controller.set({ [key]: value });
    sync(preferences);
    control.dispatchEvent(new CustomEvent('pwf:preference-change', { bubbles: true, detail: { key, preferences } }));
  };

  const find = (event) => event.target.closest?.('[data-pwf-pref]');
  const onClick = (event) => {
    const control = find(event);
    if (control?.tagName === 'BUTTON') commit(control);
  };
  // A range applies on release ("change"). Applying while dragging would rescale
  // the page under the pointer; "input" only updates a value preview.
  const onInput = (event) => {
    const control = find(event);
    if (control?.type === 'range') preview(control.dataset.pwfPref, control.value);
  };
  const onChange = (event) => {
    const control = find(event);
    if (control && control.tagName !== 'BUTTON') commit(control);
  };

  const listeners = [['click', onClick], ['input', onInput], ['change', onChange]];
  listeners.forEach(([type, listener]) => root.addEventListener(type, listener));
  sync();
  root.querySelectorAll('[data-pwf-pref-container][hidden]').forEach((container) => { container.hidden = false; });

  const cleanup = () => listeners.forEach(([type, listener]) => root.removeEventListener(type, listener));
  cleanup.sync = () => sync();
  return cleanup;
}
