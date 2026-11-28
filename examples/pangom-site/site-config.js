/**
 * Application settings of the example. A deployment adds real assets and texts
 * through site-assets/config.json (ignored by Git, see README.md); without that
 * file the example runs with what the repository ships.
 */
export const DEFAULT_CONFIG = Object.freeze({
  stylesheet: '',
  globeTexture: '',
  feed: './feed.json',
  strings: '',
  lines: '',
  escalation: '',
  errorSound: '',
  icons: {},
  // Whose sky it is: the original site lights the globe as seen from central Germany.
  observer: { longitude: 10.45, latitude: 51.16 },
  links: {}
});

export async function loadSiteConfig(url = './site-assets/config.json') {
  const override = await loadJson(url);
  return { ...DEFAULT_CONFIG, ...(override || {}) };
}

/** @returns {Promise<any|null>} parsed JSON, or null when it is not available */
export async function loadJson(url) {
  if (!url) return null;
  try {
    const response = await fetch(url);
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

export function addStylesheet(url) {
  if (!url) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = url;
  document.head.append(link);
}

export function readSettings(storage, key = 'pwf.pangom-site') {
  try {
    return JSON.parse(storage?.getItem(key) || '{}') || {};
  } catch {
    return {};
  }
}

export function writeSettings(storage, value, key = 'pwf.pangom-site') {
  try {
    storage?.setItem(key, JSON.stringify(value));
  } catch { /* Private mode or full quota: the choice lasts for this page. */ }
}

export function safeStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
