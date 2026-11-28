/**
 * A searchable select for one or several values, with groups, descriptions, own
 * entries, and loading from a source. It follows the WAI-ARIA combobox pattern;
 * the native <select> keeps the value. Importing has no side effects.
 */
import { announceValue, button, createPopup, element, fill, icon, mountFace, uniqueId, watchControl, wording } from './form-widget.js';

const LABELS = Object.freeze({
  en: { open: 'Show options', clear: 'Clear selection', remove: 'Remove {label}', empty: 'No matches.', results: 'Matches: {count}.', create: 'Add “{label}”', loading: 'Loading …', failed: 'The options could not be loaded.', placeholder: 'Search …', choose: 'Choose …' },
  de: { open: 'Auswahl anzeigen', clear: 'Auswahl leeren', remove: '{label} entfernen', empty: 'Keine Treffer.', results: 'Treffer: {count}.', create: '„{label}“ hinzufügen', loading: 'Lädt …', failed: 'Die Auswahl konnte nicht geladen werden.', placeholder: 'Suchen …', choose: 'Auswählen …' }
});

const CHEVRON = 'm6 9 6 6 6-6';
const CROSS = 'M6 6l12 12M18 6 6 18';
const CHECK = 'M5 12.5 10 17l9-10';

/** Lower case without accents, so "uber" finds "Über" and "ss" finds a sharp s. */
export function normalizeText(value) {
  return String(value ?? '').toLowerCase().replaceAll(String.fromCharCode(223), 'ss').normalize('NFD').replace(/\p{M}/gu, '').trim();
}

/**
 * Items matching every word of the query in their label, description, group, or
 * keywords. Items whose label starts with the query come first within a group.
 */
export function filterItems(items, query) {
  const wanted = normalizeText(query);
  if (!wanted) return [...items];
  const words = wanted.split(/\s+/);
  const groups = [...new Set(items.map((item) => item.group || ''))];
  return items
    .filter((item) => {
      const text = normalizeText(`${item.label} ${item.description || ''} ${item.group || ''} ${item.keywords || ''}`);
      return words.every((word) => text.includes(word));
    })
    .map((item, index) => ({ item, index, rank: normalizeText(item.label).startsWith(wanted) ? 0 : 1 }))
    .sort((a, b) => groups.indexOf(a.item.group || '') - groups.indexOf(b.item.group || '') || a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.item);
}

/** The next enabled position from index in a direction, staying inside the list. */
export function nextEnabled(items, index, step) {
  let position = Math.max(-1, Math.min(items.length, index + step));
  const direction = step < 0 ? -1 : 1;
  while (position >= 0 && position < items.length) {
    if (!items[position].disabled) return position;
    position += direction;
  }
  return index >= 0 && index < items.length ? index : items.findIndex((item) => !item.disabled);
}

/**
 * @param {HTMLSelectElement} select
 * @param {object} [options]
 * @param {boolean} [options.search] false makes a styled select without typing
 *   to filter; also data-pwf-search="off"
 * @param {boolean} [options.create] allow own entries; also data-pwf-create
 * @param {(query: string, context: { signal: AbortSignal }) => Promise<Array<{ value: string, label: string, description?: string, group?: string }>>} [options.load]
 *   fetch options while the visitor types
 * @param {Record<string, string>} [options.labels]
 */
export function createCombobox(select, options = {}) {
  const documentRef = select.ownerDocument;
  const view = documentRef.defaultView;
  const multiple = select.multiple;
  const searchable = options.search ?? select.dataset.pwfSearch !== 'off';
  const creatable = searchable && (options.create ?? select.hasAttribute('data-pwf-create'));
  const text = wording(LABELS, documentRef, options.labels);
  const placeholderOption = !multiple && select.options[0]?.value === '' ? select.options[0] : null;
  const placeholder = select.dataset.pwfPlaceholder || placeholderOption?.textContent.trim() || (searchable ? text.placeholder : text.choose);

  const face = element(documentRef, 'div', `pwf-combobox${multiple ? ' pwf-combobox--multiple' : ''}${searchable ? '' : ' pwf-combobox--select'}`);
  const control = element(documentRef, 'div', 'pwf-input pwf-combobox__control');
  const chips = element(documentRef, 'span', 'pwf-combobox__chips');
  const input = element(documentRef, 'input', 'pwf-combobox__input');
  const clear = button(documentRef, 'pwf-combobox__button pwf-combobox__clear', text.clear);
  const toggle = button(documentRef, 'pwf-combobox__button pwf-combobox__toggle', text.open);
  const popupElement = element(documentRef, 'div', 'pwf-combobox__popup');
  const list = element(documentRef, 'div', 'pwf-listbox');
  const note = element(documentRef, 'p', 'pwf-popup__note');
  const live = element(documentRef, 'span', 'pwf-visually-hidden');

  list.id = uniqueId('listbox');
  list.setAttribute('role', 'listbox');
  if (multiple) list.setAttribute('aria-multiselectable', 'true');
  Object.assign(input, { type: 'text', autocomplete: 'off', spellcheck: false, readOnly: !searchable });
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-controls', list.id);
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-autocomplete', searchable ? 'list' : 'none');
  toggle.tabIndex = -1;
  clear.append(icon(documentRef, CROSS));
  toggle.append(icon(documentRef, CHEVRON));
  live.setAttribute('role', 'status');

  // Chips and typing wrap among themselves; the buttons stay at the end.
  const values = element(documentRef, 'div', 'pwf-combobox__values');
  values.append(chips, input);
  control.append(values, clear, toggle);
  popupElement.append(list, note);
  face.append(control, popupElement, live);
  const unmount = mountFace(select, face, input);
  list.setAttribute('aria-labelledby', input.getAttribute('aria-labelledby') || '');
  const popup = createPopup(popupElement, control);

  let query = '';
  let typed = '';
  let typedTimer = 0;
  let shown = [];
  let active = -1;
  let loading = '';
  let request = null;
  let loadTimer = 0;
  let watcher = null;

  const readItems = () => [...select.options]
    .filter((option) => option !== placeholderOption && !option.hidden)
    .map((option) => {
      const group = option.parentElement?.tagName === 'OPTGROUP' ? option.parentElement : null;
      return {
        option,
        value: option.value,
        label: option.textContent.trim(),
        description: option.dataset.pwfDescription || '',
        keywords: option.dataset.pwfKeywords || '',
        color: option.dataset.pwfColor || '',
        group: group?.label || '',
        disabled: option.disabled || Boolean(group?.disabled)
      };
    });

  const selected = () => [...select.selectedOptions].filter((option) => option !== placeholderOption);

  function renderValue() {
    const chosen = selected();
    face.toggleAttribute('data-pwf-disabled', select.disabled);
    input.disabled = select.disabled;
    toggle.disabled = select.disabled;
    input.setAttribute('aria-required', String(select.required));
    clear.hidden = select.disabled || !chosen.length || (!multiple && (select.required || !placeholderOption));
    if (multiple) {
      chips.replaceChildren(...chosen.map((option) => {
        const chip = element(documentRef, 'span', 'pwf-chip');
        if (option.dataset.pwfColor) chip.style.setProperty('--pwf-chip-color', option.dataset.pwfColor);
        chip.append(element(documentRef, 'span', 'pwf-chip__text', option.textContent.trim()));
        const remove = button(documentRef, 'pwf-chip__remove', fill(text.remove, { label: option.textContent.trim() }));
        remove.disabled = select.disabled;
        remove.append(icon(documentRef, CROSS));
        remove.addEventListener('click', () => {
          choose({ option }, false);
          input.focus();
        });
        chip.append(remove);
        return chip;
      }));
      input.placeholder = chosen.length ? '' : placeholder;
      if (!popup.isOpen()) input.value = '';
    } else {
      input.placeholder = placeholder;
      if (!popup.isOpen() || !query) input.value = chosen[0]?.textContent.trim() || '';
    }
  }

  function setActive(index) {
    active = index;
    let current = null;
    list.querySelectorAll('[role="option"]').forEach((node) => {
      const isActive = Number(node.dataset.index) === active;
      node.toggleAttribute('data-pwf-active', isActive);
      if (isActive) current = node;
    });
    if (current) {
      input.setAttribute('aria-activedescendant', current.id);
      current.scrollIntoView({ block: 'nearest' });
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  }

  function renderList() {
    shown = options.load ? readItems() : filterItems(readItems(), query);
    const own = query.trim();
    if (creatable && own && !readItems().some((item) => normalizeText(item.label) === normalizeText(own))) {
      shown.push({ create: own, label: fill(text.create, { label: own }), group: '', disabled: false });
    }
    let group = null;
    let container = list;
    list.replaceChildren();
    shown.forEach((item, index) => {
      if ((item.group || '') !== (group || '')) {
        group = item.group || '';
        container = list;
        if (group) {
          container = element(documentRef, 'div', 'pwf-listbox__group');
          container.setAttribute('role', 'group');
          const heading = element(documentRef, 'div', 'pwf-listbox__heading', group);
          heading.id = uniqueId('group');
          heading.setAttribute('role', 'presentation');
          container.setAttribute('aria-labelledby', heading.id);
          container.append(heading);
          list.append(container);
        }
      }
      const node = element(documentRef, 'div', `pwf-option${item.create ? ' pwf-option--create' : ''}`);
      node.id = `${list.id}-${index}`;
      node.dataset.index = String(index);
      node.setAttribute('role', 'option');
      node.setAttribute('aria-selected', String(Boolean(item.option?.selected)));
      if (item.disabled) node.setAttribute('aria-disabled', 'true');
      const mark = element(documentRef, 'span', 'pwf-option__mark');
      if (item.color) mark.style.setProperty('--pwf-option-color', item.color);
      if (item.color) mark.classList.add('pwf-option__mark--color');
      mark.append(icon(documentRef, CHECK));
      const body = element(documentRef, 'span', 'pwf-option__body');
      body.append(element(documentRef, 'span', 'pwf-option__label', item.label));
      if (item.description) body.append(element(documentRef, 'span', 'pwf-option__description', item.description));
      node.append(mark, body);
      container.append(node);
    });
    note.textContent = loading || (shown.length ? '' : text.empty);
    note.hidden = !note.textContent;
    live.textContent = loading || (query ? fill(text.results, { count: shown.filter((item) => !item.create).length }) : '');
    popup.position();
  }

  function open(preferred) {
    if (select.disabled) return;
    const wasOpen = popup.isOpen();
    popup.open();
    input.setAttribute('aria-expanded', 'true');
    face.setAttribute('data-pwf-open', '');
    renderList();
    if (!wasOpen) {
      const chosen = shown.findIndex((item) => item.option?.selected);
      setActive(preferred ?? (chosen >= 0 ? chosen : nextEnabled(shown, -1, 1)));
    }
    popup.position();
  }

  function close() {
    popup.close();
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    face.removeAttribute('data-pwf-open');
    query = '';
    live.textContent = '';
    renderValue();
  }

  function choose(item, keepOpen = multiple) {
    if (!item || item.disabled || select.disabled) return;
    let option = item.option;
    if (item.create) {
      option = new view.Option(item.create, item.create);
      option.dataset.pwfCreated = '';
      select.add(option);
    }
    if (multiple) option.selected = item.create ? true : !option.selected;
    else option.selected = true;
    watcher.flush();
    query = '';
    if (multiple) input.value = '';
    else input.value = option.textContent.trim();
    if (!keepOpen) close();
    announceValue(select);
    renderValue();
    if (popup.isOpen()) {
      const position = active;
      renderList();
      setActive(Math.min(position, shown.length - 1));
    }
  }

  function load() {
    if (!options.load) return;
    view.clearTimeout(loadTimer);
    request?.abort();
    loading = text.loading;
    loadTimer = view.setTimeout(async () => {
      const current = new view.AbortController();
      request = current;
      try {
        const results = await options.load(query, { signal: current.signal });
        if (current !== request) return;
        // Chosen values stay; everything else is replaced by the new results.
        [...select.options].forEach((option) => { if (!option.selected && option !== placeholderOption) option.remove(); });
        select.querySelectorAll('optgroup:empty').forEach((group) => group.remove());
        const present = new Set([...select.options].map((option) => option.value));
        for (const result of results) {
          if (present.has(String(result.value))) continue;
          const option = new view.Option(result.label, result.value, false, false);
          if (result.description) option.dataset.pwfDescription = result.description;
          select.add(option);
        }
        // Adding to an empty single select picks the first option by itself.
        if (!multiple && !selected().some((option) => option.defaultSelected || option.value === input.dataset.pwfValue)) {
          if (!input.dataset.pwfValue) select.selectedIndex = placeholderOption ? 0 : -1;
        }
        loading = '';
      } catch (error) {
        if (current !== request) return;
        loading = error?.name === 'AbortError' ? '' : text.failed;
      }
      watcher.flush();
      if (popup.isOpen()) {
        renderList();
        setActive(nextEnabled(shown, -1, 1));
      }
    }, 250);
  }

  // Reading the text rather than the key also covers phone keyboards and pasting.
  function addEntries() {
    const pieces = input.value.split(',');
    const rest = pieces.pop().trimStart();
    for (const piece of pieces.map((value) => value.trim()).filter(Boolean)) {
      const existing = readItems().find((item) => normalizeText(item.label) === normalizeText(piece));
      if (!existing) choose({ create: piece });
      else if (!existing.option.selected) choose(existing);
    }
    input.value = rest;
  }

  const move = (step) => setActive(nextEnabled(shown, active, step));

  const onKeyDown = (event) => {
    if (event.isComposing) return;
    const isOpen = popup.isOpen();
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) open();
      else move(event.key === 'ArrowDown' ? 1 : -1);
    } else if (isOpen && (event.key === 'PageDown' || event.key === 'PageUp')) {
      event.preventDefault();
      move(event.key === 'PageDown' ? 8 : -8);
    } else if (isOpen && !searchable && (event.key === 'Home' || event.key === 'End')) {
      event.preventDefault();
      setActive(event.key === 'Home' ? nextEnabled(shown, -1, 1) : nextEnabled(shown, shown.length, -1));
    } else if (event.key === 'Enter' || (!searchable && event.key === ' ')) {
      if (isOpen) {
        event.preventDefault();
        choose(shown[active]);
      } else if (!searchable) {
        event.preventDefault();
        open();
      }
    } else if (event.key === 'Tab' && isOpen) {
      close();
    } else if (event.key === 'Escape' && isOpen) {
      // Only the list closes; a surrounding dialog stays open.
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'Backspace' && multiple && !input.value) {
      const last = selected().pop();
      if (last) choose({ option: last }, isOpen);
    } else if (!searchable && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      // Typing a few letters jumps to the matching entry, as in a native select.
      view.clearTimeout(typedTimer);
      typed += event.key;
      typedTimer = view.setTimeout(() => { typed = ''; }, 700);
      if (!isOpen) open();
      const found = shown.findIndex((item) => !item.disabled && normalizeText(item.label).startsWith(normalizeText(typed)));
      if (found >= 0) setActive(found);
    }
  };

  const onInput = (event) => {
    // The face's typing is not a change of the field's value.
    event.stopPropagation();
    if (creatable && multiple && input.value.includes(',')) addEntries();
    query = input.value;
    open();
    load();
    renderList();
    setActive(nextEnabled(shown, -1, 1));
  };
  const stop = (event) => event.stopPropagation();
  const onControlClick = (event) => {
    if (event.target.closest('button') && !event.target.closest('.pwf-combobox__toggle')) return;
    if (popup.isOpen() && (!searchable || event.target.closest('.pwf-combobox__toggle'))) close();
    else if (!popup.isOpen()) {
      input.focus();
      open();
      if (!multiple && searchable) input.select();
      load();
    }
  };
  const onListPointer = (event) => {
    const node = event.target.closest('[role="option"]');
    if (node) setActive(Number(node.dataset.index));
  };
  // Pressing inside the popup must not take the focus away from the input.
  const keepFocus = (event) => event.preventDefault();
  const onListClick = (event) => {
    // A surrounding label or menu must not see this click.
    event.preventDefault();
    const node = event.target.closest('[role="option"]');
    if (node) choose(shown[Number(node.dataset.index)]);
  };
  const onFocusOut = (event) => { if (!face.contains(event.relatedTarget) && popup.isOpen()) close(); };
  const onOutside = (event) => { if (popup.isOpen() && !face.contains(event.target)) close(); };
  const onClear = () => {
    if (multiple) [...select.options].forEach((option) => { option.selected = false; });
    else select.selectedIndex = placeholderOption ? 0 : -1;
    watcher.flush();
    announceValue(select);
    renderValue();
    if (popup.isOpen()) renderList();
    input.focus();
  };

  input.addEventListener('keydown', onKeyDown);
  input.addEventListener('input', onInput);
  input.addEventListener('change', stop);
  control.addEventListener('click', onControlClick);
  list.addEventListener('pointermove', onListPointer);
  popupElement.addEventListener('mousedown', keepFocus);
  popupElement.addEventListener('click', onListClick);
  face.addEventListener('focusout', onFocusOut);
  documentRef.addEventListener('pointerdown', onOutside);
  clear.addEventListener('click', onClear);
  watcher = watchControl(select, () => {
    renderValue();
    if (popup.isOpen()) renderList();
  });
  renderValue();

  return {
    open: () => open(),
    close,
    refresh: renderValue,
    destroy() {
      view.clearTimeout(loadTimer);
      view.clearTimeout(typedTimer);
      request?.abort();
      popup.close();
      watcher.disconnect();
      documentRef.removeEventListener('pointerdown', onOutside);
      unmount();
    }
  };
}
