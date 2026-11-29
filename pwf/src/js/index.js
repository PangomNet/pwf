export { DEFAULT_PREFERENCES, applyPreferences, createPreferenceController, normalizePreferences } from './preferences.js';
export { closeDialog, hasUnsavedChanges, initDialogs, openDialog } from './dialog.js';
export { initShell, initShellMenus } from './shell.js';
export { initPreferenceControls } from './preference-controls.js';
export { initTabs, selectTab } from './tabs.js';
export { createToastRegion, showToast } from './toast.js';
export { createDocumentLinkResolver, headingSlug, initMarkdownViewers, loadMarkdownViewer, renderMarkdown, renderRawMarkdown } from './markdown-viewer.js';
export { initScrollRails } from './scroll-rail.js';
export { initLaunchers } from './launcher.js';
export { createAddonRegistry } from './addons.js';
export { createTranslator, detectLanguage, initLanguageControls, languageAddress, matchLanguage, negotiateLanguage, rememberLanguage, translateDocument, TRANSLATABLE_ATTRIBUTES } from './language.js';
export { createProgress, initPageProgress, isPageNavigation } from './page-progress.js';
export { createPreloader, initPreloader } from './preloader.js';
export { CONFIG_FORMATS, DEFAULT_USER_SETTINGS, SETTINGS, coerceSetting, configFormat, loadConfig, normalizeConfig, parseConfig } from './config.js';
export { applySettings, createSettingsStore, initSettingsPanels } from './settings.js';
export { initForms } from './forms.js';
export { createCombobox, filterItems } from './combobox.js';
export { createDateField, formatDate, parseDate } from './date-field.js';
export { createNumberField } from './number-field.js';
export { createFileDrop } from './file-drop.js';
export { createValidation, describeValidity } from './form-validation.js';
export { createThemeManager, getThemeModeState, getThemeVariant } from './theme-manager.js';
export { createThemePicker, variantName } from './theme-picker.js';
export { initDismissibles } from './dismissible.js';

/** Framework version injected from package.json by the build. */
export const PWF_VERSION = '__PWF_VERSION__';

import { initDialogs } from './dialog.js';
import { initTabs } from './tabs.js';
import { initScrollRails } from './scroll-rail.js';

/** Initialize core enhancements explicitly; importing PWF has no side effects. */
export function initPwf(root = document) {
  const cleanupDialogs = initDialogs(root);
  const cleanupTabs = initTabs(root);
  const cleanupScrollRails = initScrollRails(root);
  return () => {
    cleanupDialogs();
    cleanupTabs();
    cleanupScrollRails();
  };
}
