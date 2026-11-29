/** The window of the unit converter. */
import { createConverter } from './converter.js';
import { formatEntry } from './format.js';

/**
 * @param {Element} root the view
 * @param {{ t: Function, language: 'de'|'en', separators: object, region: 'metric'|'us' }} context
 */
export function initConverterView(root, { t, language, separators, region }) {
  const converter = createConverter({ region });
  const sides = ['from', 'to'].map((side) => ({
    side,
    value: root.querySelector(`[data-value="${side}"]`),
    unit: root.querySelector(`[data-unit="${side}"]`)
  }));
  const extras = root.querySelector('[data-extras]');
  const extrasBox = root.querySelector('[data-extras-box]');
  const negate = root.querySelector('[data-key="negate"]');
  let listed = '';

  // Results in exponent notation keep their "e"; everything else is grouped.
  const write = (text) => formatEntry(text, separators);

  function render() {
    const view = converter.view();
    if (listed !== view.category.id) {
      listed = view.category.id;
      for (const { unit } of sides) {
        unit.replaceChildren(...view.category.units.map((item) => new Option(item.names[language], item.id)));
      }
    }
    for (const { side, value, unit } of sides) {
      const data = view[side];
      unit.value = data.unit.id;
      value.textContent = write(data.text);
      value.setAttribute('aria-pressed', String(view.active === side));
      value.setAttribute('aria-label', t(view.active === side ? 'convertActive' : 'convertSelect', { value: write(data.text), unit: data.unit.names[language] }));
      value.style.fontSize = '';
      if (value.clientWidth && value.scrollWidth > value.clientWidth) {
        const size = Number.parseFloat(getComputedStyle(value).fontSize);
        value.style.fontSize = `${Math.floor(size * (value.clientWidth / value.scrollWidth) * 0.97)}px`;
      }
    }
    extrasBox.hidden = view.extras.length === 0;
    extras.replaceChildren(...view.extras.map((item) => {
      const entry = root.ownerDocument.createElement('li');
      const number = root.ownerDocument.createElement('strong');
      number.textContent = write(item.text);
      entry.append(number, ` ${item.unit.short[language]}`);
      entry.title = item.unit.names[language];
      return entry;
    }));
    negate.hidden = !view.category.negative;
  }

  for (const { side, value, unit } of sides) {
    unit.addEventListener('change', () => {
      converter.setUnit(side, unit.value);
      render();
    });
    value.addEventListener('click', () => {
      converter.activate(side);
      render();
    });
  }

  return {
    show(category) {
      converter.setCategory(category);
      render();
    },
    perform(name) {
      if (name.startsWith('digit:')) converter.digit(name.slice(6));
      else if (name === 'clear' || name === 'clearEntry') converter.clearEntry();
      else if (['backspace', 'decimal', 'negate'].includes(name)) converter[name]();
      else return;
      render();
    },
    copy() {
      const view = converter.view();
      return formatEntry(view[view.active === 'from' ? 'to' : 'from'].text, { ...separators, group: '' });
    },
    paste(number) {
      const accepted = converter.paste(number);
      if (accepted) render();
      return accepted;
    }
  };
}
