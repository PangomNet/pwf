function getDialog(root, id) {
  if (!id) return null;
  const candidate = root.getElementById ? root.getElementById(id) : null;
  return candidate?.matches?.('dialog, [role="dialog"]') ? candidate : null;
}

function isOutside(event, dialog) {
  const bounds = dialog.getBoundingClientRect();
  return event.clientX < bounds.left || event.clientX > bounds.right ||
    event.clientY < bounds.top || event.clientY > bounds.bottom;
}

const focusable = (scope) => [
  'button:not(:disabled)', '[href]', 'input:not([type="hidden"]):not(:disabled)',
  'select:not(:disabled)', 'textarea:not(:disabled)', '[tabindex]:not([tabindex="-1"])'
].map((selector) => `${scope}${selector}`).join(', ');

// Initial focus: an explicit target, then the content, then a dismissing action
// (never a title bar control or a possibly destructive button), then anything.
const FOCUS_ORDER = [
  '[autofocus], [data-pwf-dialog-focus]',
  focusable('.pwf-dialog__body '),
  '.pwf-dialog__footer [data-pwf-dialog-close]',
  focusable('')
];

export function openDialog(dialog, trigger = null) {
  if (!dialog) return false;
  dialog.__pwfReturnFocus = trigger || document.activeElement;
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else {
    dialog.hidden = false;
    dialog.setAttribute('open', '');
    dialog.setAttribute('aria-modal', 'true');
  }
  const focusTarget = FOCUS_ORDER.reduce((found, selector) => found || dialog.querySelector(selector), null);
  focusTarget?.focus();
  if (focusTarget?.matches?.('[data-pwf-dialog-select]') && typeof focusTarget.select === 'function') {
    focusTarget.select();
  }
  return true;
}

export function closeDialog(dialog, returnValue = '') {
  if (!dialog) return false;
  if (typeof dialog.close === 'function' && dialog.open) dialog.close(returnValue);
  else {
    dialog.hidden = true;
    dialog.removeAttribute('open');
    dialog.removeAttribute('aria-modal');
  }
  dialog.__pwfReturnFocus?.focus?.();
  return true;
}

function isControlChanged(control) {
  if (control.type === 'checkbox' || control.type === 'radio') return control.checked !== control.defaultChecked;
  if (control.options) {
    const options = [...control.options];
    if (control.multiple) return options.some((option) => option.selected !== option.defaultSelected);
    // A single select without a "selected" attribute starts on its first option.
    const initial = options.reduce((found, option, index) => (option.defaultSelected ? index : found), 0);
    return options.length > 0 && control.selectedIndex !== initial;
  }
  return control.value !== control.defaultValue;
}

/** Report whether any form control in a dialog differs from its initial markup value. */
export function hasUnsavedChanges(dialog) {
  const controls = dialog.querySelectorAll(
    'input:not([type="hidden"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="image"]), textarea, select'
  );
  return [...controls].some(isControlChanged);
}

const DEFAULT_DISCARD_MESSAGE = 'There are unsaved changes. Close anyway?';

/**
 * Add delegated open/close behavior for data-pwf-dialog-* controls.
 *
 * Dialogs marked with data-pwf-confirm-dirty ask before a backdrop click, a
 * data-pwf-dialog-close control, or Escape discards changed form controls. The
 * attribute value, when present, is used as the question.
 *
 * @param {Document|Element} [root]
 * @param {{ confirmDiscard?: (message: string, dialog: Element) => boolean }} [options]
 *   confirmDiscard must answer synchronously; the default uses window.confirm.
 */
export function initDialogs(root = document, { confirmDiscard = (message) => window.confirm(message) } = {}) {
  const needsConfirmation = (dialog) => Boolean(dialog?.hasAttribute?.('data-pwf-confirm-dirty')) && hasUnsavedChanges(dialog);
  const mayDiscard = (dialog) => !needsConfirmation(dialog) ||
    confirmDiscard(dialog.getAttribute('data-pwf-confirm-dirty') || DEFAULT_DISCARD_MESSAGE, dialog);

  // A backdrop click only counts when the pointer also went down on the
  // backdrop; otherwise selecting text and releasing outside closes the dialog.
  let pressedBackdrop = null;
  const onPointerDown = (event) => {
    const dialog = event.target.closest?.('dialog[data-pwf-dialog-backdrop-close][open]');
    pressedBackdrop = dialog && event.target === dialog && isOutside(event, dialog) ? dialog : null;
  };

  const onKeyDown = (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
    const dialog = event.target.closest?.('dialog[data-pwf-confirm-dirty][open], [role="dialog"][data-pwf-confirm-dirty][open]');
    if (!needsConfirmation(dialog)) return;
    event.preventDefault();
    if (mayDiscard(dialog)) closeDialog(dialog);
  };

  // Covers close requests without a key event, such as the Android back gesture.
  // File inputs also emit "cancel", so only events targeting a dialog count.
  const onCancel = (event) => {
    if (event.target.matches?.('dialog') && !mayDiscard(event.target)) event.preventDefault();
  };

  const onClick = (event) => {
    const pressed = pressedBackdrop;
    pressedBackdrop = null;
    const backdropDialog = event.target.closest?.('dialog[data-pwf-dialog-backdrop-close][open]');
    if (backdropDialog && event.target === backdropDialog) {
      if (isOutside(event, backdropDialog)) {
        if (pressed === backdropDialog && mayDiscard(backdropDialog)) closeDialog(backdropDialog);
        return;
      }
    }

    const openTrigger = event.target.closest?.('[data-pwf-dialog-open]');
    if (openTrigger) {
      event.preventDefault();
      openDialog(getDialog(root, openTrigger.dataset.pwfDialogOpen), openTrigger);
      return;
    }

    const maximizeTrigger = event.target.closest?.('[data-pwf-dialog-maximize]');
    if (maximizeTrigger) {
      event.preventDefault();
      const dialog = maximizeTrigger.closest('dialog, [role="dialog"]');
      if (dialog) maximizeTrigger.setAttribute('aria-pressed', String(dialog.toggleAttribute('data-pwf-maximized')));
      return;
    }

    const closeTrigger = event.target.closest?.('[data-pwf-dialog-close]');
    if (closeTrigger) {
      event.preventDefault();
      const dialog = closeTrigger.closest('dialog, [role="dialog"]');
      if (mayDiscard(dialog)) closeDialog(dialog, closeTrigger.dataset.pwfDialogClose || '');
    }
  };

  const listeners = [['pointerdown', onPointerDown, true], ['keydown', onKeyDown, false], ['cancel', onCancel, true], ['click', onClick, false]];
  listeners.forEach(([type, listener, capture]) => root.addEventListener(type, listener, capture));
  return () => listeners.forEach(([type, listener, capture]) => root.removeEventListener(type, listener, capture));
}
