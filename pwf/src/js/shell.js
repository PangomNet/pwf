import { initDialogs } from './dialog.js';
import { initTabs } from './tabs.js';
import { initScrollRails } from './scroll-rail.js';
import { createPreferenceController } from './preferences.js';
import { initPreferenceControls } from './preference-controls.js';
import { initPageProgress } from './page-progress.js';
import { initForms } from './forms.js';

const MENUS = 'details[data-pwf-menu]';

/**
 * Make header dropdowns behave like menus: only one stays open, and a click
 * outside or Escape closes it. Without JavaScript they remain native
 * disclosures with ordinary links.
 */
export function initShellMenus(root = document) {
  const openMenus = () => [...root.querySelectorAll(`${MENUS}[open]`)];

  const onClick = (event) => {
    openMenus().forEach((menu) => { if (!menu.contains(event.target)) menu.open = false; });
  };
  const onKeyDown = (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    openMenus().forEach((menu) => {
      const hadFocus = menu.contains(event.target);
      menu.open = false;
      if (hadFocus) menu.querySelector('summary')?.focus();
    });
  };

  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKeyDown);
  return () => {
    root.removeEventListener('click', onClick);
    root.removeEventListener('keydown', onKeyDown);
  };
}

/**
 * Start everything a complete application shell needs. Use it instead of
 * initPwf(), not in addition to it.
 *
 * @param {Document} [root]
 * @param {{ storage?: object|null, storageKey?: string, progress?: boolean,
 *   confirmDiscard?: (message: string, dialog: Element) => boolean }} [options]
 *   progress: use the header line as loading bar (not with reduced motion).
 *   Preferences persist only when the application injects a storage adapter.
 * @returns {{ preferences: object, controls: Function, destroy: () => void }}
 */
export function initShell(root = document, { storage = null, storageKey = 'pwf.preferences', progress = true, confirmDiscard } = {}) {
  const preferences = createPreferenceController({ root: root.documentElement, storage, storageKey });
  // Without stored values the server-rendered settings stay untouched.
  let stored = null;
  try { stored = storage?.getItem(storageKey); } catch { /* Treated as nothing stored. */ }
  if (stored) preferences.apply();
  else {
    const { pwfColorScheme, pwfContrast, pwfMotion } = root.documentElement.dataset;
    preferences.set({ colorScheme: pwfColorScheme, contrast: pwfContrast, motion: pwfMotion }, { persist: false });
  }
  const controls = initPreferenceControls(root, { controller: preferences });
  const pageProgress = progress && root.documentElement && root.querySelector?.('.pwf-app__header') ? initPageProgress(root) : null;
  const cleanups = [
    () => pageProgress?.destroy(),
    initDialogs(root, confirmDiscard ? { confirmDiscard } : {}),
    (() => {
      // Only fields marked with data-pwf- attributes are enhanced.
      const forms = initForms(root);
      return () => forms.destroy();
    })(),
    initTabs(root),
    initScrollRails(root),
    initShellMenus(root),
    controls
  ];
  return { preferences, controls, progress: pageProgress, destroy: () => cleanups.forEach((cleanup) => cleanup()) };
}
