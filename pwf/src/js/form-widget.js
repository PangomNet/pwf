/**
 * Shared plumbing of the enhanced form fields. The principle for all of them:
 * the native control stays in the document, holds the value, is submitted with
 * the form, and fires the usual events. The enhanced field is only its face.
 */

let counter = 0;

/** A document-unique ID with a readable prefix. */
export const uniqueId = (prefix) => `pwf-${prefix}-${counter += 1}`;

/** Built-in wording by page language, German or English, with overrides. */
export function wording(labels, documentRef, overrides = {}) {
  const language = String(documentRef.documentElement?.lang || '').slice(0, 2).toLowerCase();
  return { ...(labels[language] || labels.en), ...overrides };
}

export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (match, name) => (Object.hasOwn(values, name) ? String(values[name]) : match));

export function element(documentRef, tag, className = '', text) {
  const node = documentRef.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function button(documentRef, className, label, text = '') {
  const node = element(documentRef, 'button', className, text);
  node.type = 'button';
  if (label) node.setAttribute('aria-label', label);
  return node;
}

/** A small stroked icon, so that no icon font or image is needed. */
export function icon(documentRef, path) {
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = documentRef.createElementNS(namespace, 'svg');
  svg.setAttribute('class', 'pwf-icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const shape = documentRef.createElementNS(namespace, 'path');
  shape.setAttribute('d', path);
  svg.append(shape);
  return svg;
}

/**
 * Put an enhanced face next to a native control and hide the control.
 *
 * The face goes after a wrapping label, never inside it: a label forwards clicks
 * on its content to its control. The face's focus target is named by the
 * control's label and described by whatever describes the control.
 *
 * @returns {() => void} restores the native control
 */
export function mountFace(control, face, focusTarget) {
  const documentRef = control.ownerDocument;
  const wrapper = control.closest('label');
  const host = wrapper || control;
  host.after(face);

  const labels = [...(control.labels || [])];
  const named = labels.map((label) => {
    const text = label.querySelector('.pwf-label') || label;
    text.id ||= uniqueId('label');
    return text.id;
  });
  if (named.length) focusTarget.setAttribute('aria-labelledby', named.join(' '));
  else focusTarget.setAttribute('aria-label', control.getAttribute('aria-label') || control.name || '');
  const described = control.getAttribute('aria-describedby');
  if (described) focusTarget.setAttribute('aria-describedby', described);

  // Clicking the label text still reaches the field.
  const onLabelClick = (event) => {
    if (event.target === control) return;
    event.preventDefault();
    focusTarget.focus();
  };
  labels.forEach((label) => label.addEventListener('click', onLabelClick));

  const before = { className: control.className, tabindex: control.getAttribute('tabindex'), hidden: control.getAttribute('aria-hidden') };
  control.classList.add('pwf-native-hidden');
  control.tabIndex = -1;
  control.setAttribute('aria-hidden', 'true');
  control.pwfFace = { root: face, focusTarget };

  // The browser cannot point at a hidden control, so the face reports instead.
  let message = null;
  const clearMessage = () => {
    message?.remove();
    message = null;
    focusTarget.removeAttribute('aria-invalid');
  };
  const onInvalid = (event) => {
    if (control.form?.hasAttribute('data-pwf-validate')) return;
    event.preventDefault();
    focusTarget.setAttribute('aria-invalid', 'true');
    if (!message) {
      message = element(documentRef, 'p', 'pwf-error');
      message.setAttribute('role', 'alert');
      face.after(message);
    }
    message.textContent = control.validationMessage;
    if (control.form?.querySelector(':invalid') === control) focusTarget.focus();
  };
  const onChange = () => { if (control.validity?.valid) clearMessage(); };
  control.addEventListener('invalid', onInvalid);
  control.addEventListener('change', onChange);

  return () => {
    clearMessage();
    control.removeEventListener('invalid', onInvalid);
    control.removeEventListener('change', onChange);
    labels.forEach((label) => label.removeEventListener('click', onLabelClick));
    control.className = before.className;
    if (before.tabindex === null) control.removeAttribute('tabindex');
    else control.setAttribute('tabindex', before.tabindex);
    if (before.hidden === null) control.removeAttribute('aria-hidden');
    else control.setAttribute('aria-hidden', before.hidden);
    delete control.pwfFace;
    face.remove();
  };
}

/** Announce a change of the value the way a native control would. */
export function announceValue(control) {
  const view = control.ownerDocument.defaultView;
  control.dispatchEvent(new view.Event('input', { bubbles: true }));
  control.dispatchEvent(new view.Event('change', { bubbles: true }));
}

/** Call render after the control changed from outside: events, reset, or markup. */
export function watchControl(control, render) {
  const view = control.ownerDocument.defaultView;
  const onReset = () => view.setTimeout(render, 0);
  control.addEventListener('change', render);
  control.form?.addEventListener('reset', onReset);
  const observer = view.MutationObserver ? new view.MutationObserver(render) : null;
  observer?.observe(control, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'required', 'min', 'max', 'label', 'selected'] });
  return {
    /** Forget changes the field made itself. */
    flush: () => observer?.takeRecords(),
    disconnect() {
      control.removeEventListener('change', render);
      control.form?.removeEventListener('reset', onReset);
      observer?.disconnect();
    }
  };
}

/**
 * Where a popup goes: below its anchor, or above when there is clearly more
 * room, never outside the viewport.
 * @returns {{ top: number, left: number, width: number, maxHeight: number, placement: 'below'|'above' }}
 */
export function placePopup(anchor, size, viewport, { gap = 4, margin = 8, limit = 360 } = {}) {
  const below = viewport.height - anchor.bottom - gap - margin;
  const above = anchor.top - gap - margin;
  const placement = size.height > below && above > below ? 'above' : 'below';
  const maxHeight = Math.max(96, Math.min(limit, placement === 'below' ? below : above));
  const width = Math.min(Math.max(anchor.width, size.width), viewport.width - 2 * margin);
  const left = Math.max(margin, Math.min(anchor.left, viewport.width - margin - width));
  const height = Math.min(size.height, maxHeight);
  const top = placement === 'below' ? anchor.bottom + gap : Math.max(margin, anchor.top - gap - height);
  return { top, left, width, maxHeight, placement };
}

/**
 * Show a popup in the top layer (the popover API where available), so that no
 * dialog or scrolling box cuts it off, and keep it next to its anchor.
 */
export function createPopup(popup, anchor, { matchWidth = true } = {}) {
  const view = popup.ownerDocument.defaultView;
  const native = typeof popup.showPopover === 'function';
  let open = false;
  popup.classList.add('pwf-popup');
  if (native) popup.setAttribute('popover', 'manual');
  else popup.hidden = true;

  const position = () => {
    if (!open) return;
    popup.style.maxHeight = '';
    popup.style.width = matchWidth ? `${anchor.getBoundingClientRect().width}px` : '';
    const box = popup.getBoundingClientRect();
    const root = popup.ownerDocument.documentElement;
    const place = placePopup(anchor.getBoundingClientRect(), { width: box.width, height: popup.scrollHeight },
      { width: root.clientWidth, height: root.clientHeight }, matchWidth ? {} : { limit: 460 });
    Object.assign(popup.style, { top: `${place.top}px`, left: `${place.left}px`, width: `${place.width}px`, maxHeight: `${place.maxHeight}px` });
    popup.dataset.pwfPlacement = place.placement;
  };

  return {
    isOpen: () => open,
    position,
    open() {
      if (open) return;
      open = true;
      if (native) popup.showPopover();
      else popup.hidden = false;
      position();
      view.addEventListener('scroll', position, true);
      view.addEventListener('resize', position);
    },
    close() {
      if (!open) return;
      open = false;
      view.removeEventListener('scroll', position, true);
      view.removeEventListener('resize', position);
      if (native) popup.hidePopover();
      else popup.hidden = true;
    }
  };
}
