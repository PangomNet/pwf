/**
 * Connect the choice of theme and variant to a theme manager. The color scheme
 * is a preference of its own, so the order for people is theme, variant, color
 * scheme.
 */
import { getThemeVariant } from './theme-manager.js';

const LABELS = Object.freeze({
  en: { core: 'PWF Core', brand: 'Brand', media: 'Media', style: 'Style', retro: 'Retro', expressive: 'Expressive', artwork: 'Artwork', seasonal: 'Seasonal', legacy: 'Legacy', other: 'More', noVariant: 'Standard' },
  de: { core: 'PWF Core', brand: 'Marke', media: 'Media', style: 'Stil', retro: 'Retro', expressive: 'Ausgefallen', artwork: 'Artwork', seasonal: 'Saisonal', legacy: 'Alt', other: 'Weitere', noVariant: 'Standard' }
});

/** The name of a theme variant in a language; name is the fallback. */
export function variantName(variant, language) {
  return variant.names?.[String(language || '').slice(0, 2).toLowerCase()] || variant.name;
}

/**
 * Fills every select[data-pwf-theme-select] and select[data-pwf-theme-variant-select]
 * under root and applies the choice. The variant field stays in place and is
 * disabled for themes without variants. Each theme keeps its own variant.
 *
 * @param {Document|Element} root
 * @param {object} options
 * @param {ReturnType<import('./theme-manager.js').createThemeManager>} options.manager
 *   with the themes registered
 * @param {string} [options.language] defaults to the page language
 * @param {Record<string, string>} [options.labels]
 * @param {Pick<Storage, 'getItem'|'setItem'>|null} [options.storage] nothing is
 *   stored without it
 * @param {string} [options.storageKey]
 * @param {string} [options.theme] wins over the stored choice, such as one from
 *   the address; it is not stored
 * @param {string} [options.variant] belongs to options.theme or the stored theme
 * @returns {{ current: () => { theme: string, variant: string|null },
 *   apply: (theme: string, variant?: string) => void, destroy: () => void }}
 */
export function createThemePicker(root, {
  manager, language, labels = {}, storage = null, storageKey = 'pwf.theme', theme: wantedTheme, variant: wantedVariant
}) {
  const documentRef = root.ownerDocument || root;
  const code = String(language || documentRef.documentElement.lang || '').slice(0, 2).toLowerCase();
  const text = { ...(LABELS[code] || LABELS.en), ...labels };
  const themeControls = [...root.querySelectorAll('select[data-pwf-theme-select]')];
  const variantControls = [...root.querySelectorAll('select[data-pwf-theme-variant-select]')];

  let stored = {};
  try {
    const value = JSON.parse(storage?.getItem(storageKey) || '{}');
    if (value && typeof value === 'object') stored = value;
  } catch { /* A broken or blocked store counts as empty. */ }
  const remembered = { ...(typeof stored.variants === 'object' ? stored.variants : {}) };

  const option = (value, name) => {
    const node = documentRef.createElement('option');
    node.value = value;
    node.textContent = name;
    return node;
  };

  const groups = new Map();
  for (const theme of manager.list()) {
    const category = theme.category || 'other';
    groups.set(category, [...(groups.get(category) || []), theme]);
  }
  for (const control of themeControls) {
    control.replaceChildren(...[...groups].map(([category, themes]) => {
      const group = documentRef.createElement('optgroup');
      group.label = text[category] || category;
      group.append(...themes.map((theme) => option(theme.id, theme.name)));
      return group;
    }));
  }

  let active = { theme: '', variant: null };

  function show() {
    const theme = manager.get(active.theme);
    const variants = theme?.variants || [];
    themeControls.forEach((control) => { control.value = active.theme; });
    for (const control of variantControls) {
      control.replaceChildren(...(variants.length
        ? variants.map((variant) => option(variant.id, variantName(variant, code)))
        : [option('', text.noVariant)]));
      control.value = active.variant || '';
      control.disabled = !variants.length;
    }
  }

  function apply(id, variant, { persist = true } = {}) {
    const theme = manager.get(id);
    if (!theme) return;
    const resolved = getThemeVariant(theme, variant ?? remembered[id]);
    manager.apply(id, { variant: resolved || undefined });
    active = { theme: id, variant: resolved };
    show();
    if (!persist) return;
    if (resolved) remembered[id] = resolved;
    try {
      storage?.setItem(storageKey, JSON.stringify({ theme: id, variants: remembered }));
    } catch { /* The choice then lasts for this visit. */ }
  }

  const first = [wantedTheme, stored.theme, documentRef.documentElement.dataset.pwfTheme, manager.list()[0]?.id]
    .find((id) => id && manager.get(id));
  if (first) apply(first, wantedVariant, { persist: false });

  const onChange = (event) => {
    if (themeControls.includes(event.target)) apply(event.target.value);
    else if (variantControls.includes(event.target)) apply(active.theme, event.target.value);
  };
  root.addEventListener('change', onChange);

  return Object.freeze({
    current: () => ({ ...active }),
    apply: (id, variant) => apply(id, variant),
    destroy: () => root.removeEventListener('change', onChange)
  });
}
