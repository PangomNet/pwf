import { PWF_VERSION, createPreferenceController, createThemeManager, getThemeModeState, initLaunchers, initPreferenceControls, initPwf, initShellMenus, openDialog } from '../../dist/pwf.js';
import { SHOWCASE_THEMES } from './themes.js';

initPwf();
initShellMenus();

let launcherStorage = null;
try { launcherStorage = window.localStorage; } catch { /* The launcher also works in memory. */ }
initLaunchers(document, { storage: launcherStorage, storageKey: 'pwf-showcase-pins' });

document.querySelectorAll('[data-pwf-version]').forEach((output) => {
  output.textContent = PWF_VERSION;
});

const root = document.documentElement;
const app = document.querySelector('.pwf-app');
const themeManager = createThemeManager({ root, document, baseUrl: import.meta.url });
SHOWCASE_THEMES.forEach((theme) => themeManager.register(theme));
const linkedThemeId = new URLSearchParams(window.location.search).get('theme');
if (linkedThemeId && themeManager.get(linkedThemeId)) themeManager.apply(linkedThemeId);
// The showcase injects no storage, so preferences last until the page is left.
const preferenceController = createPreferenceController({ root });
const initialPreferences = preferenceController.set({
  colorScheme: root.dataset.pwfColorScheme || 'auto',
  contrast: root.dataset.pwfContrast || 'auto',
  motion: root.dataset.pwfMotion || 'auto',
  scale: Number.parseFloat(getComputedStyle(root).getPropertyValue('--pwf-ui-scale')) || 1
});
let requestedColorScheme = initialPreferences.colorScheme;
const preferenceControls = initPreferenceControls(document, { controller: preferenceController });
document.addEventListener('pwf:preference-change', (event) => {
  if (event.detail.key === 'colorScheme') requestedColorScheme = event.detail.preferences.colorScheme;
});

const THEME_GROUPS = {
  core: 'PWF Core', brand: 'Marke', media: 'Media', style: 'Stil', retro: 'Retro',
  expressive: 'Ausgefallen', artwork: 'Artwork', seasonal: 'Saisonal'
};

/** Add a labelled variant field right after the field that holds a theme picker. */
function createVariantField(themeControl) {
  const themeField = themeControl.closest('label') || themeControl;
  const quick = themeField.classList.contains('pwf-quick-setting');
  const row = themeControl.closest('.pwf-setting-row');
  const field = document.createElement('label');
  field.className = quick ? 'pwf-quick-setting' : 'pwf-field';
  const caption = document.createElement('span');
  caption.className = row ? 'pwf-label pwf-visually-hidden' : 'pwf-label';
  caption.textContent = 'Variation';
  const picker = document.createElement('select');
  picker.className = 'pwf-select';
  picker.dataset.shellVariant = '';
  field.append(caption, picker);
  if (row) {
    const variantRow = document.createElement('div');
    variantRow.className = 'pwf-setting-row';
    const text = document.createElement('div');
    const title = document.createElement('h3');
    title.textContent = 'Variation';
    const hint = document.createElement('p');
    hint.textContent = 'Weitere Ausführungen des Themes, jede in Hell und Dunkel.';
    text.append(title, hint);
    variantRow.append(text, field);
    row.insertAdjacentElement('afterend', variantRow);
  } else {
    themeField.insertAdjacentElement('afterend', field);
  }
  return picker;
}

function syncControls(selector, value, source) {
  document.querySelectorAll(selector).forEach((control) => {
    if (control !== source) control.value = value;
  });
}

document.querySelectorAll('[data-shell-theme]').forEach((control) => {
  control.replaceChildren();
  Object.entries(THEME_GROUPS).forEach(([category, label]) => {
    const themes = SHOWCASE_THEMES.filter((theme) => theme.category === category);
    if (!themes.length) return;
    const group = document.createElement('optgroup');
    group.label = label;
    themes.forEach((theme) => {
      const option = document.createElement('option');
      option.value = theme.id;
      option.textContent = theme.name;
      group.append(option);
    });
    control.append(group);
  });
  control.value = root.dataset.pwfTheme || 'standard';
  const variantPicker = createVariantField(control);
  variantPicker.addEventListener('change', () => {
    themeManager.apply(root.dataset.pwfTheme, { variant: variantPicker.value });
  });
  control.addEventListener('change', (event) => {
    const theme = themeManager.apply(event.target.value);
    applyThemeMode(theme);
    syncControls('[data-shell-theme]', event.target.value, event.target);
  });
});

function applyThemeMode(theme) {
  const state = getThemeModeState(theme, requestedColorScheme);
  preferenceController.set({ colorScheme: state.resolved });
  preferenceControls.sync();
  root.dataset.pwfThemeMode = state.locked ? 'fixed' : 'adaptive';
  document.querySelectorAll('[data-pwf-pref="colorScheme"]').forEach((control) => {
    control.disabled = state.locked;
    control.setAttribute('aria-description', state.locked
      ? `Dieses Theme besitzt nur die feste ${state.resolved === 'dark' ? 'dunkle' : 'helle'} Originaldarstellung.`
      : 'Das Theme unterstützt helle, dunkle und automatische Darstellung.');
    // Footer buttons explain the lock through aria-description alone.
    if (control.tagName !== 'SELECT') return;
    let hint = control.parentElement?.querySelector('[data-shell-theme-mode-status]');
    if (!hint && control.parentElement) {
      hint = document.createElement('small');
      hint.className = 'pwf-hint';
      hint.dataset.shellThemeModeStatus = '';
      control.insertAdjacentElement('afterend', hint);
    }
    if (hint) hint.textContent = state.locked
      ? `Festes ${state.resolved === 'dark' ? 'dunkles' : 'helles'} Originalschema`
      : 'Automatik sowie Hell und Dunkel verfügbar';
  });
}

function syncVariantPickers(theme, current) {
  document.querySelectorAll('[data-shell-variant]').forEach((picker) => {
    const variants = theme?.variants || [];
    // The field stays visible so the order theme, variant, color scheme never jumps.
    picker.disabled = !variants.length;
    picker.replaceChildren(...(variants.length ? variants : [{ id: '', name: 'Standard' }]).map((variant) => {
      const option = document.createElement('option');
      option.value = variant.id;
      option.textContent = variant.name;
      return option;
    }));
    if (current) picker.value = current;
  });
}
root.addEventListener('pwf:theme-change', (event) => syncVariantPickers(event.detail.manifest, event.detail.variant));
const linkedVariant = new URLSearchParams(window.location.search).get('variant');
const activeTheme = themeManager.get(root.dataset.pwfTheme || 'standard');
if (activeTheme?.variants) themeManager.apply(activeTheme.id, { variant: linkedVariant || undefined });
syncVariantPickers(activeTheme, root.dataset.pwfThemeVariant);

applyThemeMode(activeTheme);

document.querySelectorAll('[data-shell-layout]').forEach((control) => {
  control.value = app?.dataset.pwfLayoutMode || 'normal';
  control.addEventListener('change', (event) => {
    if (app) app.dataset.pwfLayoutMode = event.target.value;
    syncControls('[data-shell-layout]', event.target.value, event.target);
  });
});

const searchDialog = document.getElementById('shell-search');
const searchInput = document.querySelector('[data-shell-search-input]');
const searchStatus = document.querySelector('[data-shell-search-status]');
const searchResults = [...document.querySelectorAll('[data-shell-search-result]')];

function updateSearch() {
  if (!searchInput || !searchStatus) return;
  const query = searchInput.value.trim().toLocaleLowerCase('de-DE');
  let visible = 0;
  searchResults.forEach((result) => {
    const matches = query.length >= 2 && (result.dataset.shellSearchText || result.textContent)
      .toLocaleLowerCase('de-DE').includes(query);
    result.hidden = !matches;
    result.setAttribute('aria-selected', 'false');
    if (matches) visible += 1;
  });
  searchStatus.textContent = query.length < 2
    ? 'Mindestens zwei Zeichen eingeben.'
    : visible ? `${visible} ${visible === 1 ? 'Treffer' : 'Treffer'}.` : 'Keine Treffer.';
}

searchInput?.addEventListener('input', updateSearch);
searchDialog?.addEventListener('close', () => {
  if (searchInput) searchInput.value = '';
  updateSearch();
});
updateSearch();

document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLocaleLowerCase() === 'k' && searchDialog) {
    event.preventDefault();
    const trigger = document.querySelector(`[data-pwf-dialog-open="${searchDialog.id}"]`);
    openDialog(searchDialog, trigger);
    searchInput?.focus();
  }
});
