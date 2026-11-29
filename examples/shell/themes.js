import { themeCatalog } from '../../dist/theme-catalog.js';

/**
 * Every theme of the core. The showcase writes its interface in German and
 * translates it, so the German variant names are its source texts.
 */
export const SHOWCASE_THEMES = Object.freeze(themeCatalog().map((theme) => (theme.variants
  ? { ...theme, variants: theme.variants.map((variant) => ({ id: variant.id, name: variant.names.de })) }
  : theme)));
