import { createDocumentLinkResolver, initMarkdownViewers } from '../../dist/markdown-viewer.js';
import { DOCUMENTS, documentRoute } from './documents.js';
import './shell.js';
import { t } from '../i18n/demo.js';

const parameters = new URLSearchParams(location.search);
const requestedId = parameters.get('doc') || 'docs';
const activeId = Object.hasOwn(DOCUMENTS, requestedId) ? requestedId : 'docs';
const activeDocument = DOCUMENTS[activeId];
const raw = activeDocument.raw === true || parameters.has('raw');
const viewer = document.querySelector('[data-pwf-markdown-viewer]');
viewer.dataset.pwfMarkdownSrc = activeDocument.source;
viewer.toggleAttribute('data-pwf-markdown-raw', raw);
// The documents are written in English whatever language the interface uses.
viewer.lang = 'en';
document.querySelectorAll('[data-document-title]').forEach((title) => { title.textContent = t(activeDocument.title); });
document.querySelectorAll('[data-document-category]').forEach((category) => { category.textContent = t(activeDocument.section); });
document.querySelectorAll('[data-document-source]').forEach((sourceLink) => { sourceLink.href = activeDocument.source; });
document.title = t('{title} · PWF Dokumentation', { title: t(activeDocument.title) });

document.querySelectorAll('[data-document-id]').forEach((link) => {
  if (link.dataset.documentId === activeId) link.setAttribute('aria-current', 'page');
});

// Switches between the rendered page and its source, like a repository viewer.
document.querySelectorAll('[data-document-mode]').forEach((link) => {
  link.href = documentRoute(activeId, { raw: !raw });
  link.textContent = t(raw ? 'Gerendert' : 'Quelltext');
  link.hidden = activeDocument.raw === true;
});

await initMarkdownViewers(document, {
  messages: { failed: t('Das Dokument konnte nicht eingebettet geladen werden.'), openSource: t('Quelldatei direkt öffnen.') },
  resolveLink: createDocumentLinkResolver({ documents: DOCUMENTS, current: activeId, base: location.href, route: documentRoute })
});

// The content arrives after the browser looked for the fragment, so look again.
if (location.hash && !raw) {
  let id = location.hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch { /* Keep the literal fragment. */ }
  document.getElementById(id)?.scrollIntoView();
}
