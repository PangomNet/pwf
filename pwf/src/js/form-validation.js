/**
 * Show the browser's constraint validation inside the page: a message at each
 * field and a summary that links to them. The rules stay in the HTML
 * attributes. The server must still validate everything it receives.
 */
import { element, fill, uniqueId, wording } from './form-widget.js';

const LABELS = Object.freeze({
  en: { summary: 'Please check these fields:', required: 'Please fill in this field.', email: 'Enter an email address such as name@example.org.', url: 'Enter a complete web address.', tooShort: 'Use at least {min} characters.', tooLong: 'Use at most {max} characters.', min: 'The value must be at least {min}.', max: 'The value must be at most {max}.', step: 'This value is not one of the allowed steps.', pattern: 'The input does not have the expected format.', badInput: 'This input cannot be read.' },
  de: { summary: 'Bitte prüfe diese Felder:', required: 'Bitte fülle dieses Feld aus.', email: 'Gib eine E-Mail-Adresse ein, etwa name@example.org.', url: 'Gib eine vollständige Webadresse ein.', tooShort: 'Verwende mindestens {min} Zeichen.', tooLong: 'Verwende höchstens {max} Zeichen.', min: 'Der Wert muss mindestens {min} sein.', max: 'Der Wert darf höchstens {max} sein.', step: 'Dieser Wert passt nicht zu den erlaubten Schritten.', pattern: 'Die Eingabe hat nicht das erwartete Format.', badInput: 'Diese Eingabe kann nicht gelesen werden.' }
});

/**
 * The message for an invalid control. data-pwf-error on the control replaces
 * every built-in text.
 */
export function describeValidity(control, text = LABELS.en) {
  const { validity } = control;
  if (validity.valid) return '';
  if (control.dataset?.pwfError) return control.dataset.pwfError;
  if (validity.customError) return control.validationMessage;
  if (validity.valueMissing) return text.required;
  if (validity.typeMismatch) return control.type === 'email' ? text.email : control.type === 'url' ? text.url : text.pattern;
  if (validity.tooShort) return fill(text.tooShort, { min: control.minLength });
  if (validity.tooLong) return fill(text.tooLong, { max: control.maxLength });
  if (validity.rangeUnderflow) return fill(text.min, { min: control.min });
  if (validity.rangeOverflow) return fill(text.max, { max: control.max });
  if (validity.stepMismatch) return text.step;
  if (validity.patternMismatch) return control.title || text.pattern;
  if (validity.badInput) return text.badInput;
  return control.validationMessage;
}

/**
 * @param {HTMLFormElement} form
 * @param {{ labels?: Record<string, string> }} [options]
 */
export function createValidation(form, options = {}) {
  const documentRef = form.ownerDocument;
  const text = wording(LABELS, documentRef, options.labels);
  const shown = new Map();
  let summary = null;
  const hadNoValidate = form.noValidate;
  form.noValidate = true;
  form.setAttribute('data-pwf-validate', '');

  const target = (control) => control.pwfFace?.focusTarget || control;
  const anchor = (control) => control.pwfFace?.root || control.closest('.pwf-number, label') || control;
  const nameOf = (control) => {
    const label = control.labels?.[0];
    const name = (control.closest('fieldset')?.querySelector('legend') && ['radio', 'checkbox'].includes(control.type)
      ? control.closest('fieldset').querySelector('legend')
      : label?.querySelector('.pwf-label') || label)?.textContent.trim() || control.name || control.id;
    // The summary adds its own colon after the name.
    return name.replace(/[.:!?]+$/, '');
  };

  function clear(control) {
    const entry = shown.get(control);
    if (!entry) return;
    entry.message.remove();
    const focusTarget = target(control);
    focusTarget.removeAttribute('aria-invalid');
    const rest = (focusTarget.getAttribute('aria-describedby') || '').split(' ').filter((id) => id && id !== entry.message.id);
    if (rest.length) focusTarget.setAttribute('aria-describedby', rest.join(' '));
    else focusTarget.removeAttribute('aria-describedby');
    shown.delete(control);
  }

  function mark(control) {
    let entry = shown.get(control);
    if (!entry) {
      const message = element(documentRef, 'p', 'pwf-error pwf-field-error');
      message.id = uniqueId('error');
      anchor(control).after(message);
      const focusTarget = target(control);
      focusTarget.setAttribute('aria-describedby', `${focusTarget.getAttribute('aria-describedby') || ''} ${message.id}`.trim());
      entry = { message };
      shown.set(control, entry);
    }
    target(control).setAttribute('aria-invalid', 'true');
    entry.message.textContent = describeValidity(control, text);
  }

  function invalidControls() {
    const groups = new Set();
    return [...form.elements].filter((control) => {
      if (!control.willValidate || control.validity.valid) return false;
      if (control.type !== 'radio') return true;
      if (groups.has(control.name)) return false;
      groups.add(control.name);
      return true;
    });
  }

  function renderSummary(controls) {
    summary?.remove();
    summary = null;
    if (!controls.length) return;
    summary = element(documentRef, 'div', 'pwf-alert pwf-alert--danger pwf-form-summary');
    summary.setAttribute('role', 'alert');
    summary.tabIndex = -1;
    const list = element(documentRef, 'ul');
    for (const control of controls) {
      const item = element(documentRef, 'li');
      const link = element(documentRef, 'a', '', `${nameOf(control)}: ${describeValidity(control, text)}`);
      const focusTarget = target(control);
      focusTarget.id ||= uniqueId('field');
      link.href = `#${focusTarget.id}`;
      link.addEventListener('click', (event) => {
        event.preventDefault();
        focusTarget.focus();
        focusTarget.scrollIntoView({ block: 'center' });
      });
      item.append(link);
      list.append(item);
    }
    summary.append(element(documentRef, 'strong', '', text.summary), list);
    form.prepend(summary);
  }

  const check = () => {
    const invalid = invalidControls();
    [...shown.keys()].filter((control) => !invalid.includes(control)).forEach(clear);
    invalid.forEach(mark);
    renderSummary(invalid);
    if (invalid.length) summary.focus();
    return !invalid.length;
  };

  const onSubmit = (event) => {
    if (event.submitter?.formNoValidate || check()) return;
    // Handlers of the application must not see a submission that cannot happen.
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  // Messages disappear as soon as a field is right; they never appear mid-typing.
  const onEdit = (event) => {
    const control = event.target;
    if (!shown.has(control)) return;
    if (control.validity.valid) clear(control);
    else mark(control);
    // The summary follows along without taking the focus.
    if (summary) renderSummary(invalidControls().filter((item) => shown.has(item)));
  };
  const onReset = () => {
    [...shown.keys()].forEach(clear);
    renderSummary([]);
  };

  form.addEventListener('submit', onSubmit, true);
  form.addEventListener('input', onEdit);
  form.addEventListener('change', onEdit);
  form.addEventListener('reset', onReset);

  return {
    check,
    destroy() {
      onReset();
      form.removeEventListener('submit', onSubmit, true);
      form.removeEventListener('input', onEdit);
      form.removeEventListener('change', onEdit);
      form.removeEventListener('reset', onReset);
      form.noValidate = hadNoValidate;
      form.removeAttribute('data-pwf-validate');
    }
  };
}
