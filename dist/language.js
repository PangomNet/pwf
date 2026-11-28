/**
 * Choosing a language and translating a server-rendered page.
 *
 * The order of precedence is: the address (?hl=en), the visitor's saved choice,
 * the browser's language list, and finally the fallback. Importing this module
 * has no side effects, and everything works without storage.
 */

const DEFAULT_KEY = 'pwf.language';

const normalize = (code) => String(code ?? '').trim().toLowerCase().replaceAll('_', '-');

/**
 * Match one requested code against the offered languages: exactly, then by its
 * base language ("de-AT" finds "de"), then a regional offer of the same base
 * ("zh" finds "zh-Hans").
 * @returns {string} the offered code as written in available, or ''
 */
export function matchLanguage(code, available) {
  const wanted = normalize(code);
  if (!wanted) return '';
  const base = wanted.split('-')[0];
  return available.find((item) => normalize(item) === wanted) ||
    available.find((item) => normalize(item) === base) ||
    available.find((item) => normalize(item).split('-')[0] === base) ||
    '';
}

/**
 * Pick a language without touching the browser.
 * @param {object} options
 * @param {string[]} options.available offered codes
 * @param {string} [options.requested] explicit request, such as from the address
 * @param {string} [options.stored] saved choice
 * @param {readonly string[]} [options.preferred] browser list, most wanted first
 * @param {string} [options.fallback]
 * @returns {{ language: string, source: 'address'|'saved'|'browser'|'fallback' }}
 */
export function negotiateLanguage({ available, requested = '', stored = '', preferred = [], fallback = 'en' }) {
  const candidates = [['address', [requested]], ['saved', [stored]], ['browser', preferred]];
  for (const [source, codes] of candidates) {
    for (const code of codes) {
      const language = matchLanguage(code, available);
      if (language) return { language, source };
    }
  }
  return { language: matchLanguage(fallback, available) || available[0], source: 'fallback' };
}

const read = (storage, key) => {
  try {
    return storage?.getItem(key) || '';
  } catch {
    return '';
  }
};

/**
 * Detect the language of this visit. Nothing is stored.
 * @param {object} options
 * @param {string[]} options.available
 * @param {string} [options.fallback]
 * @param {string} [options.parameter] query parameter that overrides everything
 * @param {Pick<Storage, 'getItem'>|null} [options.storage]
 * @param {string} [options.storageKey]
 * @param {{ search: string }} [options.location]
 * @param {{ languages?: readonly string[], language?: string }} [options.navigator]
 */
export function detectLanguage({
  available,
  fallback = 'en',
  parameter = 'hl',
  storage = null,
  storageKey = DEFAULT_KEY,
  location = globalThis.location,
  navigator = globalThis.navigator
}) {
  const preferred = navigator?.languages?.length ? navigator.languages : [navigator?.language].filter(Boolean);
  return negotiateLanguage({
    available,
    fallback,
    preferred,
    requested: new URLSearchParams(location?.search || '').get(parameter) || '',
    stored: read(storage, storageKey)
  });
}

/** Save a visitor's explicit choice. Returns false when it could not be kept. */
export function rememberLanguage(language, { storage = null, storageKey = DEFAULT_KEY } = {}) {
  try {
    storage?.setItem(storageKey, language);
    return Boolean(storage);
  } catch {
    return false;
  }
}

/** The address of the current page in another language. */
export function languageAddress(language, href, parameter = 'hl') {
  const url = new URL(href);
  url.searchParams.set(parameter, language);
  return url.href;
}

/**
 * Create a translator. The source text is the key, so an untranslated text stays
 * readable. "{name}" placeholders are filled from values.
 * @param {Record<string, string>} [messages]
 */
export function createTranslator(messages = {}) {
  return (text, values = {}) => {
    const found = Object.hasOwn(messages, text) ? messages[text] : text;
    return found.replace(/\{(\w+)\}/g, (match, name) => (Object.hasOwn(values, name) ? String(values[name]) : match));
  };
}

/** Attributes whose values people read or hear. */
export const TRANSLATABLE_ATTRIBUTES = Object.freeze([
  'aria-label', 'aria-description', 'title', 'placeholder', 'alt', 'label',
  'data-pwf-confirm-dirty', 'data-pwf-groupbox', 'data-pwf-launcher-label',
  'data-pwf-placeholder', 'data-pwf-description', 'data-pwf-error'
]);

const SKIPPED = new Set(['SCRIPT', 'STYLE', 'PRE', 'CODE', 'TEXTAREA']);

/**
 * Translate the text and readable attributes below root once. Code, text areas,
 * and anything inside translate="no" stay untouched. Surrounding whitespace is
 * kept, and runs of whitespace inside a key count as one space.
 * @param {Element} root
 * @param {(text: string) => string} translate
 * @param {{ attributes?: string[] }} [options] further attributes to translate
 */
export function translateDocument(root, translate, { attributes = [] } = {}) {
  const names = [...TRANSLATABLE_ATTRIBUTES, ...attributes];
  const convert = (value) => {
    const key = value.replace(/\s+/g, ' ').trim();
    if (!key) return null;
    const result = translate(key);
    return result === key ? null : `${/^\s/.test(value) ? ' ' : ''}${result}${/\s$/.test(value) ? ' ' : ''}`;
  };
  const walk = (node) => {
    if (node.nodeType === 3) {
      const next = convert(node.nodeValue);
      if (next !== null) node.nodeValue = next;
      return;
    }
    if (node.nodeType !== 1 || node.getAttribute('translate') === 'no') return;
    for (const name of names) {
      const value = node.getAttribute(name);
      const next = value === null ? null : convert(value);
      if (next !== null) node.setAttribute(name, next);
    }
    // Code and typed text stay as they are; their attributes were handled above.
    if (!SKIPPED.has(node.tagName)) [...node.childNodes].forEach(walk);
  };
  walk(root);
}

/**
 * Connect every select[data-pwf-language]. Choosing a language saves it and
 * loads the page again in that language, so no text is left behind. The control
 * is enabled here; write it disabled so it does nothing misleading without
 * JavaScript.
 * @returns {() => void} cleanup
 */
export function initLanguageControls(root, { language, parameter = 'hl', storage = null, storageKey = DEFAULT_KEY, location = globalThis.location } = {}) {
  const controls = [...root.querySelectorAll('select[data-pwf-language]')];
  const onChange = (event) => {
    const next = event.target.value;
    rememberLanguage(next, { storage, storageKey });
    location.assign(languageAddress(next, location.href, parameter));
  };
  controls.forEach((control) => {
    if (language) control.value = language;
    control.disabled = false;
    control.addEventListener('change', onChange);
  });
  return () => controls.forEach((control) => control.removeEventListener('change', onChange));
}
