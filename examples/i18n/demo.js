/**
 * Language of the demo pages: German and English. This is application code of
 * the examples, built on the language module of the framework.
 */
import { createTranslator, detectLanguage, initLanguageControls, translateDocument } from '../../dist/language.js';
import german from './de.js';
import english from './en.js';

export const LANGUAGES = Object.freeze(['de', 'en']);
export const DICTIONARIES = Object.freeze({ de: german, en: english });

export const storage = (() => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
})();

export const { language } = detectLanguage({ available: [...LANGUAGES], fallback: 'en', storage });
export const t = createTranslator(DICTIONARIES[language]);

/** Add a language field to a container, unless the page already brings one. */
function addLanguageField(documentRef, container) {
  if (!container || container.querySelector('[data-pwf-language]')) return;
  const select = documentRef.createElement('select');
  select.className = 'pwf-select';
  select.dataset.pwfLanguage = '';
  select.setAttribute('aria-label', language === 'de' ? 'Sprache' : 'Language');
  for (const [code, name] of [['de', 'Deutsch'], ['en', 'English']]) {
    const option = documentRef.createElement('option');
    option.value = code;
    option.lang = code;
    option.textContent = name;
    select.append(option);
  }
  container.append(select);
}

/** Translate the page once and offer the language choice. Call before other demo code. */
export function localize(documentRef = document) {
  documentRef.documentElement.lang = language;
  translateDocument(documentRef.documentElement, t, { attributes: ['data-shell-search-text'] });
  addLanguageField(documentRef, documentRef.querySelector('.pwf-app__footer-meta, [data-demo-language]'));
  initLanguageControls(documentRef, { language, storage });
}
