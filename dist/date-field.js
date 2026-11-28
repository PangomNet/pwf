/**
 * A date field with a typed value in the page language and a calendar following
 * the WAI-ARIA date picker pattern. The native date input keeps the ISO value.
 * Dates are calendar days; no time zones are involved.
 */
import { announceValue, button, createPopup, element, fill, icon, mountFace, uniqueId, watchControl, wording } from './form-widget.js';

const LABELS = Object.freeze({
  en: { open: 'Open calendar', calendar: 'Choose a date', previousMonth: 'Previous month', nextMonth: 'Next month', previousYear: 'Previous year', nextYear: 'Next year', today: 'Today', clear: 'Clear', invalid: 'Enter a date such as {example}.', range: 'This date is outside the allowed range.' },
  de: { open: 'Kalender öffnen', calendar: 'Datum wählen', previousMonth: 'Vorheriger Monat', nextMonth: 'Nächster Monat', previousYear: 'Vorheriges Jahr', nextYear: 'Nächstes Jahr', today: 'Heute', clear: 'Leeren', invalid: 'Gib ein Datum ein, zum Beispiel {example}.', range: 'Dieses Datum liegt außerhalb des erlaubten Bereichs.' }
});

const CALENDAR = 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5';

const pad = (value, length = 2) => String(value).padStart(length, '0');

/** An ISO day from numbers, or '' when that day does not exist. */
export function isoDate(year, month, day) {
  const date = new Date(Date.UTC(2000, month - 1, day));
  date.setUTCFullYear(year, month - 1, day);
  const real = year >= 1 && year <= 9999 && date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return real ? `${pad(year, 4)}-${pad(month)}-${pad(day)}` : '';
}

const parts = (iso) => iso.split('-').map(Number);

export function addDays(iso, count) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

/** Move by months, keeping the day where the month is long enough. */
export function addMonths(iso, count) {
  const [year, month, day] = parts(iso);
  const index = year * 12 + (month - 1) + count;
  const targetYear = Math.floor(index / 12);
  const targetMonth = index - targetYear * 12 + 1;
  for (let candidate = day; candidate > 27; candidate -= 1) {
    const result = isoDate(targetYear, targetMonth, candidate);
    if (result) return result;
  }
  return isoDate(targetYear, targetMonth, Math.min(day, 27));
}

/** 0 for Sunday: only US-style English starts the week there; others on Monday. */
export function firstDayOfWeek(locale) {
  return /^en(-US|-CA|-PH)?$/i.test(locale) ? 0 : 1;
}

/** Six weeks of days covering a month, so the calendar never changes height. */
export function monthGrid(year, month, firstDay = 1) {
  const first = isoDate(year, month, 1);
  const offset = (new Date(`${first}T00:00:00Z`).getUTCDay() - firstDay + 7) % 7;
  const start = addDays(first, -offset);
  return Array.from({ length: 6 }, (_, week) => Array.from({ length: 7 }, (_, day) => addDays(start, week * 7 + day)));
}

const orderOf = (locale) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC' })
  .formatToParts(new Date(Date.UTC(2001, 1, 3)))
  .map((part) => part.type)
  .filter((type) => ['year', 'month', 'day'].includes(type));

/**
 * Read a typed date: ISO, or day, month, and year in the order of the locale.
 * A two-digit year counts as 2000 to 2099.
 * @returns {string} ISO day, or ''
 */
export function parseDate(text, locale = 'de') {
  const value = String(text).trim();
  const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) return isoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const numbers = value.split(/[.\/\s-]+/).filter(Boolean);
  if (numbers.length !== 3 || !numbers.every((number) => /^\d{1,4}$/.test(number))) return '';
  const found = Object.fromEntries(orderOf(locale).map((type, index) => [type, numbers[index]]));
  const year = found.year.length <= 2 ? 2000 + Number(found.year) : Number(found.year);
  return isoDate(year, Number(found.month), Number(found.day));
}

export function formatDate(iso, locale = 'de') {
  return iso ? new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`)) : '';
}

/**
 * @param {HTMLInputElement} input type="date"
 * @param {{ locale?: string, firstDay?: number, today?: () => string, labels?: Record<string, string> }} [options]
 */
export function createDateField(input, options = {}) {
  const documentRef = input.ownerDocument;
  const view = documentRef.defaultView;
  const text = wording(LABELS, documentRef, options.labels);
  const locale = options.locale || input.dataset.pwfLocale || documentRef.documentElement.lang || 'en';
  const firstDay = options.firstDay ?? firstDayOfWeek(locale);
  const today = options.today || (() => {
    const now = new Date();
    return isoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
  });
  const format = (iso, style) => new Intl.DateTimeFormat(locale, { ...style, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
  const allowed = (iso) => (!input.min || iso >= input.min) && (!input.max || iso <= input.max);

  const face = element(documentRef, 'div', 'pwf-date');
  const control = element(documentRef, 'div', 'pwf-input pwf-combobox__control');
  const typed = element(documentRef, 'input', 'pwf-combobox__input');
  Object.assign(typed, { type: 'text', autocomplete: 'off', inputMode: 'numeric' });
  typed.placeholder = formatDate(today(), locale);
  const trigger = button(documentRef, 'pwf-combobox__button', text.open);
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.append(icon(documentRef, CALENDAR));
  control.append(typed, trigger);

  const popupElement = element(documentRef, 'div', 'pwf-calendar');
  popupElement.setAttribute('role', 'dialog');
  popupElement.setAttribute('aria-label', text.calendar);
  const header = element(documentRef, 'div', 'pwf-calendar__header');
  const title = element(documentRef, 'div', 'pwf-calendar__title');
  title.id = uniqueId('month');
  title.setAttribute('aria-live', 'polite');
  const step = (label, symbol, months) => {
    const node = button(documentRef, 'pwf-combobox__button', label, symbol);
    node.addEventListener('click', () => show(addMonths(focused, months)));
    return node;
  };
  header.append(step(text.previousYear, '«', -12), step(text.previousMonth, '‹', -1), title, step(text.nextMonth, '›', 1), step(text.nextYear, '»', 12));
  const grid = element(documentRef, 'table', 'pwf-calendar__grid');
  grid.setAttribute('role', 'grid');
  grid.setAttribute('aria-labelledby', title.id);
  const footer = element(documentRef, 'div', 'pwf-calendar__footer');
  const todayButton = button(documentRef, 'pwf-button pwf-button--secondary', '', text.today);
  const clearButton = button(documentRef, 'pwf-button pwf-button--quiet', '', text.clear);
  footer.append(todayButton, clearButton);
  popupElement.append(header, grid, footer);
  face.append(control, popupElement);
  const unmount = mountFace(input, face, typed);
  const popup = createPopup(popupElement, control, { matchWidth: false });

  let focused = input.value || today();
  let watcher = null;

  const sync = () => {
    typed.value = formatDate(input.value, locale);
    typed.disabled = trigger.disabled = input.disabled;
    typed.readOnly = input.readOnly;
    typed.setAttribute('aria-required', String(input.required));
    input.setCustomValidity('');
    clearButton.hidden = input.required;
  };

  function commit(iso) {
    input.setCustomValidity('');
    if (input.value === iso) {
      typed.value = formatDate(iso, locale);
      return;
    }
    input.value = iso;
    typed.value = formatDate(iso, locale);
    watcher.flush();
    announceValue(input);
  }

  const reject = (message) => {
    input.value = '';
    input.setCustomValidity(message);
    typed.setAttribute('aria-invalid', 'true');
    typed.title = message;
    watcher.flush();
  };

  const readTyped = () => {
    typed.removeAttribute('aria-invalid');
    typed.removeAttribute('title');
    const value = typed.value.trim();
    if (!value) {
      commit('');
      return;
    }
    const iso = parseDate(value, locale);
    if (!iso) reject(fill(text.invalid, { example: formatDate(today(), locale) }));
    else if (!allowed(iso)) reject(text.range);
    else commit(iso);
  };

  function render() {
    const [year, month] = parts(focused);
    title.textContent = format(focused, { month: 'long', year: 'numeric' });
    const head = element(documentRef, 'thead');
    const headRow = element(documentRef, 'tr');
    const weeks = monthGrid(year, month, firstDay);
    for (const day of weeks[0]) {
      const cell = element(documentRef, 'th', '', format(day, { weekday: 'short' }).slice(0, 2));
      cell.scope = 'col';
      cell.abbr = format(day, { weekday: 'long' });
      headRow.append(cell);
    }
    head.append(headRow);
    const body = element(documentRef, 'tbody');
    for (const week of weeks) {
      const row = element(documentRef, 'tr');
      for (const day of week) {
        const cell = element(documentRef, 'td');
        cell.setAttribute('role', 'gridcell');
        cell.setAttribute('aria-selected', String(day === input.value));
        const node = button(documentRef, 'pwf-calendar__day', format(day, { dateStyle: 'full' }), String(parts(day)[2]));
        node.dataset.pwfDay = day;
        node.tabIndex = day === focused ? 0 : -1;
        if (parts(day)[1] !== month) node.classList.add('pwf-calendar__day--outside');
        if (day === today()) node.setAttribute('aria-current', 'date');
        if (!allowed(day)) node.setAttribute('aria-disabled', 'true');
        cell.append(node);
        row.append(cell);
      }
      body.append(row);
    }
    grid.replaceChildren(head, body);
    popup.position();
  }

  const focusDay = () => grid.querySelector(`[data-pwf-day="${focused}"]`)?.focus();

  function show(iso) {
    if (!iso) return;
    const inGrid = grid.contains(documentRef.activeElement);
    focused = iso;
    render();
    if (inGrid) focusDay();
  }

  const open = () => {
    if (input.disabled || input.readOnly) return;
    focused = input.value || today();
    if (input.min && focused < input.min) focused = input.min;
    if (input.max && focused > input.max) focused = input.max;
    popup.open();
    trigger.setAttribute('aria-expanded', 'true');
    render();
    focusDay();
  };
  const close = (restore = false) => {
    if (!popup.isOpen()) return;
    popup.close();
    trigger.setAttribute('aria-expanded', 'false');
    if (restore) trigger.focus();
  };

  const pick = (iso) => {
    if (!allowed(iso)) return;
    typed.removeAttribute('aria-invalid');
    commit(iso);
    close(true);
  };

  grid.addEventListener('click', (event) => {
    const day = event.target.closest('[data-pwf-day]');
    if (day) pick(day.dataset.pwfDay);
  });
  grid.addEventListener('keydown', (event) => {
    const weekday = (new Date(`${focused}T00:00:00Z`).getUTCDay() - firstDay + 7) % 7;
    const moves = {
      ArrowLeft: () => addDays(focused, -1),
      ArrowRight: () => addDays(focused, 1),
      ArrowUp: () => addDays(focused, -7),
      ArrowDown: () => addDays(focused, 7),
      Home: () => addDays(focused, -weekday),
      End: () => addDays(focused, 6 - weekday),
      PageUp: () => addMonths(focused, event.shiftKey ? -12 : -1),
      PageDown: () => addMonths(focused, event.shiftKey ? 12 : 1)
    };
    if (!moves[event.key]) return;
    event.preventDefault();
    show(moves[event.key]());
    focusDay();
  });
  popupElement.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    close(true);
  });
  face.addEventListener('focusout', (event) => { if (event.relatedTarget && !face.contains(event.relatedTarget)) close(); });
  const onOutside = (event) => { if (popup.isOpen() && !face.contains(event.target)) close(); };
  documentRef.addEventListener('pointerdown', onOutside);
  trigger.addEventListener('click', () => (popup.isOpen() ? close(true) : open()));
  typed.addEventListener('input', (event) => event.stopPropagation());
  typed.addEventListener('change', (event) => {
    event.stopPropagation();
    readTyped();
  });
  typed.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' && event.altKey) {
      event.preventDefault();
      open();
    } else if (event.key === 'Enter') {
      readTyped();
    }
  });
  todayButton.addEventListener('click', () => pick(today()));
  clearButton.addEventListener('click', () => {
    commit('');
    close(true);
  });
  watcher = watchControl(input, () => {
    // A rejected entry keeps the visitor's text so that it can be corrected.
    if (!input.validity.customError) sync();
  });
  const onReset = () => view.setTimeout(sync, 0);
  input.form?.addEventListener('reset', onReset);
  sync();

  return {
    open,
    close,
    refresh: sync,
    destroy() {
      popup.close();
      watcher.disconnect();
      input.form?.removeEventListener('reset', onReset);
      documentRef.removeEventListener('pointerdown', onOutside);
      input.setCustomValidity('');
      unmount();
    }
  };
}
