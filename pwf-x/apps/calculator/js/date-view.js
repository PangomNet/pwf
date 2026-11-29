/** The window of the date calculation. */
import { initForms } from '../../../../dist/forms.js';
import { MAX_OFFSET, difference, isoDay, parseDay, shift } from './dates.js';

/** "1 year, 2 weeks" from the parts that are not zero. */
export function describeDifference(found, t, listText) {
  const parts = ['years', 'months', 'weeks', 'days']
    .filter((unit) => found[unit] > 0)
    .map((unit) => `${found[unit]} ${t(found[unit] === 1 ? `one_${unit}` : `many_${unit}`)}`);
  return listText(parts);
}

/**
 * @param {Element} root the view
 * @param {{ t: Function, language: 'de'|'en' }} context
 */
export function initDateView(root, { t, language }) {
  const $ = (selector) => root.querySelector(selector);
  const locale = language === 'de' ? 'de-DE' : 'en-US';
  const list = new Intl.ListFormat(locale, { style: 'narrow', type: 'unit' });
  const long = new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeZone: 'UTC' });
  const now = new Date();
  const today = isoDay(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
  root.querySelectorAll('input[type="date"]').forEach((input) => {
    input.value = today;
    input.defaultValue = today;
  });
  const forms = initForms(root);
  const mode = $('[data-date-mode]');
  const result = $('[data-date-result]');
  const detail = $('[data-date-detail]');

  const offset = (name) => {
    const value = Math.trunc(Number($(`[data-offset="${name}"]`).value));
    return Number.isFinite(value) ? Math.min(MAX_OFFSET, Math.max(0, value)) : 0;
  };

  function render() {
    const comparing = mode.value === 'difference';
    $('[data-date-view="difference"]').hidden = !comparing;
    $('[data-date-view="shift"]').hidden = comparing;
    detail.textContent = '';
    if (comparing) {
      const found = difference($('[data-date="from"]').value, $('[data-date="to"]').value);
      if (!found) result.textContent = t('dateOutOfRange');
      else if (found.total === 0) result.textContent = t('sameDates');
      else {
        result.textContent = describeDifference(found, t, (parts) => list.format(parts));
        // The total is only news when larger units took some of the days.
        if (found.years || found.months || found.weeks) detail.textContent = `${found.total.toLocaleString(locale)} ${t(found.total === 1 ? 'one_days' : 'many_days')}`;
      }
      return;
    }
    const day = shift($('[data-date="start"]').value, { years: offset('years'), months: offset('months'), days: offset('days') }, { subtract: $('[data-direction]:checked').value === 'subtract' });
    result.textContent = day ? long.format(parseDay(day)) : t('dateOutOfRange');
  }

  root.addEventListener('input', render);
  root.addEventListener('change', render);

  return {
    show() { render(); },
    destroy() { forms.destroy(); },
    copy: () => result.textContent
  };
}
