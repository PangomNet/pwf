/** Large minus and plus buttons around a native number input, which stays in charge. */
import { announceValue, button, element, fill, watchControl, wording } from './form-widget.js';

const LABELS = Object.freeze({
  en: { less: 'Decrease {label}', more: 'Increase {label}' },
  de: { less: '{label} verringern', more: '{label} erhöhen' }
});

/** The value one step further, inside min and max, without binary rounding noise. */
export function stepValue(value, direction, { min = '', max = '', step = '' } = {}) {
  const size = Number(step) > 0 ? Number(step) : 1;
  const start = value === '' || !Number.isFinite(Number(value)) ? (min !== '' ? Number(min) - (direction > 0 ? size : 0) : 0) : Number(value);
  const decimals = Math.max(...[size, start].map((number) => (String(number).split('.')[1] || '').length));
  let next = Number((start + direction * size).toFixed(Math.min(decimals, 12)));
  if (min !== '') next = Math.max(Number(min), next);
  if (max !== '') next = Math.min(Number(max), next);
  return String(next);
}

export function createNumberField(input, options = {}) {
  const documentRef = input.ownerDocument;
  const text = wording(LABELS, documentRef, options.labels);
  const label = (input.labels?.[0]?.querySelector('.pwf-label') || input.labels?.[0])?.textContent.trim() || input.name || '';
  const wrapper = element(documentRef, 'span', 'pwf-number');
  input.before(wrapper);
  const make = (direction, symbol, template) => {
    const node = button(documentRef, `pwf-number__button pwf-number__button--${direction > 0 ? 'more' : 'less'}`, fill(template, { label }), symbol);
    node.addEventListener('click', () => {
      input.value = stepValue(input.value, direction, input);
      announceValue(input);
      sync();
    });
    return node;
  };
  const less = make(-1, '−', text.less);
  const more = make(1, '+', text.more);
  // The input comes first in the markup, so a surrounding label still means it.
  wrapper.append(input, less, more);

  function sync() {
    const value = input.value === '' ? null : Number(input.value);
    less.disabled = input.disabled || input.readOnly || (value !== null && input.min !== '' && value <= Number(input.min));
    more.disabled = input.disabled || input.readOnly || (value !== null && input.max !== '' && value >= Number(input.max));
  }
  input.addEventListener('input', sync);
  const watcher = watchControl(input, sync);
  sync();

  return {
    refresh: sync,
    destroy() {
      watcher.disconnect();
      input.removeEventListener('input', sync);
      wrapper.replaceWith(input);
    }
  };
}
