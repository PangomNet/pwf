/**
 * A drop area with a removable file list around a native file input, which keeps
 * the files and is submitted with the form. The checks here help visitors; they
 * are no protection. A server must check every upload again.
 */
import { announceValue, button, element, fill, icon, mountFace, watchControl, wording } from './form-widget.js';

const LABELS = Object.freeze({
  en: { one: 'Choose a file or drop it here', many: 'Choose files or drop them here', remove: 'Remove {name}', type: '{name}: this type is not accepted.', size: '{name}: larger than {limit}.', count: 'Only one file can be chosen.', list: 'Chosen files' },
  de: { one: 'Datei wählen oder hier ablegen', many: 'Dateien wählen oder hier ablegen', remove: '{name} entfernen', type: '{name}: Dieser Dateityp wird nicht angenommen.', size: '{name}: größer als {limit}.', count: 'Es kann nur eine Datei gewählt werden.', list: 'Gewählte Dateien' }
});

const UPLOAD = 'M12 16V4M7 9l5-5 5 5M4 17v3h16v-3';
const CROSS = 'M6 6l12 12M18 6 6 18';

/** Whether a file satisfies an accept attribute such as "image/*,.pdf". */
export function matchesAccept(file, accept) {
  const rules = String(accept || '').toLowerCase().split(',').map((rule) => rule.trim()).filter(Boolean);
  if (!rules.length) return true;
  const name = file.name.toLowerCase();
  const type = String(file.type || '').toLowerCase();
  return rules.some((rule) => (rule.startsWith('.') ? name.endsWith(rule)
    : rule.endsWith('/*') ? type.startsWith(rule.slice(0, -1)) : type === rule));
}

/** Bytes from "500", "200KB", "5 MB", or "1GB" (steps of 1024); 0 means no limit. */
export function parseSize(value) {
  const match = String(value || '').trim().match(/^(\d+(?:\.\d+)?)\s*(B|KB|MB|GB)?$/i);
  return match ? Math.round(Number(match[1]) * 1024 ** ['B', 'KB', 'MB', 'GB'].indexOf((match[2] || 'B').toUpperCase())) : 0;
}

export function formatSize(bytes, locale = 'en') {
  const units = ['B', 'KB', 'MB', 'GB'];
  const power = Math.min(units.length - 1, bytes > 0 ? Math.floor(Math.log2(bytes) / 10) : 0);
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: power ? 1 : 0 }).format(bytes / 1024 ** power)} ${units[power]}`;
}

export function createFileDrop(input, options = {}) {
  const documentRef = input.ownerDocument;
  const view = documentRef.defaultView;
  const text = wording(LABELS, documentRef, options.labels);
  const locale = documentRef.documentElement.lang || 'en';
  const limit = parseSize(options.maxSize ?? input.dataset.pwfMaxSize);

  const face = element(documentRef, 'div', 'pwf-file-drop');
  const zone = button(documentRef, 'pwf-file-drop__zone', '');
  const caption = element(documentRef, 'span', '', input.multiple ? text.many : text.one);
  caption.id = `${input.id || 'pwf-file'}-caption-${Math.round(view.performance.now())}`;
  zone.append(icon(documentRef, UPLOAD), caption);
  const list = element(documentRef, 'ul', 'pwf-file-drop__list');
  list.setAttribute('aria-label', text.list);
  const problems = element(documentRef, 'p', 'pwf-error');
  problems.setAttribute('role', 'alert');
  face.append(zone, list, problems);
  const unmount = mountFace(input, face, zone);
  // The button is named by the field's label and says what it does.
  const labelled = zone.getAttribute('aria-labelledby');
  zone.setAttribute('aria-labelledby', `${labelled || ''} ${caption.id}`.trim());
  zone.removeAttribute('aria-label');

  let own = false;
  const setFiles = (files) => {
    const transfer = new view.DataTransfer();
    files.forEach((file) => transfer.items.add(file));
    input.files = transfer.files;
  };

  function review(files) {
    const messages = [];
    let accepted = files.filter((file) => {
      if (!matchesAccept(file, input.accept)) messages.push(fill(text.type, { name: file.name }));
      else if (limit && file.size > limit) messages.push(fill(text.size, { name: file.name, limit: formatSize(limit, locale) }));
      else return true;
      return false;
    });
    if (!input.multiple && accepted.length > 1) {
      messages.push(text.count);
      accepted = accepted.slice(0, 1);
    }
    problems.textContent = messages.join(' ');
    return accepted;
  }

  function render() {
    zone.disabled = input.disabled;
    list.replaceChildren(...[...input.files].map((file, index) => {
      const row = element(documentRef, 'li', 'pwf-file-drop__file');
      row.append(element(documentRef, 'span', 'pwf-file-drop__name', file.name), element(documentRef, 'span', 'pwf-file-drop__size', formatSize(file.size, locale)));
      const remove = button(documentRef, 'pwf-combobox__button', fill(text.remove, { name: file.name }));
      remove.append(icon(documentRef, CROSS));
      remove.disabled = input.disabled;
      remove.addEventListener('click', () => {
        setFiles([...input.files].filter((_, position) => position !== index));
        problems.textContent = '';
        notify();
        zone.focus();
      });
      row.append(remove);
      return row;
    }));
  }

  function notify() {
    own = true;
    announceValue(input);
    own = false;
    render();
  }

  // Files chosen in the system dialog are checked like dropped ones.
  const onChoose = () => {
    if (own) return;
    const files = [...input.files];
    const accepted = review(files);
    if (accepted.length !== files.length) setFiles(accepted);
    render();
  };
  const onDrag = (event) => {
    if (input.disabled || !event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    face.setAttribute('data-pwf-dragging', '');
  };
  const onLeave = (event) => { if (!face.contains(event.relatedTarget)) face.removeAttribute('data-pwf-dragging'); };
  const onDrop = (event) => {
    if (input.disabled || !event.dataTransfer?.files.length) return;
    event.preventDefault();
    face.removeAttribute('data-pwf-dragging');
    const accepted = review([...event.dataTransfer.files]);
    if (!accepted.length) return;
    setFiles(input.multiple ? [...input.files, ...accepted] : accepted);
    notify();
  };

  zone.addEventListener('click', () => input.click());
  input.addEventListener('change', onChoose);
  face.addEventListener('dragenter', onDrag);
  face.addEventListener('dragover', onDrag);
  face.addEventListener('dragleave', onLeave);
  face.addEventListener('drop', onDrop);
  const watcher = watchControl(input, render);
  render();

  return {
    refresh: render,
    destroy() {
      watcher.disconnect();
      input.removeEventListener('change', onChoose);
      unmount();
    }
  };
}
