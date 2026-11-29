/*
 * Offline support. The network comes first, so a new version is used as soon as
 * it can be loaded; the saved copy answers only without a connection. Only the
 * files listed here are ever saved.
 */
const CACHE = 'pwf-calculator-2';

const THEMES = [
  'standard', 'quiet', 'high-contrast', 'pangom', 'pangom-light', 'metro', 'glass', 'deepin', 'booster', 'paper',
  'expressive', 'panplay-studio', 'the-player', 'lite', 'loud', 'gaming-daddy', 'aqua', 'aero', 'experience',
  'chunky-90s', 'black-edition', 'australian-toddler', 'artwork', 'stadium', 'pride', 'winter'
];

const MODULES = [
  'addons', 'combobox', 'config', 'date-field', 'dialog', 'dismissible', 'file-drop', 'form-validation', 'form-widget',
  'forms', 'language', 'launcher', 'markdown-viewer', 'number-field', 'page-progress', 'preference-controls',
  'preferences', 'preloader', 'pwf', 'scroll-rail', 'settings', 'settings-panel', 'shell', 'tabs', 'theme-catalog',
  'theme-manager', 'theme-picker', 'toast'
];

const FILES = [
  './', './app.css', './manifest.webmanifest', './icon.svg',
  './js/actions.js', './js/app.js', './js/converter.js', './js/converter-view.js', './js/dates.js', './js/date-view.js',
  './js/engine.js', './js/format.js', './js/functions.js', './js/graph-math.js', './js/graph-view.js', './js/keys.js',
  './js/programmer.js', './js/rational.js', './js/scientific.js', './js/strings.js', './js/units-data.js',
  '../../../dist/pwf.css',
  ...MODULES.map((name) => `../../../dist/${name}.js`),
  ...THEMES.map((name) => `../../../dist/themes/${name}.css`)
];

const addresses = () => new Set(FILES.map((file) => new URL(file, self.location.href).href));

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((name) => name.startsWith('pwf-calculator-') && name !== CACHE).map((name) => caches.delete(name))))
    .then(() => self.clients.claim()));
});

/** The address a request is saved under: without ?hl= or ?theme=, and the folder for its index.html. */
function keyOf(request) {
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  url.pathname = url.pathname.replace(/\/index\.html$/, '/');
  return url.href;
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const key = keyOf(event.request);
  if (!addresses().has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(event.request);
      if (response.ok) event.waitUntil(cache.put(key, response.clone()));
      return response;
    } catch (error) {
      const saved = await cache.match(key);
      if (saved) return saved;
      throw error;
    }
  })());
});
