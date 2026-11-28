/**
 * Settings of a running page: the operator's configuration, plus the visitor's
 * own choices for the settings the operator handed over.
 */
import { SETTINGS, coerceSetting, normalizeConfig } from './config.js';
import { applyPreferences } from './preferences.js';

/**
 * @param {object} [options]
 * @param {ReturnType<typeof normalizeConfig>} [options.config]
 * @param {Pick<Storage, 'getItem'|'setItem'|'removeItem'>|null} [options.storage]
 *   injected by the application; without it choices last for this page
 * @param {string} [options.storageKey]
 */
export function createSettingsStore({ config = normalizeConfig(), storage = null, storageKey = 'pwf.settings' } = {}) {
  const listeners = new Set();
  const allowed = new Set(config.user);
  const accept = (choices) => Object.fromEntries(Object.entries(choices || {}).flatMap(([key, input]) => {
    // A setting the operator has taken back no longer applies.
    if (!allowed.has(key)) return [];
    const result = coerceSetting(key, input, { fromUser: true });
    return result.ok ? [[key, result.value]] : [];
  }));

  let choices = {};
  try {
    choices = accept(JSON.parse(storage?.getItem(storageKey) || '{}'));
  } catch { /* Unreadable storage means no saved choices. */ }

  const all = () => ({ ...config.values, ...choices });
  const changed = () => {
    try {
      if (Object.keys(choices).length) storage?.setItem(storageKey, JSON.stringify(choices));
      else storage?.removeItem(storageKey);
    } catch { /* The choices then last for this page. */ }
    const values = all();
    listeners.forEach((listener) => listener(values));
  };

  return {
    all,
    get: (key) => all()[key],
    userSettings: () => [...allowed],
    /** @returns {boolean} false when visitors may not set this or the value is invalid */
    set(key, input) {
      const next = accept({ [key]: input });
      if (!Object.hasOwn(next, key)) return false;
      choices = { ...choices, ...next };
      changed();
      return true;
    },
    reset() {
      choices = {};
      changed();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}

/**
 * Put settings into effect on a document.
 * @param {Record<string, unknown>} values from store.all()
 * @param {{ root?: Document, themeBase?: string }} [options] themeBase is the
 *   folder of the theme stylesheets; without it the theme is not switched
 */
export function applySettings(values, { root = document, themeBase = '' } = {}) {
  const value = (key) => values[key] ?? SETTINGS[key].default;
  const page = root.documentElement;
  applyPreferences({
    colorScheme: value('appearance.colorScheme'),
    contrast: value('appearance.contrast'),
    motion: value('appearance.motion'),
    scale: value('appearance.scale')
  }, page);

  const theme = value('appearance.theme');
  if (themeBase && theme) {
    const address = new URL(`${themeBase.replace(/\/?$/, '/')}${theme}.css`, root.baseURI).href;
    const links = [...root.querySelectorAll('link[data-pwf-theme-style]')];
    if (!links.some((link) => link.href === address)) {
      const link = root.createElement('link');
      link.rel = 'stylesheet';
      link.href = address;
      link.dataset.pwfThemeStyle = theme;
      // The old stylesheet stays until the new one arrived, to avoid a flash.
      link.addEventListener('load', () => links.forEach((old) => old.remove()), { once: true });
      root.head.append(link);
    }
    page.dataset.pwfTheme = theme;
  }
  const variant = value('appearance.themeVariant');
  if (variant) page.dataset.pwfThemeVariant = variant;
  else delete page.dataset.pwfThemeVariant;

  const app = root.querySelector('.pwf-app');
  if (app) app.dataset.pwfLayoutMode = value('appearance.layout');
  page.dataset.pwfStickyHeader = String(value('shell.stickyHeader'));
  page.dataset.pwfStickySubbar = String(value('shell.stickySubbar'));
  page.dataset.pwfDivider = String(value('shell.divider'));
  page.dataset.pwfPageProgress = value('progress.enabled') ? 'on' : 'off';
}

/**
 * Fill every [data-pwf-settings] container with the settings visitors may
 * change, anywhere in a page, also in a service's own settings page. The panel's
 * code is only loaded when such a container exists.
 *
 * The attribute may name settings or sections, separated by spaces; empty means
 * all of them.
 *
 * @param {Document|Element} root
 * @param {{ store: ReturnType<typeof createSettingsStore>, language?: string,
 *   themes?: Array<{ id: string, name: string, variants?: Array<{ id: string, name: string }> }>,
 *   labels?: Record<string, string> }} options
 * @returns {Promise<() => void>} cleanup
 */
export async function initSettingsPanels(root, options) {
  const containers = [...root.querySelectorAll('[data-pwf-settings]')];
  if (!containers.length) return () => {};
  const { renderSettingsPanel } = await import('./settings-panel.js');
  const cleanups = containers.map((container) => renderSettingsPanel(container, {
    ...options,
    only: (container.dataset.pwfSettings || '').split(/\s+/).filter(Boolean)
  }));
  return () => cleanups.forEach((cleanup) => cleanup());
}
